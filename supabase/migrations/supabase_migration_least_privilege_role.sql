-- ============================================================================
-- نقش پایگاه‌دادهٔ کم‌دسترسی برای API برنامه (به‌جای اتصال با کاربر superuser)
-- ----------------------------------------------------------------------------
-- چرا؟ API محلی در حال حاضر با کاربر postgres (superuser) متصل می‌شود. اگر کلید
-- نشت کند یا باگی در API باشد، مهاجم دسترسی کامل دارد. این اسکریپت یک نقش با
-- حداقل دسترسی لازم می‌سازد (فقط CRUD روی جداول public + اجرای توابع مجاز).
--
-- نحوهٔ استفاده (یک‌بار توسط مدیر دیتابیس):
--   1) رمز قوی در خط ALTER ROLE پایین قرار دهید (CHANGE_ME...).
--   2) این فایل را اجرا کنید:  psql -U postgres -d newray -f این‌فایل
--   3) در .env.local سرور تولید مقادیر زیر را تنظیم کنید:
--        POSTGRES_USER=newray_app
--        POSTGRES_PASSWORD=<همان رمز قوی>
--   4) سرویس API را ری‌استارت کنید.
--
-- نکته دربارهٔ RLS: چون API با یک کاربر ثابت وصل می‌شود، سیاست‌های RLS سطح‌ردیفِ
-- per-user به‌صورت خودکار اعمال نمی‌شوند (کنترل نقش‌ها در لایهٔ برنامه/فیلدها
-- انجام می‌شود + پاک‌سازی فیلدهای حساس مثل password در API). RLS واقعی per-user
-- نیازمند انتقال هویت کاربر به دیتابیس (SET ROLE / JWT claims) در فاز بعدی است.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'newray_app') THEN
    CREATE ROLE newray_app LOGIN
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END $$;

-- رمز را حتماً تغییر دهید (و در .env.local تنظیم کنید):
-- ALTER ROLE newray_app WITH PASSWORD 'CHANGE_ME_STRONG_PASSWORD';

-- دسترسی اتصال و استفاده از اسکیمای public
GRANT CONNECT ON DATABASE newray TO newray_app;
GRANT USAGE ON SCHEMA public TO newray_app;

-- CRUD روی همهٔ جداول موجود (نه DDL مثل DROP/ALTER)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO newray_app;

-- استفاده از sequenceها برای ستون‌های سریال/identity
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO newray_app;

-- اجرای توابع موجود (RPCهای مجاز)
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO newray_app;

-- اعمال خودکار همین دسترسی‌ها روی اشیای آینده (جداول/توابع/سکوئنس‌های جدید)
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO newray_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO newray_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO newray_app;
