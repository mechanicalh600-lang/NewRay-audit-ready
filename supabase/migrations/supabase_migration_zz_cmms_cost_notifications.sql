-- ============================================================================
-- فاز ۳A: Cost Tracking — محاسبه خودکار هزینه نگهداری
-- ============================================================================
-- مشکل: total_cost همیشه 0 می‌ماند — هیچ محاسبه خودکاری وجود ندارد
-- راه‌حل:
--   ۱) ستون‌های labor_cost, parts_cost, total_cost
--   ۲) Trigger برای محاسبه خودکار total_cost از labor_details + used_parts
--   ۳) ایندکس روی total_cost برای گزارش‌گیری
-- ============================================================================

-- ۱) افزودن ستون‌های هزینه (اگر وجود ندارند)
ALTER TABLE public.work_orders ADD COLUMN IF NOT EXISTS labor_cost numeric DEFAULT 0;
ALTER TABLE public.work_orders ADD COLUMN IF NOT EXISTS parts_cost numeric DEFAULT 0;

-- ۲) تابع محاسبه خودکار هزینه
-- labor_details: [{ user_id, hours, hourly_rate, cost }]
-- used_parts: [{ part_id, quantity, unit_price, total_price }]
-- total_cost = labor_cost + parts_cost
CREATE OR REPLACE FUNCTION public.calculate_work_order_cost()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_labor_cost numeric := 0;
  v_parts_cost numeric := 0;
  v_labor_item jsonb;
  v_part_item jsonb;
BEGIN
  -- محاسبه هزینه دستمزد از labor_details
  IF NEW.labor_details IS NOT NULL THEN
    FOR v_labor_item IN SELECT * FROM jsonb_array_elements(NEW.labor_details)
    LOOP
      -- اگر cost مشخص شده، استفاده کن
      IF v_labor_item ? 'cost' THEN
        v_labor_cost := v_labor_cost + COALESCE((v_labor_item->>'cost')::numeric, 0);
      -- اگر نه، از hours * hourly_rate محاسبه کن
      ELSIF v_labor_item ? 'hours' AND v_labor_item ? 'hourly_rate' THEN
        v_labor_cost := v_labor_cost + (COALESCE((v_labor_item->>'hours')::numeric, 0) * COALESCE((v_labor_item->>'hourly_rate')::numeric, 0));
      END IF;
    END LOOP;
  END IF;

  -- محاسبه هزینه قطعات از used_parts
  IF NEW.used_parts IS NOT NULL THEN
    FOR v_part_item IN SELECT * FROM jsonb_array_elements(NEW.used_parts)
    LOOP
      -- اگر total_price مشخص شده، استفاده کن
      IF v_part_item ? 'total_price' THEN
        v_parts_cost := v_parts_cost + COALESCE((v_part_item->>'total_price')::numeric, 0);
      -- اگر نه، از quantity * unit_price محاسبه کن
      ELSIF v_part_item ? 'quantity' AND v_part_item ? 'unit_price' THEN
        v_parts_cost := v_parts_cost + (COALESCE((v_part_item->>'quantity')::numeric, 0) * COALESCE((v_part_item->>'unit_price')::numeric, 0));
      END IF;
    END LOOP;
  END IF;

  -- تنظیم مقادیر محاسبه‌شده
  NEW.labor_cost := v_labor_cost;
  NEW.parts_cost := v_parts_cost;
  NEW.total_cost := v_labor_cost + v_parts_cost;

  RETURN NEW;
END;
$$;

-- ۳) Trigger روی work_orders (قبل از INSERT/UPDATE)
DROP TRIGGER IF EXISTS trg_calculate_wo_cost ON public.work_orders;
CREATE TRIGGER trg_calculate_wo_cost
  BEFORE INSERT OR UPDATE OF labor_details, used_parts ON public.work_orders
  FOR EACH ROW EXECUTE FUNCTION public.calculate_work_order_cost();

COMMENT ON FUNCTION public.calculate_work_order_cost() IS 'محاسبه خودکار labor_cost + parts_cost + total_cost از labor_details و used_parts';
COMMENT ON COLUMN public.work_orders.labor_cost IS 'هزینه دستمزد — به‌طور خودکار از labor_details محاسبه می‌شود';
COMMENT ON COLUMN public.work_orders.parts_cost IS 'هزینه قطعات — به‌طور خودکار از used_parts محاسبه می‌شود';
COMMENT ON COLUMN public.work_orders.total_cost IS 'هزینه کل = labor_cost + parts_cost — به‌طور خودکار محاسبه می‌شود';

-- ۴) ایندکس روی total_cost برای گزارش‌گیری
CREATE INDEX IF NOT EXISTS idx_work_orders_total_cost ON public.work_orders(total_cost) WHERE total_cost > 0;
CREATE INDEX IF NOT EXISTS idx_work_orders_status_cost ON public.work_orders(status, total_cost);

-- ۵) به‌روزرسانی رکوردهای موجود (محاسبه هزینه برای داده‌های قدیمی)
-- 🔒 FIX: فقط رکوردهایی که labor_details یا used_parts آرایه jsonb دارند
UPDATE public.work_orders
SET labor_details = labor_details -- trigger را فعال می‌کند
WHERE labor_details IS NOT NULL
  AND jsonb_typeof(labor_details) = 'array'
  AND labor_details != '[]'::jsonb;

UPDATE public.work_orders
SET used_parts = used_parts -- trigger را فعال می‌کند
WHERE used_parts IS NOT NULL
  AND jsonb_typeof(used_parts) = 'array'
  AND used_parts != '[]'::jsonb;

-- ============================================================================
-- فاز ۳A بخش ۲: جدول notifications — هشدار درون‌برنامه‌ای
-- ============================================================================
-- این جدول پایه Notification Engine را می‌سازد
-- (بر اساس مانیفست: مستقل از Workflow، قابل توسعه به ایمیل/پیامک)

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info',
  -- نوع‌ها: cartable_new, cartable_assigned, pm_overdue, warranty_expiring,
  --          low_stock, work_order_status_change, announcement, custom
  title text NOT NULL,
  message text NOT NULL,
  link text, -- مسیر صفحه مرتبط، مثلاً /inbox
  metadata jsonb DEFAULT '{}'::jsonb, -- داده اضافی
  is_read boolean DEFAULT false NOT NULL,
  read_at timestamptz,
  created_at timestamptz DEFAULT now() NOT NULL,
  expires_at timestamptz -- اگر null باشد، هرگز منقضی نمی‌شود
);

-- ایندکس‌ها
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON public.notifications(type);

-- RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_owner_read ON public.notifications;
DROP POLICY IF EXISTS notifications_owner_update ON public.notifications;
DROP POLICY IF EXISTS notifications_owner_insert ON public.notifications;

CREATE POLICY notifications_owner_read ON public.notifications
  FOR SELECT TO newray_app
  USING (user_id = public.app_current_user_id() OR public.app_is_admin());

CREATE POLICY notifications_owner_update ON public.notifications
  FOR UPDATE TO newray_app
  USING (user_id = public.app_current_user_id() OR public.app_is_admin())
  WITH CHECK (user_id = public.app_current_user_id() OR public.app_is_admin());

CREATE POLICY notifications_owner_insert ON public.notifications
  FOR INSERT TO newray_app
  WITH CHECK (user_id = public.app_current_user_id() OR public.app_is_admin());

COMMENT ON TABLE public.notifications IS 'هشدارهای درون‌برنامه‌ای — پایه Notification Engine (قابل توسعه به ایمیل/پیامک)';

-- ============================================================================
-- فاز ۳A بخش ۳: تابع create_notification — ساخت هشدار
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_link text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link, metadata, expires_at)
  VALUES (p_user_id, p_type, p_title, p_message, p_link, p_metadata, p_expires_at)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, jsonb, timestamptz) TO newray_app;

-- ============================================================================
-- فاز ۳A بخش ۴: تابع get_unread_notification_count
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_unread_notification_count(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer FROM public.notifications
  WHERE user_id = p_user_id AND is_read = false
    AND (expires_at IS NULL OR expires_at > now())
$$;

GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(uuid) TO newray_app;

-- ============================================================================
-- فاز ۳A بخش ۵: تابع mark_notification_read
-- ============================================================================
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.notifications
  SET is_read = true, read_at = now()
  WHERE id = p_notification_id AND user_id = p_user_id AND is_read = false;
  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid, uuid) TO newray_app;

-- ============================================================================
-- فاز ۳A بخش ۶: تابع mark_all_notifications_read
-- ============================================================================
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.notifications
  SET is_read = true, read_at = now()
  WHERE user_id = p_user_id AND is_read = false;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read(uuid) TO newray_app;
