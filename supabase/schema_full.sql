--
-- PostgreSQL database dump
--

\restrict s58M7PJAYoiRnimZm5r214PGaSakSC5Fzyy32YQhnl8ZIkw64d2d3n1Lc12qDR1

-- Dumped from database version 18.4
-- Dumped by pg_dump version 18.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pg_stat_statements; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA public;


--
-- Name: EXTENSION pg_stat_statements; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pg_stat_statements IS 'track planning and execution statistics of all SQL statements executed';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: audit_data_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_data_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  actor text;
begin
  actor := coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claim.email', true), ''),
    'app-local-user'
  );

  if tg_op = 'INSERT' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, new.id::text, 'INSERT', actor, null, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, coalesce(new.id::text, old.id::text), 'UPDATE', actor, to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, old.id::text, 'DELETE', actor, to_jsonb(old), null);
    return old;
  end if;

  return null;
end;
$$;


--
-- Name: bump_announcement_version(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bump_announcement_version() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  IF (OLD.announcement_message IS DISTINCT FROM NEW.announcement_message)
     OR (OLD.announcement_active IS DISTINCT FROM NEW.announcement_active) THEN
    NEW.announcement_version := COALESCE(OLD.announcement_version, 0) + 1;
  ELSE
    NEW.announcement_version := OLD.announcement_version;
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: exec_read_only_query(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.exec_read_only_query(query_text text) RETURNS SETOF json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
declare
  q text;
  limited text;
begin
  q := trim(query_text);
  if q = '' or upper(left(q, 6)) <> 'SELECT' then
    raise exception 'فقط کوئری SELECT مجاز است.';
  end if;
  if q ~ ';\s*$' then
    q := regexp_replace(q, ';\s*$', '');
  end if;
  limited := q || ' LIMIT 500';
  return query execute 'SELECT row_to_json(t) FROM (' || limited || ') AS t';
end;
$_$;


--
-- Name: get_dashboard_stats(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_dashboard_stats(today_input text) RETURNS json
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  SELECT json_build_object(
    'open_work_orders', (SELECT COUNT(*) FROM public.work_orders WHERE status <> 'FINISHED'),
    'part_requests',    (SELECT COUNT(*) FROM public.part_requests WHERE status = 'PENDING'),
    'emergency',        (SELECT COUNT(*) FROM public.work_orders
                          WHERE work_type = 'REPAIR'
                            AND priority IN ('URGENT', 'CRITICAL')
                            AND status <> 'FINISHED'),
    'inspections',      (SELECT COUNT(*) FROM public.pm_plans
                          WHERE today_input <> '' AND next_run_date LIKE '%' || today_input || '%'),
    'pending_purchases',(SELECT COUNT(*) FROM public.purchase_requests WHERE status = 'PENDING'),
    'pending_permits',  (SELECT COUNT(*) FROM public.work_permits WHERE status = 'PENDING')
  );
$$;


--
-- Name: get_next_shift_code_from_prefix(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_next_shift_code_from_prefix(prefix_input text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
declare
  last_code text;
  next_num integer;
begin
  select tracking_code into last_code
  from shift_reports
  where tracking_code like prefix_input || '%'
  order by tracking_code desc
  limit 1;

  if last_code is null then
    next_num := 1;
  else
    next_num := to_number(right(last_code, 4), '9999') + 1;
  end if;

  return prefix_input || lpad(next_num::text, 4, '0');
end;
$$;


--
-- Name: get_next_tracking_code(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_next_tracking_code(prefix_input text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  last_code text;
  next_num integer;
BEGIN
  SELECT tracking_code INTO last_code
  FROM cartable_items
  WHERE tracking_code LIKE prefix_input || '%'
  ORDER BY tracking_code DESC
  LIMIT 1;

  IF last_code IS NULL AND prefix_input = 'PTW' THEN
    SELECT tracking_code INTO last_code FROM work_permits ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input IN ('HSE', 'HSE-') THEN
    SELECT tracking_code INTO last_code FROM hse_reports WHERE tracking_code LIKE 'HSE%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'SUG' THEN
    SELECT tracking_code INTO last_code FROM technical_suggestions ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'MT' THEN
    SELECT tracking_code INTO last_code FROM meeting_minutes ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'PR' THEN
    SELECT tracking_code INTO last_code FROM part_requests ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'MIS' THEN
    SELECT tracking_code INTO last_code FROM personnel_missions ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'FEX' THEN
    SELECT tracking_code INTO last_code FROM factory_goods_exits ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'SRV' THEN
    SELECT tracking_code INTO last_code FROM service_repair_requests ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'CR-' THEN
    SELECT tracking_code INTO last_code FROM control_room_reports ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'PR-' THEN
    SELECT tracking_code INTO last_code FROM production_reports ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input IN ('LAB', 'LAB-') THEN
    SELECT tracking_code INTO last_code FROM lab_reports WHERE tracking_code LIKE 'LAB%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input IN ('SC-', 'SCL') THEN
    SELECT tracking_code INTO last_code FROM scale_reports WHERE tracking_code LIKE 'SC%' OR tracking_code LIKE 'SCL%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'WH-' THEN
    SELECT tracking_code INTO last_code FROM warehouse_reports WHERE tracking_code LIKE 'WH%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'PROJ' THEN
    SELECT tracking_code INTO last_code FROM projects WHERE tracking_code LIKE 'PROJ%' OR tracking_code LIKE 'P%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'WO' THEN
    SELECT tracking_code INTO last_code FROM work_orders ORDER BY tracking_code DESC LIMIT 1;
  END IF;
  IF last_code IS NULL AND prefix_input = 'T' THEN
    SELECT tracking_code INTO last_code FROM shift_reports WHERE tracking_code LIKE 'T%' ORDER BY tracking_code DESC LIMIT 1;
  END IF;

  IF last_code IS NULL THEN
    next_num := 1;
  ELSE
    BEGIN
      next_num := to_number(right(last_code, 4), '9999') + 1;
    EXCEPTION WHEN OTHERS THEN
      next_num := 1;
    END;
  END IF;

  RETURN prefix_input || lpad(next_num::text, 4, '0');
END;
$$;


--
-- Name: get_parts_stats(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_parts_stats() RETURNS json
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  SELECT json_build_object(
    'total', (SELECT COUNT(*) FROM public.parts),
    'low_stock_count', (SELECT COUNT(*) FROM public.parts WHERE COALESCE(current_stock, 0) <= COALESCE(min_stock, 0)),
    'total_value', (SELECT COALESCE(SUM(COALESCE(current_stock, 0) * COALESCE(unit_price, 0)), 0) FROM public.parts),
    'low_stock_names', (
      SELECT COALESCE(json_agg(name), '[]'::json)
      FROM (
        SELECT name FROM public.parts
        WHERE COALESCE(current_stock, 0) <= COALESCE(min_stock, 0)
        ORDER BY name LIMIT 6
      ) t
    )
  );
$$;


--
-- Name: get_report_matrix_cell_value(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_report_matrix_cell_value(query_sql text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  result text;
BEGIN
  IF query_sql IS NULL OR trim(query_sql) = '' THEN
    RETURN '';
  END IF;
  IF query_sql !~* '^\s*SELECT\s+' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  IF query_sql ~* '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|GRANT|REVOKE|EXECUTE)\s' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  EXECUTE query_sql INTO result;
  RETURN COALESCE(result::text, '');
EXCEPTION
  WHEN OTHERS THEN
    RETURN '';
END;
$$;


--
-- Name: hash_password_with_salt(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.hash_password_with_salt(password text, salt text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    AS $_$ BEGIN
    -- Using crypt with SHA-512 and 5000 iterations (PostgreSQL's built-in)
    -- Format: $6$rounds=5000$salt$hash
    RETURN crypt(password, '$6$rounds=5000$' || salt || '$');
END;
 $_$;


--
-- Name: FUNCTION hash_password_with_salt(password text, salt text); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.hash_password_with_salt(password text, salt text) IS 'Hash a password with a given salt using SHA-512';


--
-- Name: list_foreign_keys(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_foreign_keys(qualified_tname text) RETURNS TABLE(constraint_name text, column_name text, foreign_table text, foreign_column text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  p_schema text;
  p_tname text;
begin
  if position('.' in qualified_tname) > 0 then
    p_schema := split_part(qualified_tname, '.', 1);
    p_tname := split_part(qualified_tname, '.', 2);
  else
    p_schema := 'public';
    p_tname := qualified_tname;
  end if;
  return query
  select
    tc.constraint_name::text,
    kcu.column_name::text,
    (ccu.table_schema || '.' || ccu.table_name)::text as foreign_table,
    ccu.column_name::text as foreign_column
  from information_schema.table_constraints tc
  join information_schema.key_column_usage kcu on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
  join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
  where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = p_schema and tc.table_name = p_tname
  order by tc.constraint_name, kcu.ordinal_position;
end;
$$;


--
-- Name: list_public_tables(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_public_tables() RETURNS TABLE(table_name text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  return query
  select (case when n.nspname = 'public' then c.relname::text else (n.nspname || '.' || c.relname)::text end)
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
    and n.nspname not like 'pg_temp_%'
    and c.relkind in ('r', 'v')
  order by n.nspname, c.relname;
end;
$$;


--
-- Name: list_table_columns(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.list_table_columns(qualified_tname text) RETURNS TABLE(column_name text, data_type text, is_nullable text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  p_schema text;
  p_tname text;
  tbl_oid oid;
begin
  if position('.' in qualified_tname) > 0 then
    p_schema := split_part(qualified_tname, '.', 1);
    p_tname := split_part(qualified_tname, '.', 2);
  else
    p_schema := 'public';
    p_tname := qualified_tname;
  end if;
  select c.oid into tbl_oid
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = p_schema and c.relname = p_tname and c.relkind in ('r', 'v');
  if tbl_oid is null then
    return;
  end if;
  return query
  select a.attname::text, pg_catalog.format_type(a.atttypid, a.atttypmod), case when a.attnotnull then 'NO' else 'YES' end
  from pg_catalog.pg_attribute a
  where a.attrelid = tbl_oid and a.attnum > 0 and not a.attisdropped
  order by a.attnum;
end;
$$;


--
-- Name: migrate_passwords_to_hash(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.migrate_passwords_to_hash() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    AS $_$ DECLARE
    user_count INTEGER;
    user_record RECORD;
    new_salt TEXT;
    new_hash TEXT;
BEGIN
    user_count := 0;

    -- Process users with plain text passwords (not in hash format)
    FOR user_record IN
        SELECT id, password
        FROM public.app_users
        WHERE password IS NOT NULL
        AND password NOT LIKE '$%$%$%'
        AND password_hash IS NULL
    LOOP
        -- Generate a random salt (16 bytes = 32 hex chars)
        new_salt := encode(gen_random_bytes(16), 'hex');

        -- Hash the password with the salt
        new_hash := hash_password_with_salt(user_record.password, new_salt);

        -- Update the user with the new hash
        UPDATE public.app_users
        SET password_hash = new_hash
        WHERE id = user_record.id;

        user_count := user_count + 1;
    END LOOP;

    RETURN user_count;
END;
 $_$;


--
-- Name: FUNCTION migrate_passwords_to_hash(); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.migrate_passwords_to_hash() IS 'Migrate all existing plain text passwords to hashed format. Returns the number of passwords migrated';


--
-- Name: set_cartable_items_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_cartable_items_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at = now(); return new; end;
$$;


--
-- Name: set_generic_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_generic_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: set_process_modules_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_process_modules_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at = now(); return new; end;
$$;


--
-- Name: set_report_builder_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_report_builder_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: set_report_modules_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_report_modules_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: set_updated_at_import_tool_profiles(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_updated_at_import_tool_profiles() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


--
-- Name: set_workflow_definitions_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_workflow_definitions_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at = now(); return new; end;
$$;


--
-- Name: update_user_column_preferences_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_user_column_preferences_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


--
-- Name: verify_password_hash(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.verify_password_hash(input_password text, stored_hash text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    AS $_$ BEGIN
    -- If hash doesn't contain salt format, it's a legacy plain text password
    IF stored_hash NOT LIKE '$%$%$%' THEN
        -- Direct comparison for backward compatibility
        RETURN input_password = stored_hash;
    END IF;

    -- Verify using crypt's built-in verification
    RETURN (crypt(input_password, stored_hash) = stored_hash);
END;
 $_$;


--
-- Name: FUNCTION verify_password_hash(input_password text, stored_hash text); Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON FUNCTION public.verify_password_hash(input_password text, stored_hash text) IS 'Verify a password against a stored hash. Supports both hashed and plain text passwords for backward compatibility';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activity_cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_cards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: announcement_acknowledgments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.announcement_acknowledgments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    app_settings_id uuid NOT NULL,
    acknowledged_version integer DEFAULT 1 NOT NULL,
    acknowledged_at timestamp with time zone DEFAULT now()
);


--
-- Name: app_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    org_name text DEFAULT 'شرکت توسعه معدنی و صنعتی صبانور'::text,
    org_logo text,
    session_timeout_minutes integer DEFAULT 5,
    maintenance_mode boolean DEFAULT false,
    announcement_message text,
    announcement_active boolean DEFAULT false,
    max_upload_size_mb integer DEFAULT 5,
    shift_a_start text DEFAULT '07:00'::text,
    shift_b_start text DEFAULT '15:00'::text,
    shift_c_start text DEFAULT '23:00'::text,
    work_order_prefix text DEFAULT 'WO'::text,
    pm_plan_prefix text DEFAULT 'PM'::text,
    request_part_prefix text DEFAULT 'PR'::text,
    purchase_request_prefix text DEFAULT 'PUR'::text,
    meeting_prefix text DEFAULT 'MT'::text,
    suggestion_prefix text DEFAULT 'SUG'::text,
    incident_prefix text DEFAULT 'HSE'::text,
    lab_report_prefix text DEFAULT 'LAB'::text,
    warehouse_entry_prefix text DEFAULT 'W-IN'::text,
    warehouse_exit_prefix text DEFAULT 'W-OUT'::text,
    scale_report_prefix text DEFAULT 'SCL'::text,
    document_prefix text DEFAULT 'DOC'::text,
    project_prefix text DEFAULT 'PROJ'::text,
    training_course_prefix text DEFAULT 'TRN'::text,
    ptw_prefix text DEFAULT 'PTW'::text,
    created_at timestamp with time zone DEFAULT now(),
    announcement_version integer DEFAULT 1,
    mission_prefix text DEFAULT 'MIS'::text,
    factory_exit_prefix text DEFAULT 'FEX'::text,
    service_repair_prefix text DEFAULT 'SRV'::text,
    control_room_prefix text DEFAULT 'CR-'::text,
    production_report_prefix text DEFAULT 'PR-'::text,
    lab_report_prefix_col text DEFAULT 'LAB-'::text,
    scale_report_prefix_col text DEFAULT 'SC-'::text,
    warehouse_report_prefix_col text DEFAULT 'WH-'::text,
    login_background text
);


--
-- Name: COLUMN app_settings.login_background; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.app_settings.login_background IS 'تصویر پس‌زمینه صفحه ورود';


--
-- Name: app_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    username text NOT NULL,
    role text NOT NULL,
    personnel_id uuid,
    is_default_password boolean DEFAULT true,
    avatar text,
    created_at timestamp with time zone DEFAULT now(),
    password text,
    password_hash text
);


--
-- Name: COLUMN app_users.password_hash; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.app_users.password_hash IS 'Secure password hash using PBKDF2 (SHA-512, 5000 iterations). Format: $6$rounds=5000$salt$hash';


--
-- Name: cartable_item_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cartable_item_reads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cartable_item_id uuid NOT NULL,
    user_id text NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: cartable_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cartable_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    workflow_id text,
    tracking_code text,
    module text NOT NULL,
    title text,
    description text,
    current_step_id text,
    initiator_id uuid,
    assignee_role text,
    assignee_id uuid,
    status text,
    data jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: checklist_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.checklist_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    activity_card_id uuid NOT NULL,
    sort_order integer,
    description text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: coding_formats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coding_formats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    prefix_value text NOT NULL,
    label text NOT NULL,
    linked_to text,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: control_room_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.control_room_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    report_date text NOT NULL,
    shift text,
    operator_name text,
    status text DEFAULT 'DRAFT'::text,
    full_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: data_change_audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.data_change_audit (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    table_name text NOT NULL,
    record_id text,
    operation text NOT NULL,
    changed_by text,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    old_data jsonb,
    new_data jsonb,
    CONSTRAINT data_change_audit_operation_check CHECK ((operation = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))
);


--
-- Name: equipment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    class_id uuid,
    group_id uuid,
    location_id uuid,
    description text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: equipment_boms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_boms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    equipment_id uuid,
    part_id uuid,
    quantity numeric DEFAULT 1,
    note text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: equipment_classes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_classes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    code text NOT NULL
);


--
-- Name: equipment_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    class_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    code text NOT NULL
);


--
-- Name: equipment_local_names; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_local_names (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    local_name text NOT NULL,
    class_id uuid NOT NULL,
    group_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: equipment_runtime_hours; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_runtime_hours (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    equipment_id uuid,
    equipment_code text NOT NULL,
    equipment_name text,
    equipment_local_name text,
    work_date text NOT NULL,
    work_time text NOT NULL,
    runtime_hours numeric DEFAULT 0 NOT NULL,
    source text DEFAULT 'manual'::text,
    raw_payload jsonb DEFAULT '{}'::jsonb,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: equipment_tree; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment_tree (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    equipment_id uuid NOT NULL,
    code text,
    name text,
    parent_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: evaluation_criteria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evaluation_criteria (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    max_score numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    org_unit_id uuid
);


--
-- Name: evaluation_periods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.evaluation_periods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    title text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: factory_goods_exits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.factory_goods_exits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    exit_date text NOT NULL,
    exit_time text,
    destination text,
    recipient_name text,
    recipient_org text,
    vehicle_plate text,
    driver_name text,
    gate_pass_no text,
    line_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    description text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    requester_id uuid,
    requester_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: hse_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hse_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    type text,
    date text,
    "time" text,
    location text,
    description text,
    involved_persons text,
    corrective_action text,
    status text DEFAULT 'OPEN'::text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: import_tool_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_tool_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    module_key text NOT NULL,
    target_table text NOT NULL,
    config_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid,
    updated_by uuid
);


--
-- Name: lab_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    report_date text,
    shift text,
    sample_code text,
    sample_location text,
    fe_percent numeric,
    feo_percent numeric,
    s_percent numeric,
    moisture_percent numeric,
    blaine numeric,
    mesh_size numeric,
    operator_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    name text NOT NULL,
    parent_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: maintenance_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.maintenance_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    name text NOT NULL,
    equipment_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: measurement_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.measurement_units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    symbol text
);


--
-- Name: meeting_minutes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_minutes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    subject text NOT NULL,
    location text,
    meeting_date text,
    start_time text,
    end_time text,
    attendees jsonb DEFAULT '[]'::jsonb,
    decisions jsonb DEFAULT '[]'::jsonb,
    attached_files jsonb DEFAULT '[]'::jsonb,
    creator_id uuid,
    status text DEFAULT 'PENDING'::text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sender_id text,
    sender_name text,
    receiver_id text,
    receiver_type text,
    subject text,
    body text,
    read_by jsonb DEFAULT '[]'::jsonb,
    created_at text,
    attachments jsonb DEFAULT '[]'::jsonb
);


--
-- Name: org_chart; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.org_chart (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    name text NOT NULL,
    manager_name text,
    created_at timestamp with time zone DEFAULT now(),
    parent_id uuid,
    manager_id uuid
);


--
-- Name: COLUMN org_chart.name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.org_chart.name IS 'نام واحد سازمانی';


--
-- Name: part_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.part_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    parent_id uuid,
    level_type text,
    created_at timestamp with time zone DEFAULT now(),
    code text
);


--
-- Name: part_request_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.part_request_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    request_id uuid,
    part_id uuid,
    part_name text,
    qty numeric,
    unit text,
    note text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: part_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.part_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    requester_id uuid,
    requester_name text,
    work_order_id uuid,
    work_order_code text,
    request_date text,
    status text DEFAULT 'PENDING'::text,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    items jsonb DEFAULT '[]'::jsonb
);


--
-- Name: parts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.parts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    name text NOT NULL,
    category_id uuid,
    stock_unit_id uuid,
    consumption_unit_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    unit_price numeric DEFAULT 0,
    current_stock numeric DEFAULT 0,
    min_stock numeric DEFAULT 0,
    location_in_warehouse text,
    warehouse_row text,
    shelf text,
    is_low_stock boolean GENERATED ALWAYS AS ((COALESCE(current_stock, (0)::numeric) <= COALESCE(min_stock, (0)::numeric))) STORED
);


--
-- Name: performance_evaluations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.performance_evaluations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    personnel_id uuid,
    personnel_name text,
    unit text,
    period text,
    total_score numeric,
    criteria_data jsonb,
    evaluator_id uuid,
    status text DEFAULT 'PENDING'::text,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    max_possible_score numeric,
    criteria_scores jsonb DEFAULT '[]'::jsonb
);


--
-- Name: personal_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personal_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    title text NOT NULL,
    content text,
    tags jsonb DEFAULT '[]'::jsonb,
    reminder_date text,
    reminder_time text,
    is_completed boolean DEFAULT false,
    attachments jsonb DEFAULT '[]'::jsonb,
    created_at timestamp with time zone DEFAULT now(),
    reminder_dismissed boolean DEFAULT false
);


--
-- Name: personnel; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personnel (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    personnel_code text NOT NULL,
    unit text,
    mobile text,
    profile_picture text,
    created_at timestamp with time zone DEFAULT now(),
    email text,
    full_name text,
    org_unit_id uuid,
    hourly_rate numeric DEFAULT 0
);


--
-- Name: personnel_missions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personnel_missions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    personnel_id uuid,
    personnel_name text NOT NULL,
    personnel_code text,
    unit text,
    mission_date text,
    start_date text,
    end_date text,
    destination text NOT NULL,
    purpose text,
    transport_type text DEFAULT 'شرکت'::text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    requester_id uuid,
    requester_name text,
    approver_name text,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: personnel_skills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personnel_skills (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    personnel_id uuid,
    skill_name text NOT NULL,
    level text,
    certificate_date text,
    expiry_date text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: pm_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pm_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text,
    equipment_id uuid,
    frequency_type text,
    frequency_value integer,
    next_run_date text,
    description text,
    is_active boolean DEFAULT true,
    last_run_date text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: process_modules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.process_modules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    module_key text NOT NULL,
    title text NOT NULL,
    icon text DEFAULT 'workflow'::text NOT NULL,
    entity_table text DEFAULT ''::text NOT NULL,
    entity_status_field text DEFAULT 'status'::text NOT NULL,
    form_route text DEFAULT ''::text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    sort_order integer DEFAULT 500 NOT NULL,
    is_builtin boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    active_workflow_id uuid,
    condition_fields jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_by text,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    form_schema jsonb DEFAULT '{"tabs": [], "fields": [], "groups": []}'::jsonb NOT NULL,
    list_schema jsonb DEFAULT '{"columns": []}'::jsonb NOT NULL,
    use_dynamic_form boolean DEFAULT false NOT NULL,
    form_version integer DEFAULT 1 NOT NULL,
    published_form_version integer DEFAULT 0 NOT NULL
);


--
-- Name: production_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.production_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    year integer NOT NULL,
    month text NOT NULL,
    total_days integer DEFAULT 30,
    active_days integer DEFAULT 30,
    downtime_days integer DEFAULT 0,
    feed_plan numeric DEFAULT 0,
    feed_usage numeric DEFAULT 0,
    feed_dev_percent numeric DEFAULT 100,
    final_feed numeric DEFAULT 0,
    prod_plan numeric DEFAULT 0,
    prod_usage numeric DEFAULT 0,
    prod_dev_percent numeric DEFAULT 100,
    final_prod numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: production_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.production_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    report_date text NOT NULL,
    total_production numeric DEFAULT 0,
    status text DEFAULT 'DRAFT'::text,
    full_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: project_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    project_id uuid,
    file_name text NOT NULL,
    file_path text,
    file_size integer,
    file_type text,
    uploaded_at timestamp with time zone DEFAULT now()
);


--
-- Name: project_milestones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_milestones (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    project_id uuid,
    title text NOT NULL,
    weight_percent integer NOT NULL,
    progress_percent integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT project_milestones_progress_percent_check CHECK (((progress_percent >= 0) AND (progress_percent <= 100))),
    CONSTRAINT project_milestones_weight_percent_check CHECK (((weight_percent > 0) AND (weight_percent <= 100)))
);


--
-- Name: project_objectives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_objectives (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    project_id uuid,
    objective_text text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.projects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    title text NOT NULL,
    manager_id uuid,
    manager_name text,
    budget numeric DEFAULT 0,
    start_date text,
    end_date text,
    status text DEFAULT 'PLANNED'::text,
    progress integer DEFAULT 0,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    objectives jsonb DEFAULT '[]'::jsonb
);


--
-- Name: purchase_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    request_number text NOT NULL,
    requester_id uuid,
    requester_name text,
    request_date text,
    description text NOT NULL,
    qty numeric DEFAULT 1,
    unit text,
    location text,
    priority text,
    status text DEFAULT 'PENDING'::text,
    created_at timestamp with time zone DEFAULT now(),
    attachments jsonb DEFAULT '[]'::jsonb
);


--
-- Name: report_control_room; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_control_room (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    definition_slug text DEFAULT 'control_room'::text NOT NULL,
    tracking_code text,
    report_date text,
    shift_name text,
    shift_type text,
    shift_duration text,
    weekday text,
    supervisor_name text,
    personnel_attendance jsonb DEFAULT '{}'::jsonb NOT NULL,
    feed_production_line_a jsonb DEFAULT '{}'::jsonb NOT NULL,
    feed_production_line_b jsonb DEFAULT '{}'::jsonb NOT NULL,
    feed_summary text,
    total_production_a numeric,
    total_production_b numeric,
    ball_mills_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    ball_mills_summary text,
    hydrocyclones_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    hydrocyclone_summary text,
    drum_magnet_line_a_single boolean DEFAULT false,
    drum_magnet_line_a_upper boolean DEFAULT false,
    drum_magnet_line_a_middle boolean DEFAULT false,
    drum_magnet_line_a_lower boolean DEFAULT false,
    drum_magnet_line_a_desc text,
    drum_magnet_line_b_single boolean DEFAULT false,
    drum_magnet_line_b_upper boolean DEFAULT false,
    drum_magnet_line_b_middle boolean DEFAULT false,
    drum_magnet_line_b_lower boolean DEFAULT false,
    drum_magnet_line_b_desc text,
    conc_filter_a_operator text,
    conc_filter_a_hours text,
    conc_filter_a_cloths text,
    conc_filter_b_operator text,
    conc_filter_b_hours text,
    conc_filter_b_cloths text,
    conc_filter_reserve_operator text,
    conc_filter_reserve_hours text,
    conc_filter_reserve_cloths text,
    concentrate_filter_summary text,
    thickener_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    thickener_summary text,
    rec_filter_a1_operator text,
    rec_filter_a1_hours text,
    rec_filter_a1_cloths text,
    rec_filter_a2_operator text,
    rec_filter_a2_hours text,
    rec_filter_a2_cloths text,
    rec_filter_b1_operator text,
    rec_filter_b1_hours text,
    rec_filter_b1_cloths text,
    rec_filter_b2_operator text,
    rec_filter_b2_hours text,
    rec_filter_b2_cloths text,
    recovery_filter_summary text,
    line_a_time_pair jsonb DEFAULT '{}'::jsonb NOT NULL,
    line_b_time_pair jsonb DEFAULT '{}'::jsonb NOT NULL,
    downtime_matrix jsonb DEFAULT '{}'::jsonb NOT NULL,
    pump_process_active text,
    pump_clean_water_active text,
    pumps_summary text,
    shift_descriptions numeric,
    next_actions numeric,
    general_notes text,
    field_62 numeric,
    field_63 numeric,
    field_64 numeric,
    field_65 numeric,
    field_66 numeric,
    field_67 numeric,
    field_68 numeric,
    field_69 numeric,
    field_70 numeric,
    field_71 numeric,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE report_control_room; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.report_control_room IS 'Legacy wide schema for form builder; app uses control_room_reports (full_data jsonb). Kept for compatibility.';


--
-- Name: report_definitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_definitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    category text DEFAULT 'گزارشات'::text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    form_schema jsonb DEFAULT '{"fields": []}'::jsonb NOT NULL,
    list_schema jsonb DEFAULT '{"columns": []}'::jsonb NOT NULL,
    template_schema jsonb DEFAULT '{}'::jsonb NOT NULL,
    data_source jsonb DEFAULT '{"mode": "generic", "table": "report_records"}'::jsonb NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    published_version integer DEFAULT 0 NOT NULL,
    created_by text,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_modules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_modules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    icon text DEFAULT 'filetext'::text NOT NULL,
    path text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    sort_order integer DEFAULT 500 NOT NULL,
    is_builtin boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    definition_slug text,
    created_by text,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    definition_id uuid NOT NULL,
    tracking_code text,
    report_date text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    payload_version integer DEFAULT 1 NOT NULL,
    created_by text,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: report_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.report_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text,
    target_module text NOT NULL,
    elements jsonb,
    is_active boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    template_key text,
    version integer DEFAULT 1 NOT NULL,
    body jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by text,
    created_by_username text
);


--
-- Name: scale_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.scale_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    report_date text,
    truck_no text,
    driver_name text,
    material text,
    gross_weight numeric,
    tare_weight numeric,
    net_weight numeric,
    origin text,
    destination text,
    operator_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: service_repair_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_repair_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    request_date text NOT NULL,
    equipment_id uuid,
    equipment_name text,
    equipment_code text,
    service_type text DEFAULT 'REPAIR'::text NOT NULL,
    vendor_name text,
    description text NOT NULL,
    urgency text DEFAULT 'NORMAL'::text,
    estimated_cost numeric DEFAULT 0,
    completion_date text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    requester_id uuid,
    requester_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: shift_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shift_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    shift_date text NOT NULL,
    shift_name text NOT NULL,
    shift_type text NOT NULL,
    shift_duration text,
    supervisor_id uuid,
    supervisor_name text,
    total_production_a numeric DEFAULT 0,
    total_production_b numeric DEFAULT 0,
    full_data jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: shift_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shift_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    value text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: shifts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shifts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: system_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_config (
    key text NOT NULL,
    value text,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: system_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    user_name text,
    personnel_code text,
    action text,
    details text,
    ip_address text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: technical_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.technical_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    title text NOT NULL,
    type text,
    file_name text,
    created_at timestamp with time zone DEFAULT now(),
    file_url text,
    description text,
    status text DEFAULT 'PENDING'::text NOT NULL,
    tracking_code text,
    requester_id text,
    requester_name text
);


--
-- Name: technical_suggestions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.technical_suggestions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    user_id uuid,
    user_name text,
    description text NOT NULL,
    attached_files jsonb DEFAULT '[]'::jsonb,
    status text DEFAULT 'PENDING'::text,
    created_at timestamp with time zone DEFAULT now(),
    attachments jsonb DEFAULT '[]'::jsonb
);


--
-- Name: training_courses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.training_courses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text,
    title text NOT NULL,
    duration_hours numeric,
    provider text,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_column_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_column_preferences (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    page_key text NOT NULL,
    visible_column_keys jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: user_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: v_report_records_list; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_report_records_list WITH (security_invoker='true') AS
 SELECT rr.id,
    rr.definition_id,
    rd.title AS definition_title,
    rd.slug AS definition_slug,
    rr.tracking_code,
    rr.report_date,
    rr.created_by,
    rr.created_at
   FROM (public.report_records rr
     LEFT JOIN public.report_definitions rd ON ((rd.id = rr.definition_id)))
  ORDER BY rr.report_date DESC NULLS LAST, rr.created_at DESC;


--
-- Name: v_shift_reports_list; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_shift_reports_list WITH (security_invoker='true') AS
 SELECT id,
    tracking_code,
    shift_date,
    shift_name,
    shift_type,
    supervisor_id,
    supervisor_name,
    total_production_a,
    total_production_b,
    created_at
   FROM public.shift_reports sr
  ORDER BY shift_date DESC NULLS LAST, created_at DESC;


--
-- Name: work_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text NOT NULL,
    requester_id uuid,
    requester_name text,
    request_date text,
    request_time text,
    shift text,
    equipment_id uuid,
    equipment_code text,
    equipment_name text,
    local_name text,
    location_id uuid,
    location_details text,
    production_line text,
    work_category text,
    work_type text,
    priority text,
    failure_description text,
    action_taken text,
    downtime integer DEFAULT 0,
    repair_time integer DEFAULT 0,
    labor_details jsonb DEFAULT '[]'::jsonb,
    used_parts jsonb DEFAULT '[]'::jsonb,
    attachments jsonb DEFAULT '[]'::jsonb,
    status text DEFAULT 'REQUEST'::text,
    created_at timestamp with time zone DEFAULT now(),
    total_cost numeric DEFAULT 0
);


--
-- Name: v_work_orders_list; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_work_orders_list WITH (security_invoker='true') AS
 SELECT wo.id,
    wo.tracking_code,
    wo.status,
    wo.request_date,
    wo.priority,
    wo.equipment_id,
    wo.equipment_code,
    wo.equipment_name,
    wo.requester_id,
    wo.requester_name,
    e.name AS equipment_name_full,
    wo.created_at
   FROM (public.work_orders wo
     LEFT JOIN public.equipment e ON ((e.id = wo.equipment_id)));


--
-- Name: warehouse_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warehouse_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    report_date text,
    type text NOT NULL,
    part_id uuid,
    qty numeric,
    unit text,
    receiver_name text,
    doc_ref text,
    operator_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: work_activity_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_activity_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: work_order_priorities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_order_priorities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: work_order_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_order_status (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: work_permits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_permits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tracking_code text,
    permit_type text NOT NULL,
    requester_id uuid,
    equipment_id uuid,
    start_time text,
    end_time text,
    hazards jsonb DEFAULT '[]'::jsonb,
    precautions jsonb DEFAULT '[]'::jsonb,
    status text DEFAULT 'PENDING'::text,
    approver_id uuid,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: work_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.work_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: workflow_definitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_definitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    process_module_slug text NOT NULL,
    title text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    definition_json jsonb DEFAULT '{"steps": []}'::jsonb NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    created_by text,
    updated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: workflow_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    cartable_item_id uuid NOT NULL,
    step_id text NOT NULL,
    step_title text,
    step_status_code text,
    action_id text,
    action_label text,
    actor_id text NOT NULL,
    actor_name text,
    comment text,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: activity_cards activity_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_cards
    ADD CONSTRAINT activity_cards_pkey PRIMARY KEY (id);


--
-- Name: announcement_acknowledgments announcement_acknowledgments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcement_acknowledgments
    ADD CONSTRAINT announcement_acknowledgments_pkey PRIMARY KEY (id);


--
-- Name: app_settings app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_settings
    ADD CONSTRAINT app_settings_pkey PRIMARY KEY (id);


--
-- Name: app_users app_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT app_users_pkey PRIMARY KEY (id);


--
-- Name: app_users app_users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT app_users_username_key UNIQUE (username);


--
-- Name: cartable_item_reads cartable_item_reads_cartable_item_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_item_reads
    ADD CONSTRAINT cartable_item_reads_cartable_item_id_user_id_key UNIQUE (cartable_item_id, user_id);


--
-- Name: cartable_item_reads cartable_item_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_item_reads
    ADD CONSTRAINT cartable_item_reads_pkey PRIMARY KEY (id);


--
-- Name: cartable_items cartable_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_items
    ADD CONSTRAINT cartable_items_pkey PRIMARY KEY (id);


--
-- Name: cartable_items cartable_items_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_items
    ADD CONSTRAINT cartable_items_tracking_code_key UNIQUE (tracking_code);


--
-- Name: checklist_items checklist_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT checklist_items_pkey PRIMARY KEY (id);


--
-- Name: coding_formats coding_formats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coding_formats
    ADD CONSTRAINT coding_formats_pkey PRIMARY KEY (id);


--
-- Name: control_room_reports control_room_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_room_reports
    ADD CONSTRAINT control_room_reports_pkey PRIMARY KEY (id);


--
-- Name: control_room_reports control_room_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_room_reports
    ADD CONSTRAINT control_room_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: data_change_audit data_change_audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.data_change_audit
    ADD CONSTRAINT data_change_audit_pkey PRIMARY KEY (id);


--
-- Name: equipment_boms equipment_boms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_boms
    ADD CONSTRAINT equipment_boms_pkey PRIMARY KEY (id);


--
-- Name: equipment_classes equipment_classes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_classes
    ADD CONSTRAINT equipment_classes_code_key UNIQUE (code);


--
-- Name: equipment_classes equipment_classes_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_classes
    ADD CONSTRAINT equipment_classes_name_key UNIQUE (name);


--
-- Name: equipment_classes equipment_classes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_classes
    ADD CONSTRAINT equipment_classes_pkey PRIMARY KEY (id);


--
-- Name: equipment equipment_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_code_key UNIQUE (code);


--
-- Name: equipment_groups equipment_groups_class_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_groups
    ADD CONSTRAINT equipment_groups_class_code_key UNIQUE (class_id, code);


--
-- Name: equipment_groups equipment_groups_class_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_groups
    ADD CONSTRAINT equipment_groups_class_name_key UNIQUE (class_id, name);


--
-- Name: equipment_groups equipment_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_groups
    ADD CONSTRAINT equipment_groups_pkey PRIMARY KEY (id);


--
-- Name: equipment_local_names equipment_local_names_local_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_local_names
    ADD CONSTRAINT equipment_local_names_local_name_key UNIQUE (local_name);


--
-- Name: equipment_local_names equipment_local_names_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_local_names
    ADD CONSTRAINT equipment_local_names_pkey PRIMARY KEY (id);


--
-- Name: equipment equipment_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_name_key UNIQUE (name);


--
-- Name: equipment equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_pkey PRIMARY KEY (id);


--
-- Name: equipment_runtime_hours equipment_runtime_hours_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_runtime_hours
    ADD CONSTRAINT equipment_runtime_hours_pkey PRIMARY KEY (id);


--
-- Name: equipment_tree equipment_tree_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_tree
    ADD CONSTRAINT equipment_tree_pkey PRIMARY KEY (id);


--
-- Name: evaluation_criteria evaluation_criteria_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_criteria
    ADD CONSTRAINT evaluation_criteria_pkey PRIMARY KEY (id);


--
-- Name: evaluation_periods evaluation_periods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_periods
    ADD CONSTRAINT evaluation_periods_pkey PRIMARY KEY (id);


--
-- Name: factory_goods_exits factory_goods_exits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.factory_goods_exits
    ADD CONSTRAINT factory_goods_exits_pkey PRIMARY KEY (id);


--
-- Name: factory_goods_exits factory_goods_exits_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.factory_goods_exits
    ADD CONSTRAINT factory_goods_exits_tracking_code_key UNIQUE (tracking_code);


--
-- Name: hse_reports hse_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hse_reports
    ADD CONSTRAINT hse_reports_pkey PRIMARY KEY (id);


--
-- Name: hse_reports hse_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hse_reports
    ADD CONSTRAINT hse_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: import_tool_profiles import_tool_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_tool_profiles
    ADD CONSTRAINT import_tool_profiles_pkey PRIMARY KEY (id);


--
-- Name: lab_reports lab_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_reports
    ADD CONSTRAINT lab_reports_pkey PRIMARY KEY (id);


--
-- Name: lab_reports lab_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_reports
    ADD CONSTRAINT lab_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: locations locations_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_code_key UNIQUE (code);


--
-- Name: locations locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_pkey PRIMARY KEY (id);


--
-- Name: maintenance_plans maintenance_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_plans
    ADD CONSTRAINT maintenance_plans_pkey PRIMARY KEY (id);


--
-- Name: measurement_units measurement_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.measurement_units
    ADD CONSTRAINT measurement_units_pkey PRIMARY KEY (id);


--
-- Name: meeting_minutes meeting_minutes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_pkey PRIMARY KEY (id);


--
-- Name: meeting_minutes meeting_minutes_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_tracking_code_key UNIQUE (tracking_code);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: org_chart org_chart_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_chart
    ADD CONSTRAINT org_chart_pkey PRIMARY KEY (id);


--
-- Name: part_categories part_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_categories
    ADD CONSTRAINT part_categories_pkey PRIMARY KEY (id);


--
-- Name: part_request_items part_request_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_request_items
    ADD CONSTRAINT part_request_items_pkey PRIMARY KEY (id);


--
-- Name: part_requests part_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_requests
    ADD CONSTRAINT part_requests_pkey PRIMARY KEY (id);


--
-- Name: part_requests part_requests_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_requests
    ADD CONSTRAINT part_requests_tracking_code_key UNIQUE (tracking_code);


--
-- Name: parts parts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parts
    ADD CONSTRAINT parts_pkey PRIMARY KEY (id);


--
-- Name: performance_evaluations performance_evaluations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.performance_evaluations
    ADD CONSTRAINT performance_evaluations_pkey PRIMARY KEY (id);


--
-- Name: performance_evaluations performance_evaluations_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.performance_evaluations
    ADD CONSTRAINT performance_evaluations_tracking_code_key UNIQUE (tracking_code);


--
-- Name: personal_notes personal_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personal_notes
    ADD CONSTRAINT personal_notes_pkey PRIMARY KEY (id);


--
-- Name: personnel_missions personnel_missions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel_missions
    ADD CONSTRAINT personnel_missions_pkey PRIMARY KEY (id);


--
-- Name: personnel_missions personnel_missions_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel_missions
    ADD CONSTRAINT personnel_missions_tracking_code_key UNIQUE (tracking_code);


--
-- Name: personnel personnel_personnel_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel
    ADD CONSTRAINT personnel_personnel_code_key UNIQUE (personnel_code);


--
-- Name: personnel personnel_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel
    ADD CONSTRAINT personnel_pkey PRIMARY KEY (id);


--
-- Name: personnel_skills personnel_skills_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel_skills
    ADD CONSTRAINT personnel_skills_pkey PRIMARY KEY (id);


--
-- Name: pm_plans pm_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_plans
    ADD CONSTRAINT pm_plans_pkey PRIMARY KEY (id);


--
-- Name: process_modules process_modules_module_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.process_modules
    ADD CONSTRAINT process_modules_module_key_key UNIQUE (module_key);


--
-- Name: process_modules process_modules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.process_modules
    ADD CONSTRAINT process_modules_pkey PRIMARY KEY (id);


--
-- Name: process_modules process_modules_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.process_modules
    ADD CONSTRAINT process_modules_slug_key UNIQUE (slug);


--
-- Name: production_plans production_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.production_plans
    ADD CONSTRAINT production_plans_pkey PRIMARY KEY (id);


--
-- Name: production_reports production_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.production_reports
    ADD CONSTRAINT production_reports_pkey PRIMARY KEY (id);


--
-- Name: production_reports production_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.production_reports
    ADD CONSTRAINT production_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: project_attachments project_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_attachments
    ADD CONSTRAINT project_attachments_pkey PRIMARY KEY (id);


--
-- Name: project_milestones project_milestones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_milestones
    ADD CONSTRAINT project_milestones_pkey PRIMARY KEY (id);


--
-- Name: project_objectives project_objectives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_objectives
    ADD CONSTRAINT project_objectives_pkey PRIMARY KEY (id);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (id);


--
-- Name: projects projects_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_tracking_code_key UNIQUE (tracking_code);


--
-- Name: purchase_requests purchase_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_pkey PRIMARY KEY (id);


--
-- Name: purchase_requests purchase_requests_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_tracking_code_key UNIQUE (tracking_code);


--
-- Name: report_control_room report_control_room_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_control_room
    ADD CONSTRAINT report_control_room_pkey PRIMARY KEY (id);


--
-- Name: report_definitions report_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_definitions
    ADD CONSTRAINT report_definitions_pkey PRIMARY KEY (id);


--
-- Name: report_definitions report_definitions_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_definitions
    ADD CONSTRAINT report_definitions_slug_key UNIQUE (slug);


--
-- Name: report_modules report_modules_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_modules
    ADD CONSTRAINT report_modules_path_key UNIQUE (path);


--
-- Name: report_modules report_modules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_modules
    ADD CONSTRAINT report_modules_pkey PRIMARY KEY (id);


--
-- Name: report_modules report_modules_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_modules
    ADD CONSTRAINT report_modules_slug_key UNIQUE (slug);


--
-- Name: report_records report_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_records
    ADD CONSTRAINT report_records_pkey PRIMARY KEY (id);


--
-- Name: report_templates report_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_templates
    ADD CONSTRAINT report_templates_pkey PRIMARY KEY (id);


--
-- Name: scale_reports scale_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scale_reports
    ADD CONSTRAINT scale_reports_pkey PRIMARY KEY (id);


--
-- Name: scale_reports scale_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scale_reports
    ADD CONSTRAINT scale_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: service_repair_requests service_repair_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_repair_requests
    ADD CONSTRAINT service_repair_requests_pkey PRIMARY KEY (id);


--
-- Name: service_repair_requests service_repair_requests_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_repair_requests
    ADD CONSTRAINT service_repair_requests_tracking_code_key UNIQUE (tracking_code);


--
-- Name: shift_reports shift_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shift_reports
    ADD CONSTRAINT shift_reports_pkey PRIMARY KEY (id);


--
-- Name: shift_reports shift_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shift_reports
    ADD CONSTRAINT shift_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: shift_types shift_types_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shift_types
    ADD CONSTRAINT shift_types_code_key UNIQUE (code);


--
-- Name: shift_types shift_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shift_types
    ADD CONSTRAINT shift_types_pkey PRIMARY KEY (id);


--
-- Name: shifts shifts_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shifts
    ADD CONSTRAINT shifts_code_key UNIQUE (code);


--
-- Name: shifts shifts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shifts
    ADD CONSTRAINT shifts_pkey PRIMARY KEY (id);


--
-- Name: system_config system_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_config
    ADD CONSTRAINT system_config_pkey PRIMARY KEY (key);


--
-- Name: system_logs system_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_logs
    ADD CONSTRAINT system_logs_pkey PRIMARY KEY (id);


--
-- Name: technical_documents technical_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.technical_documents
    ADD CONSTRAINT technical_documents_pkey PRIMARY KEY (id);


--
-- Name: technical_suggestions technical_suggestions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.technical_suggestions
    ADD CONSTRAINT technical_suggestions_pkey PRIMARY KEY (id);


--
-- Name: technical_suggestions technical_suggestions_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.technical_suggestions
    ADD CONSTRAINT technical_suggestions_tracking_code_key UNIQUE (tracking_code);


--
-- Name: training_courses training_courses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.training_courses
    ADD CONSTRAINT training_courses_pkey PRIMARY KEY (id);


--
-- Name: announcement_acknowledgments uq_announcement_ack_user_settings; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcement_acknowledgments
    ADD CONSTRAINT uq_announcement_ack_user_settings UNIQUE (user_id, app_settings_id);


--
-- Name: user_column_preferences uq_user_column_prefs_user_page; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_column_preferences
    ADD CONSTRAINT uq_user_column_prefs_user_page UNIQUE (user_id, page_key);


--
-- Name: user_column_preferences user_column_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_column_preferences
    ADD CONSTRAINT user_column_preferences_pkey PRIMARY KEY (id);


--
-- Name: user_groups user_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_groups
    ADD CONSTRAINT user_groups_pkey PRIMARY KEY (id);


--
-- Name: warehouse_reports warehouse_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouse_reports
    ADD CONSTRAINT warehouse_reports_pkey PRIMARY KEY (id);


--
-- Name: warehouse_reports warehouse_reports_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouse_reports
    ADD CONSTRAINT warehouse_reports_tracking_code_key UNIQUE (tracking_code);


--
-- Name: work_activity_types work_activity_types_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_activity_types
    ADD CONSTRAINT work_activity_types_code_key UNIQUE (code);


--
-- Name: work_activity_types work_activity_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_activity_types
    ADD CONSTRAINT work_activity_types_pkey PRIMARY KEY (id);


--
-- Name: work_order_priorities work_order_priorities_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_order_priorities
    ADD CONSTRAINT work_order_priorities_code_key UNIQUE (code);


--
-- Name: work_order_priorities work_order_priorities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_order_priorities
    ADD CONSTRAINT work_order_priorities_pkey PRIMARY KEY (id);


--
-- Name: work_order_status work_order_status_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_order_status
    ADD CONSTRAINT work_order_status_code_key UNIQUE (code);


--
-- Name: work_order_status work_order_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_order_status
    ADD CONSTRAINT work_order_status_pkey PRIMARY KEY (id);


--
-- Name: work_orders work_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_pkey PRIMARY KEY (id);


--
-- Name: work_orders work_orders_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_tracking_code_key UNIQUE (tracking_code);


--
-- Name: work_permits work_permits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_permits
    ADD CONSTRAINT work_permits_pkey PRIMARY KEY (id);


--
-- Name: work_permits work_permits_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_permits
    ADD CONSTRAINT work_permits_tracking_code_key UNIQUE (tracking_code);


--
-- Name: work_types work_types_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_types
    ADD CONSTRAINT work_types_code_key UNIQUE (code);


--
-- Name: work_types work_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_types
    ADD CONSTRAINT work_types_pkey PRIMARY KEY (id);


--
-- Name: workflow_definitions workflow_definitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_definitions
    ADD CONSTRAINT workflow_definitions_pkey PRIMARY KEY (id);


--
-- Name: workflow_history workflow_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_history
    ADD CONSTRAINT workflow_history_pkey PRIMARY KEY (id);


--
-- Name: idx_app_users_password_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_app_users_password_hash ON public.app_users USING btree (password_hash) WHERE (password_hash IS NOT NULL);


--
-- Name: idx_app_users_username; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_app_users_username ON public.app_users USING btree (username);


--
-- Name: idx_cartable_items_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cartable_items_status ON public.cartable_items USING btree (status);


--
-- Name: idx_data_change_audit_changed_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_data_change_audit_changed_at ON public.data_change_audit USING btree (changed_at DESC);


--
-- Name: idx_data_change_audit_record_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_data_change_audit_record_id ON public.data_change_audit USING btree (record_id);


--
-- Name: idx_data_change_audit_table_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_data_change_audit_table_name ON public.data_change_audit USING btree (table_name);


--
-- Name: idx_equipment_runtime_hours_code_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_equipment_runtime_hours_code_date ON public.equipment_runtime_hours USING btree (equipment_code, work_date);


--
-- Name: idx_equipment_runtime_hours_equipment_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_equipment_runtime_hours_equipment_date ON public.equipment_runtime_hours USING btree (equipment_id, work_date);


--
-- Name: idx_import_tool_profiles_module_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_import_tool_profiles_module_key ON public.import_tool_profiles USING btree (module_key);


--
-- Name: idx_import_tool_profiles_updated_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_import_tool_profiles_updated_at ON public.import_tool_profiles USING btree (updated_at DESC);


--
-- Name: idx_messages_created_at_desc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_created_at_desc ON public.messages USING btree (created_at DESC);


--
-- Name: idx_part_categories_name_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_part_categories_name_parent ON public.part_categories USING btree (name, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid));


--
-- Name: idx_parts_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_parts_name ON public.parts USING btree (name);


--
-- Name: idx_personal_notes_user_completed_reminder; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_personal_notes_user_completed_reminder ON public.personal_notes USING btree (user_id, is_completed, reminder_date, reminder_time);


--
-- Name: idx_shift_reports_created_at_desc; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shift_reports_created_at_desc ON public.shift_reports USING btree (created_at DESC);


--
-- Name: idx_user_column_prefs_page_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_column_prefs_page_key ON public.user_column_preferences USING btree (page_key);


--
-- Name: idx_user_column_prefs_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_column_prefs_user_id ON public.user_column_preferences USING btree (user_id);


--
-- Name: ix_announcement_ack_app_settings_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_announcement_ack_app_settings_id ON public.announcement_acknowledgments USING btree (app_settings_id);


--
-- Name: ix_announcement_ack_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_announcement_ack_user_id ON public.announcement_acknowledgments USING btree (user_id);


--
-- Name: ix_app_users_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_app_users_created_at ON public.app_users USING btree (created_at DESC);


--
-- Name: ix_app_users_personnel_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_app_users_personnel_id ON public.app_users USING btree (personnel_id);


--
-- Name: ix_cartable_item_reads_item; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_item_reads_item ON public.cartable_item_reads USING btree (cartable_item_id);


--
-- Name: ix_cartable_item_reads_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_item_reads_user ON public.cartable_item_reads USING btree (user_id);


--
-- Name: ix_cartable_items_assignee_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_assignee_id ON public.cartable_items USING btree (assignee_id);


--
-- Name: ix_cartable_items_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_created_at ON public.cartable_items USING btree (created_at DESC);


--
-- Name: ix_cartable_items_initiator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_initiator_id ON public.cartable_items USING btree (initiator_id);


--
-- Name: ix_cartable_items_module; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_module ON public.cartable_items USING btree (module);


--
-- Name: ix_cartable_items_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_status ON public.cartable_items USING btree (status);


--
-- Name: ix_cartable_items_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_cartable_items_tracking_code ON public.cartable_items USING btree (tracking_code) WHERE ((tracking_code IS NOT NULL) AND (tracking_code <> ''::text));


--
-- Name: ix_checklist_items_activity_card_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_checklist_items_activity_card_id ON public.checklist_items USING btree (activity_card_id);


--
-- Name: ix_coding_formats_linked_to; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_coding_formats_linked_to ON public.coding_formats USING btree (linked_to);


--
-- Name: ix_coding_formats_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_coding_formats_sort ON public.coding_formats USING btree (sort_order);


--
-- Name: ix_control_room_reports_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_control_room_reports_created_at ON public.control_room_reports USING btree (created_at DESC);


--
-- Name: ix_control_room_reports_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_control_room_reports_report_date ON public.control_room_reports USING btree (report_date);


--
-- Name: ix_control_room_reports_shift; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_control_room_reports_shift ON public.control_room_reports USING btree (shift);


--
-- Name: ix_equipment_boms_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_boms_equipment_id ON public.equipment_boms USING btree (equipment_id);


--
-- Name: ix_equipment_boms_part_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_boms_part_id ON public.equipment_boms USING btree (part_id);


--
-- Name: ix_equipment_class_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_class_id ON public.equipment USING btree (class_id);


--
-- Name: ix_equipment_classes_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_classes_created_at ON public.equipment_classes USING btree (created_at DESC);


--
-- Name: ix_equipment_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_created_at ON public.equipment USING btree (created_at DESC);


--
-- Name: ix_equipment_group_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_group_id ON public.equipment USING btree (group_id);


--
-- Name: ix_equipment_groups_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_groups_class ON public.equipment_groups USING btree (class_id);


--
-- Name: ix_equipment_groups_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_groups_created_at ON public.equipment_groups USING btree (created_at DESC);


--
-- Name: ix_equipment_local_names_class_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_local_names_class_id ON public.equipment_local_names USING btree (class_id);


--
-- Name: ix_equipment_local_names_group_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_local_names_group_id ON public.equipment_local_names USING btree (group_id);


--
-- Name: ix_equipment_location_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_location_id ON public.equipment USING btree (location_id);


--
-- Name: ix_equipment_runtime_hours_created_by; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_runtime_hours_created_by ON public.equipment_runtime_hours USING btree (created_by);


--
-- Name: ix_equipment_tree_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_tree_equipment_id ON public.equipment_tree USING btree (equipment_id);


--
-- Name: ix_equipment_tree_parent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_equipment_tree_parent_id ON public.equipment_tree USING btree (parent_id);


--
-- Name: ix_evaluation_criteria_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_evaluation_criteria_created_at ON public.evaluation_criteria USING btree (created_at DESC);


--
-- Name: ix_evaluation_criteria_org_unit; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_evaluation_criteria_org_unit ON public.evaluation_criteria USING btree (org_unit_id);


--
-- Name: ix_evaluation_periods_title; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_evaluation_periods_title ON public.evaluation_periods USING btree (title);


--
-- Name: ix_factory_goods_exits_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_factory_goods_exits_date ON public.factory_goods_exits USING btree (exit_date);


--
-- Name: ix_factory_goods_exits_tracking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_factory_goods_exits_tracking ON public.factory_goods_exits USING btree (tracking_code);


--
-- Name: ix_hse_reports_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_hse_reports_status ON public.hse_reports USING btree (status);


--
-- Name: ix_hse_reports_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_hse_reports_tracking_code ON public.hse_reports USING btree (tracking_code) WHERE (tracking_code IS NOT NULL);


--
-- Name: ix_hse_reports_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_hse_reports_type ON public.hse_reports USING btree (type) WHERE (type IS NOT NULL);


--
-- Name: ix_lab_reports_operator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_lab_reports_operator_id ON public.lab_reports USING btree (operator_id);


--
-- Name: ix_lab_reports_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_lab_reports_report_date ON public.lab_reports USING btree (report_date);


--
-- Name: ix_lab_reports_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_lab_reports_tracking_code ON public.lab_reports USING btree (tracking_code) WHERE (tracking_code IS NOT NULL);


--
-- Name: ix_locations_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_locations_created_at ON public.locations USING btree (created_at DESC);


--
-- Name: ix_locations_parent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_locations_parent_id ON public.locations USING btree (parent_id);


--
-- Name: ix_maintenance_plans_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_maintenance_plans_equipment_id ON public.maintenance_plans USING btree (equipment_id);


--
-- Name: ix_meeting_minutes_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_meeting_minutes_created ON public.meeting_minutes USING btree (created_at DESC);


--
-- Name: ix_meeting_minutes_creator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_meeting_minutes_creator_id ON public.meeting_minutes USING btree (creator_id);


--
-- Name: ix_meeting_minutes_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_meeting_minutes_date ON public.meeting_minutes USING btree (meeting_date);


--
-- Name: ix_messages_receiver_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_messages_receiver_id ON public.messages USING btree (receiver_id);


--
-- Name: ix_messages_sender_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_messages_sender_id ON public.messages USING btree (sender_id);


--
-- Name: ix_org_chart_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_chart_created_at ON public.org_chart USING btree (created_at DESC);


--
-- Name: ix_org_chart_manager_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_chart_manager_id ON public.org_chart USING btree (manager_id);


--
-- Name: ix_org_chart_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_chart_parent ON public.org_chart USING btree (parent_id) WHERE (parent_id IS NOT NULL);


--
-- Name: ix_org_chart_parent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_org_chart_parent_id ON public.org_chart USING btree (parent_id);


--
-- Name: ix_part_categories_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_categories_created_at ON public.part_categories USING btree (created_at DESC);


--
-- Name: ix_part_categories_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_categories_parent ON public.part_categories USING btree (parent_id) WHERE (parent_id IS NOT NULL);


--
-- Name: ix_part_categories_parent_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_categories_parent_id ON public.part_categories USING btree (parent_id);


--
-- Name: ix_part_request_items_part_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_request_items_part_id ON public.part_request_items USING btree (part_id);


--
-- Name: ix_part_request_items_request_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_request_items_request_id ON public.part_request_items USING btree (request_id);


--
-- Name: ix_part_requests_items; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_requests_items ON public.part_requests USING gin (items);


--
-- Name: ix_part_requests_requester_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_requests_requester_id ON public.part_requests USING btree (requester_id);


--
-- Name: ix_part_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_requests_status ON public.part_requests USING btree (status);


--
-- Name: ix_part_requests_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_requests_tracking_code ON public.part_requests USING btree (tracking_code) WHERE ((tracking_code IS NOT NULL) AND (tracking_code <> ''::text));


--
-- Name: ix_part_requests_work_order_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_part_requests_work_order_id ON public.part_requests USING btree (work_order_id);


--
-- Name: ix_parts_category_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_category_id ON public.parts USING btree (category_id);


--
-- Name: ix_parts_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_code ON public.parts USING btree (code);


--
-- Name: ix_parts_consumption_unit_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_consumption_unit_id ON public.parts USING btree (consumption_unit_id) WHERE (consumption_unit_id IS NOT NULL);


--
-- Name: ix_parts_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_created_at ON public.parts USING btree (created_at DESC);


--
-- Name: ix_parts_is_low_stock; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_is_low_stock ON public.parts USING btree (is_low_stock);


--
-- Name: ix_parts_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_name ON public.parts USING btree (name);


--
-- Name: ix_parts_stock_unit_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_parts_stock_unit_id ON public.parts USING btree (stock_unit_id) WHERE (stock_unit_id IS NOT NULL);


--
-- Name: ix_performance_eval_period; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_performance_eval_period ON public.performance_evaluations USING btree (period);


--
-- Name: ix_performance_eval_personnel; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_performance_eval_personnel ON public.performance_evaluations USING btree (personnel_id);


--
-- Name: ix_performance_evaluations_evaluator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_performance_evaluations_evaluator_id ON public.performance_evaluations USING btree (evaluator_id);


--
-- Name: ix_personal_notes_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personal_notes_user_id ON public.personal_notes USING btree (user_id);


--
-- Name: ix_personnel_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_created_at ON public.personnel USING btree (created_at DESC);


--
-- Name: ix_personnel_missions_personnel_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_missions_personnel_id ON public.personnel_missions USING btree (personnel_id);


--
-- Name: ix_personnel_missions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_missions_status ON public.personnel_missions USING btree (status);


--
-- Name: ix_personnel_missions_tracking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_missions_tracking ON public.personnel_missions USING btree (tracking_code);


--
-- Name: ix_personnel_org_unit_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_org_unit_id ON public.personnel USING btree (org_unit_id);


--
-- Name: ix_personnel_skills_level; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_skills_level ON public.personnel_skills USING btree (level);


--
-- Name: ix_personnel_skills_personnel; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_skills_personnel ON public.personnel_skills USING btree (personnel_id);


--
-- Name: ix_personnel_skills_skill; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_personnel_skills_skill ON public.personnel_skills USING btree (skill_name);


--
-- Name: ix_pm_plans_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_pm_plans_equipment_id ON public.pm_plans USING btree (equipment_id);


--
-- Name: ix_pm_plans_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_pm_plans_is_active ON public.pm_plans USING btree (is_active) WHERE (is_active = true);


--
-- Name: ix_process_modules_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_process_modules_active ON public.process_modules USING btree (is_active);


--
-- Name: ix_process_modules_module_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_process_modules_module_key ON public.process_modules USING btree (module_key);


--
-- Name: ix_process_modules_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_process_modules_sort ON public.process_modules USING btree (sort_order, title);


--
-- Name: ix_process_modules_active_workflow; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_process_modules_active_workflow ON public.process_modules USING btree (active_workflow_id) WHERE (active_workflow_id IS NOT NULL);


--
-- Name: ix_production_reports_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_production_reports_created_at ON public.production_reports USING btree (created_at DESC);


--
-- Name: ix_production_reports_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_production_reports_report_date ON public.production_reports USING btree (report_date);


--
-- Name: ix_project_attachments_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_attachments_project_id ON public.project_attachments USING btree (project_id);


--
-- Name: ix_project_milestones_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_milestones_project_id ON public.project_milestones USING btree (project_id);


--
-- Name: ix_project_objectives_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_objectives_project_id ON public.project_objectives USING btree (project_id);


--
-- Name: ix_projects_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_projects_created ON public.projects USING btree (created_at DESC);


--
-- Name: ix_projects_manager_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_projects_manager_id ON public.projects USING btree (manager_id);


--
-- Name: ix_projects_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_projects_status ON public.projects USING btree (status);


--
-- Name: ix_projects_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_projects_tracking_code ON public.projects USING btree (tracking_code) WHERE (tracking_code IS NOT NULL);


--
-- Name: ix_purchase_requests_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_purchase_requests_created ON public.purchase_requests USING btree (created_at DESC);


--
-- Name: ix_purchase_requests_requester_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_purchase_requests_requester_id ON public.purchase_requests USING btree (requester_id);


--
-- Name: ix_purchase_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_purchase_requests_status ON public.purchase_requests USING btree (status);


--
-- Name: ix_report_control_room_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_control_room_created_at ON public.report_control_room USING btree (created_at DESC);


--
-- Name: ix_report_control_room_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_control_room_report_date ON public.report_control_room USING btree (report_date);


--
-- Name: ix_report_definitions_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_definitions_active ON public.report_definitions USING btree (is_active);


--
-- Name: ix_report_definitions_updated_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_definitions_updated_at ON public.report_definitions USING btree (updated_at DESC);


--
-- Name: ix_report_definitions_template_module_path; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_definitions_template_module_path ON public.report_definitions USING btree (((template_schema ->> 'modulePath'::text))) WHERE ((template_schema ->> 'modulePath'::text) IS NOT NULL);


--
-- Name: ix_report_modules_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_modules_active ON public.report_modules USING btree (is_active);


--
-- Name: ix_report_modules_definition_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_modules_definition_slug ON public.report_modules USING btree (definition_slug);


--
-- Name: ix_report_modules_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_modules_sort ON public.report_modules USING btree (sort_order, title);


--
-- Name: ix_report_records_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_records_created_at ON public.report_records USING btree (created_at DESC);


--
-- Name: ix_report_records_definition_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_records_definition_id ON public.report_records USING btree (definition_id);


--
-- Name: ix_report_records_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_records_report_date ON public.report_records USING btree (report_date);


--
-- Name: ix_report_templates_module; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_templates_module ON public.report_templates USING btree (target_module);


--
-- Name: ix_report_templates_module_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_report_templates_module_active ON public.report_templates USING btree (target_module, is_active);


--
-- Name: ix_scale_reports_operator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_scale_reports_operator_id ON public.scale_reports USING btree (operator_id);


--
-- Name: ix_scale_reports_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_scale_reports_report_date ON public.scale_reports USING btree (report_date);


--
-- Name: ix_scale_reports_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_scale_reports_tracking_code ON public.scale_reports USING btree (tracking_code) WHERE (tracking_code IS NOT NULL);


--
-- Name: ix_service_repair_requests_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_service_repair_requests_equipment_id ON public.service_repair_requests USING btree (equipment_id);


--
-- Name: ix_service_repair_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_service_repair_requests_status ON public.service_repair_requests USING btree (status);


--
-- Name: ix_service_repair_requests_tracking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_service_repair_requests_tracking ON public.service_repair_requests USING btree (tracking_code);


--
-- Name: ix_shift_reports_shift_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_shift_reports_shift_date ON public.shift_reports USING btree (shift_date);


--
-- Name: ix_shift_reports_supervisor_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_shift_reports_supervisor_id ON public.shift_reports USING btree (supervisor_id);


--
-- Name: ix_shifts_sort_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_shifts_sort_order ON public.shifts USING btree (sort_order);


--
-- Name: ix_technical_documents_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_documents_created ON public.technical_documents USING btree (created_at DESC);


--
-- Name: ix_technical_documents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_documents_status ON public.technical_documents USING btree (status);


--
-- Name: ix_technical_documents_tracking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_documents_tracking ON public.technical_documents USING btree (tracking_code) WHERE ((tracking_code IS NOT NULL) AND (tracking_code <> ''::text));


--
-- Name: ix_technical_documents_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_documents_type ON public.technical_documents USING btree (type);


--
-- Name: ix_technical_suggestions_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_suggestions_created ON public.technical_suggestions USING btree (created_at DESC);


--
-- Name: ix_technical_suggestions_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_suggestions_status ON public.technical_suggestions USING btree (status);


--
-- Name: ix_technical_suggestions_tracking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_suggestions_tracking ON public.technical_suggestions USING btree (tracking_code);


--
-- Name: ix_technical_suggestions_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_technical_suggestions_user_id ON public.technical_suggestions USING btree (user_id);


--
-- Name: ix_training_courses_title; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_training_courses_title ON public.training_courses USING btree (title);


--
-- Name: ix_warehouse_reports_operator_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_warehouse_reports_operator_id ON public.warehouse_reports USING btree (operator_id);


--
-- Name: ix_warehouse_reports_part_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_warehouse_reports_part_id ON public.warehouse_reports USING btree (part_id);


--
-- Name: ix_warehouse_reports_report_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_warehouse_reports_report_date ON public.warehouse_reports USING btree (report_date);


--
-- Name: ix_warehouse_reports_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_warehouse_reports_tracking_code ON public.warehouse_reports USING btree (tracking_code) WHERE (tracking_code IS NOT NULL);


--
-- Name: ix_work_orders_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_created_at ON public.work_orders USING btree (created_at DESC);


--
-- Name: ix_work_orders_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_equipment_id ON public.work_orders USING btree (equipment_id);


--
-- Name: ix_work_orders_location_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_location_id ON public.work_orders USING btree (location_id);


--
-- Name: ix_work_orders_request_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_request_date ON public.work_orders USING btree (request_date);


--
-- Name: ix_work_orders_requester_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_requester_id ON public.work_orders USING btree (requester_id);


--
-- Name: ix_work_orders_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_status ON public.work_orders USING btree (status);


--
-- Name: ix_work_orders_tracking_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_orders_tracking_code ON public.work_orders USING btree (tracking_code) WHERE ((tracking_code IS NOT NULL) AND (tracking_code <> ''::text));


--
-- Name: ix_work_permits_approver_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_permits_approver_id ON public.work_permits USING btree (approver_id);


--
-- Name: ix_work_permits_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_permits_created ON public.work_permits USING btree (created_at DESC);


--
-- Name: ix_work_permits_equipment_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_permits_equipment_id ON public.work_permits USING btree (equipment_id);


--
-- Name: ix_work_permits_requester_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_permits_requester_id ON public.work_permits USING btree (requester_id);


--
-- Name: ix_work_permits_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_work_permits_status ON public.work_permits USING btree (status);


--
-- Name: ix_workflow_definitions_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_workflow_definitions_active ON public.workflow_definitions USING btree (process_module_slug, is_active);


--
-- Name: ix_workflow_definitions_process; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_workflow_definitions_process ON public.workflow_definitions USING btree (process_module_slug);


--
-- Name: ix_workflow_history_cartable; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_workflow_history_cartable ON public.workflow_history USING btree (cartable_item_id, created_at DESC);


--
-- Name: uq_import_tool_profiles_active_per_module; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_import_tool_profiles_active_per_module ON public.import_tool_profiles USING btree (module_key) WHERE (is_active = true);


--
-- Name: ux_report_definitions_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_report_definitions_slug ON public.report_definitions USING btree (slug);


--
-- Name: ux_report_templates_template_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX ux_report_templates_template_key ON public.report_templates USING btree (template_key);


--
-- Name: app_settings tr_app_settings_announcement_version; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tr_app_settings_announcement_version BEFORE UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.bump_announcement_version();


--
-- Name: user_column_preferences tr_user_column_preferences_updated; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tr_user_column_preferences_updated BEFORE UPDATE ON public.user_column_preferences FOR EACH ROW EXECUTE FUNCTION public.update_user_column_preferences_updated_at();


--
-- Name: activity_cards trg_audit_activity_cards; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_activity_cards AFTER INSERT OR DELETE OR UPDATE ON public.activity_cards FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: app_users trg_audit_app_users; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_app_users AFTER INSERT OR DELETE OR UPDATE ON public.app_users FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: cartable_items trg_audit_cartable_items; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_cartable_items AFTER INSERT OR DELETE OR UPDATE ON public.cartable_items FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: checklist_items trg_audit_checklist_items; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_checklist_items AFTER INSERT OR DELETE OR UPDATE ON public.checklist_items FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: control_room_reports trg_audit_control_room_reports; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_control_room_reports AFTER INSERT OR DELETE OR UPDATE ON public.control_room_reports FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment trg_audit_equipment; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment AFTER INSERT OR DELETE OR UPDATE ON public.equipment FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment_classes trg_audit_equipment_classes; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment_classes AFTER INSERT OR DELETE OR UPDATE ON public.equipment_classes FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment_groups trg_audit_equipment_groups; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment_groups AFTER INSERT OR DELETE OR UPDATE ON public.equipment_groups FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment_local_names trg_audit_equipment_local_names; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment_local_names AFTER INSERT OR DELETE OR UPDATE ON public.equipment_local_names FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment_runtime_hours trg_audit_equipment_runtime_hours; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment_runtime_hours AFTER INSERT OR DELETE OR UPDATE ON public.equipment_runtime_hours FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: equipment_tree trg_audit_equipment_tree; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_equipment_tree AFTER INSERT OR DELETE OR UPDATE ON public.equipment_tree FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: evaluation_criteria trg_audit_evaluation_criteria; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_evaluation_criteria AFTER INSERT OR DELETE OR UPDATE ON public.evaluation_criteria FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: evaluation_periods trg_audit_evaluation_periods; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_evaluation_periods AFTER INSERT OR DELETE OR UPDATE ON public.evaluation_periods FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: factory_goods_exits trg_audit_factory_goods_exits; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_factory_goods_exits AFTER INSERT OR DELETE OR UPDATE ON public.factory_goods_exits FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: lab_reports trg_audit_lab_reports; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_lab_reports AFTER INSERT OR DELETE OR UPDATE ON public.lab_reports FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: locations trg_audit_locations; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_locations AFTER INSERT OR DELETE OR UPDATE ON public.locations FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: maintenance_plans trg_audit_maintenance_plans; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_maintenance_plans AFTER INSERT OR DELETE OR UPDATE ON public.maintenance_plans FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: measurement_units trg_audit_measurement_units; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_measurement_units AFTER INSERT OR DELETE OR UPDATE ON public.measurement_units FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: org_chart trg_audit_org_chart; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_org_chart AFTER INSERT OR DELETE OR UPDATE ON public.org_chart FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: part_categories trg_audit_part_categories; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_part_categories AFTER INSERT OR DELETE OR UPDATE ON public.part_categories FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: part_requests trg_audit_part_requests; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_part_requests AFTER INSERT OR DELETE OR UPDATE ON public.part_requests FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: parts trg_audit_parts; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_parts AFTER INSERT OR DELETE OR UPDATE ON public.parts FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: personnel trg_audit_personnel; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_personnel AFTER INSERT OR DELETE OR UPDATE ON public.personnel FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: personnel_missions trg_audit_personnel_missions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_personnel_missions AFTER INSERT OR DELETE OR UPDATE ON public.personnel_missions FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: production_plans trg_audit_production_plans; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_production_plans AFTER INSERT OR DELETE OR UPDATE ON public.production_plans FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: production_reports trg_audit_production_reports; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_production_reports AFTER INSERT OR DELETE OR UPDATE ON public.production_reports FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: report_definitions trg_audit_report_definitions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_report_definitions AFTER INSERT OR DELETE OR UPDATE ON public.report_definitions FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: report_records trg_audit_report_records; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_report_records AFTER INSERT OR DELETE OR UPDATE ON public.report_records FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: service_repair_requests trg_audit_service_repair_requests; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_service_repair_requests AFTER INSERT OR DELETE OR UPDATE ON public.service_repair_requests FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: shift_reports trg_audit_shift_reports; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_shift_reports AFTER INSERT OR DELETE OR UPDATE ON public.shift_reports FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: system_logs trg_audit_system_logs; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_system_logs AFTER INSERT OR DELETE OR UPDATE ON public.system_logs FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: user_column_preferences trg_audit_user_column_preferences; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_user_column_preferences AFTER INSERT OR DELETE OR UPDATE ON public.user_column_preferences FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: user_groups trg_audit_user_groups; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_user_groups AFTER INSERT OR DELETE OR UPDATE ON public.user_groups FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: warehouse_reports trg_audit_warehouse_reports; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_warehouse_reports AFTER INSERT OR DELETE OR UPDATE ON public.warehouse_reports FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: work_orders trg_audit_work_orders; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_work_orders AFTER INSERT OR DELETE OR UPDATE ON public.work_orders FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: cartable_items trg_cartable_items_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_cartable_items_updated_at BEFORE UPDATE ON public.cartable_items FOR EACH ROW EXECUTE FUNCTION public.set_cartable_items_updated_at();


--
-- Name: control_room_reports trg_control_room_reports_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_control_room_reports_updated_at BEFORE UPDATE ON public.control_room_reports FOR EACH ROW EXECUTE FUNCTION public.set_generic_updated_at();


--
-- Name: import_tool_profiles trg_import_tool_profiles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_import_tool_profiles_updated_at BEFORE UPDATE ON public.import_tool_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_import_tool_profiles();


--
-- Name: process_modules trg_process_modules_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_process_modules_updated_at BEFORE UPDATE ON public.process_modules FOR EACH ROW EXECUTE FUNCTION public.set_process_modules_updated_at();


--
-- Name: process_modules trg_audit_process_modules; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_process_modules AFTER INSERT OR DELETE OR UPDATE ON public.process_modules FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: production_reports trg_production_reports_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_production_reports_updated_at BEFORE UPDATE ON public.production_reports FOR EACH ROW EXECUTE FUNCTION public.set_generic_updated_at();


--
-- Name: report_definitions trg_report_definitions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_report_definitions_updated_at BEFORE UPDATE ON public.report_definitions FOR EACH ROW EXECUTE FUNCTION public.set_report_builder_updated_at();


--
-- Name: report_modules trg_report_modules_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_report_modules_updated_at BEFORE UPDATE ON public.report_modules FOR EACH ROW EXECUTE FUNCTION public.set_report_modules_updated_at();


--
-- Name: report_modules trg_audit_report_modules; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_report_modules AFTER INSERT OR DELETE OR UPDATE ON public.report_modules FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: report_records trg_report_records_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_report_records_updated_at BEFORE UPDATE ON public.report_records FOR EACH ROW EXECUTE FUNCTION public.set_report_builder_updated_at();


--
-- Name: report_templates trg_report_templates_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_report_templates_updated_at BEFORE UPDATE ON public.report_templates FOR EACH ROW EXECUTE FUNCTION public.set_generic_updated_at();


--
-- Name: workflow_definitions trg_workflow_definitions_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_workflow_definitions_updated_at BEFORE UPDATE ON public.workflow_definitions FOR EACH ROW EXECUTE FUNCTION public.set_workflow_definitions_updated_at();


--
-- Name: workflow_definitions trg_audit_workflow_definitions; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_audit_workflow_definitions AFTER INSERT OR DELETE OR UPDATE ON public.workflow_definitions FOR EACH ROW EXECUTE FUNCTION public.audit_data_change();


--
-- Name: announcement_acknowledgments announcement_acknowledgments_app_settings_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcement_acknowledgments
    ADD CONSTRAINT announcement_acknowledgments_app_settings_id_fkey FOREIGN KEY (app_settings_id) REFERENCES public.app_settings(id) ON DELETE CASCADE;


--
-- Name: announcement_acknowledgments announcement_acknowledgments_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcement_acknowledgments
    ADD CONSTRAINT announcement_acknowledgments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE CASCADE;


--
-- Name: app_users app_users_personnel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT app_users_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES public.personnel(id);


--
-- Name: cartable_item_reads cartable_item_reads_cartable_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_item_reads
    ADD CONSTRAINT cartable_item_reads_cartable_item_id_fkey FOREIGN KEY (cartable_item_id) REFERENCES public.cartable_items(id) ON DELETE CASCADE;


--
-- Name: cartable_items cartable_items_assignee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_items
    ADD CONSTRAINT cartable_items_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES public.app_users(id);


--
-- Name: cartable_items cartable_items_initiator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cartable_items
    ADD CONSTRAINT cartable_items_initiator_id_fkey FOREIGN KEY (initiator_id) REFERENCES public.app_users(id);


--
-- Name: checklist_items checklist_items_activity_card_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.checklist_items
    ADD CONSTRAINT checklist_items_activity_card_id_fkey FOREIGN KEY (activity_card_id) REFERENCES public.activity_cards(id);


--
-- Name: equipment_boms equipment_boms_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_boms
    ADD CONSTRAINT equipment_boms_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id) ON DELETE CASCADE;


--
-- Name: equipment_boms equipment_boms_part_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_boms
    ADD CONSTRAINT equipment_boms_part_id_fkey FOREIGN KEY (part_id) REFERENCES public.parts(id) ON DELETE CASCADE;


--
-- Name: equipment equipment_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.equipment_classes(id) ON DELETE SET NULL;


--
-- Name: equipment equipment_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.equipment_groups(id) ON DELETE SET NULL;


--
-- Name: equipment_groups equipment_groups_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_groups
    ADD CONSTRAINT equipment_groups_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.equipment_classes(id);


--
-- Name: equipment_local_names equipment_local_names_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_local_names
    ADD CONSTRAINT equipment_local_names_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.equipment_classes(id);


--
-- Name: equipment_local_names equipment_local_names_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_local_names
    ADD CONSTRAINT equipment_local_names_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.equipment_groups(id);


--
-- Name: equipment equipment_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE SET NULL;


--
-- Name: equipment_runtime_hours equipment_runtime_hours_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_runtime_hours
    ADD CONSTRAINT equipment_runtime_hours_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.app_users(id);


--
-- Name: equipment_runtime_hours equipment_runtime_hours_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_runtime_hours
    ADD CONSTRAINT equipment_runtime_hours_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: equipment_tree equipment_tree_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_tree
    ADD CONSTRAINT equipment_tree_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id) ON DELETE CASCADE;


--
-- Name: equipment_tree equipment_tree_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment_tree
    ADD CONSTRAINT equipment_tree_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.equipment_tree(id);


--
-- Name: evaluation_criteria evaluation_criteria_org_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.evaluation_criteria
    ADD CONSTRAINT evaluation_criteria_org_unit_id_fkey FOREIGN KEY (org_unit_id) REFERENCES public.org_chart(id);


--
-- Name: lab_reports lab_reports_operator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_reports
    ADD CONSTRAINT lab_reports_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES public.app_users(id);


--
-- Name: locations locations_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.locations(id);


--
-- Name: maintenance_plans maintenance_plans_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.maintenance_plans
    ADD CONSTRAINT maintenance_plans_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id) ON DELETE CASCADE;


--
-- Name: meeting_minutes meeting_minutes_creator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES public.app_users(id);


--
-- Name: org_chart org_chart_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_chart
    ADD CONSTRAINT org_chart_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES public.personnel(id);


--
-- Name: org_chart org_chart_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.org_chart
    ADD CONSTRAINT org_chart_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.org_chart(id);


--
-- Name: part_categories part_categories_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_categories
    ADD CONSTRAINT part_categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.part_categories(id);


--
-- Name: part_request_items part_request_items_part_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_request_items
    ADD CONSTRAINT part_request_items_part_id_fkey FOREIGN KEY (part_id) REFERENCES public.parts(id);


--
-- Name: part_request_items part_request_items_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_request_items
    ADD CONSTRAINT part_request_items_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.part_requests(id) ON DELETE CASCADE;


--
-- Name: part_requests part_requests_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_requests
    ADD CONSTRAINT part_requests_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.app_users(id);


--
-- Name: part_requests part_requests_work_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.part_requests
    ADD CONSTRAINT part_requests_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES public.cartable_items(id);


--
-- Name: parts parts_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parts
    ADD CONSTRAINT parts_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.part_categories(id);


--
-- Name: parts parts_consumption_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parts
    ADD CONSTRAINT parts_consumption_unit_id_fkey FOREIGN KEY (consumption_unit_id) REFERENCES public.measurement_units(id);


--
-- Name: parts parts_stock_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parts
    ADD CONSTRAINT parts_stock_unit_id_fkey FOREIGN KEY (stock_unit_id) REFERENCES public.measurement_units(id);


--
-- Name: performance_evaluations performance_evaluations_evaluator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.performance_evaluations
    ADD CONSTRAINT performance_evaluations_evaluator_id_fkey FOREIGN KEY (evaluator_id) REFERENCES public.app_users(id);


--
-- Name: performance_evaluations performance_evaluations_personnel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.performance_evaluations
    ADD CONSTRAINT performance_evaluations_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES public.personnel(id);


--
-- Name: personal_notes personal_notes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personal_notes
    ADD CONSTRAINT personal_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE CASCADE;


--
-- Name: personnel_missions personnel_missions_personnel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel_missions
    ADD CONSTRAINT personnel_missions_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES public.personnel(id);


--
-- Name: personnel personnel_org_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel
    ADD CONSTRAINT personnel_org_unit_id_fkey FOREIGN KEY (org_unit_id) REFERENCES public.org_chart(id);


--
-- Name: personnel_skills personnel_skills_personnel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel_skills
    ADD CONSTRAINT personnel_skills_personnel_id_fkey FOREIGN KEY (personnel_id) REFERENCES public.personnel(id) ON DELETE CASCADE;


--
-- Name: pm_plans pm_plans_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pm_plans
    ADD CONSTRAINT pm_plans_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: project_attachments project_attachments_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_attachments
    ADD CONSTRAINT project_attachments_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_milestones project_milestones_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_milestones
    ADD CONSTRAINT project_milestones_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: project_objectives project_objectives_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_objectives
    ADD CONSTRAINT project_objectives_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;


--
-- Name: projects projects_manager_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_manager_id_fkey FOREIGN KEY (manager_id) REFERENCES public.personnel(id);


--
-- Name: purchase_requests purchase_requests_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.app_users(id);


--
-- Name: report_records report_records_definition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_records
    ADD CONSTRAINT report_records_definition_id_fkey FOREIGN KEY (definition_id) REFERENCES public.report_definitions(id) ON DELETE CASCADE;


--
-- Name: scale_reports scale_reports_operator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.scale_reports
    ADD CONSTRAINT scale_reports_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES public.app_users(id);


--
-- Name: service_repair_requests service_repair_requests_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_repair_requests
    ADD CONSTRAINT service_repair_requests_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: technical_suggestions technical_suggestions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.technical_suggestions
    ADD CONSTRAINT technical_suggestions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id);


--
-- Name: user_column_preferences user_column_preferences_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_column_preferences
    ADD CONSTRAINT user_column_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE CASCADE;


--
-- Name: warehouse_reports warehouse_reports_operator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouse_reports
    ADD CONSTRAINT warehouse_reports_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES public.app_users(id);


--
-- Name: warehouse_reports warehouse_reports_part_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouse_reports
    ADD CONSTRAINT warehouse_reports_part_id_fkey FOREIGN KEY (part_id) REFERENCES public.parts(id);


--
-- Name: work_orders work_orders_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: work_orders work_orders_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id);


--
-- Name: work_orders work_orders_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_orders
    ADD CONSTRAINT work_orders_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.app_users(id);


--
-- Name: work_permits work_permits_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_permits
    ADD CONSTRAINT work_permits_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES public.app_users(id);


--
-- Name: work_permits work_permits_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_permits
    ADD CONSTRAINT work_permits_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: work_permits work_permits_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.work_permits
    ADD CONSTRAINT work_permits_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.app_users(id);


--
-- Name: workflow_definitions workflow_definitions_process_module_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_definitions
    ADD CONSTRAINT workflow_definitions_process_module_slug_fkey FOREIGN KEY (process_module_slug) REFERENCES public.process_modules(slug) ON UPDATE CASCADE;


--
-- Name: report_modules report_modules_definition_slug_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.report_modules
    ADD CONSTRAINT report_modules_definition_slug_fkey FOREIGN KEY (definition_slug) REFERENCES public.report_definitions(slug) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: process_modules process_modules_active_workflow_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.process_modules
    ADD CONSTRAINT process_modules_active_workflow_id_fkey FOREIGN KEY (active_workflow_id) REFERENCES public.workflow_definitions(id) ON DELETE SET NULL;


--
-- Name: announcement_acknowledgments Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.announcement_acknowledgments USING (true) WITH CHECK (true);


--
-- Name: coding_formats Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.coding_formats USING (true) WITH CHECK (true);


--
-- Name: personnel_skills Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.personnel_skills USING (true) WITH CHECK (true);


--
-- Name: report_control_room Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.report_control_room USING (true) WITH CHECK (true);


--
-- Name: shift_types Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.shift_types USING (true) WITH CHECK (true);


--
-- Name: shifts Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.shifts USING (true) WITH CHECK (true);


--
-- Name: user_column_preferences Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.user_column_preferences USING (true) WITH CHECK (true);


--
-- Name: work_activity_types Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.work_activity_types USING (true) WITH CHECK (true);


--
-- Name: work_order_priorities Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.work_order_priorities USING (true) WITH CHECK (true);


--
-- Name: work_order_status Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.work_order_status USING (true) WITH CHECK (true);


--
-- Name: work_types Enable all access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Enable all access" ON public.work_types USING (true) WITH CHECK (true);


--
-- Name: activity_cards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activity_cards ENABLE ROW LEVEL SECURITY;

--
-- Name: activity_cards activity_cards_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_cards_delete_open ON public.activity_cards FOR DELETE TO anon, authenticated USING (true);


--
-- Name: activity_cards activity_cards_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_cards_insert_open ON public.activity_cards FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: activity_cards activity_cards_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_cards_select_open ON public.activity_cards FOR SELECT TO anon, authenticated USING (true);


--
-- Name: activity_cards activity_cards_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY activity_cards_update_open ON public.activity_cards FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: announcement_acknowledgments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.announcement_acknowledgments ENABLE ROW LEVEL SECURITY;

--
-- Name: app_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: app_settings app_settings_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_settings_delete_open ON public.app_settings FOR DELETE TO anon, authenticated USING (true);


--
-- Name: app_settings app_settings_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_settings_insert_open ON public.app_settings FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: app_settings app_settings_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_settings_select_open ON public.app_settings FOR SELECT TO anon, authenticated USING (true);


--
-- Name: app_settings app_settings_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_settings_update_open ON public.app_settings FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: app_users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

--
-- Name: app_users app_users_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_users_delete_open ON public.app_users FOR DELETE TO anon, authenticated USING (true);


--
-- Name: app_users app_users_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_users_insert_open ON public.app_users FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: app_users app_users_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_users_select_open ON public.app_users FOR SELECT TO anon, authenticated USING (true);


--
-- Name: app_users app_users_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_users_update_open ON public.app_users FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: cartable_item_reads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cartable_item_reads ENABLE ROW LEVEL SECURITY;

--
-- Name: cartable_item_reads cartable_item_reads_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_item_reads_all ON public.cartable_item_reads TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: cartable_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.cartable_items ENABLE ROW LEVEL SECURITY;

--
-- Name: cartable_items cartable_items_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_items_delete_open ON public.cartable_items FOR DELETE TO anon, authenticated USING (true);


--
-- Name: cartable_items cartable_items_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_items_insert_open ON public.cartable_items FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: cartable_items cartable_items_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_items_select_open ON public.cartable_items FOR SELECT TO anon, authenticated USING (true);


--
-- Name: cartable_items cartable_items_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_items_update_open ON public.cartable_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: cartable_items cartable_items_write_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY cartable_items_write_open ON public.cartable_items TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: checklist_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.checklist_items ENABLE ROW LEVEL SECURITY;

--
-- Name: checklist_items checklist_items_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY checklist_items_delete_open ON public.checklist_items FOR DELETE TO anon, authenticated USING (true);


--
-- Name: checklist_items checklist_items_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY checklist_items_insert_open ON public.checklist_items FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: checklist_items checklist_items_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY checklist_items_select_open ON public.checklist_items FOR SELECT TO anon, authenticated USING (true);


--
-- Name: checklist_items checklist_items_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY checklist_items_update_open ON public.checklist_items FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: coding_formats; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.coding_formats ENABLE ROW LEVEL SECURITY;

--
-- Name: control_room_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.control_room_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: control_room_reports control_room_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY control_room_reports_delete_open ON public.control_room_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: control_room_reports control_room_reports_insert_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY control_room_reports_insert_anon_auth ON public.control_room_reports FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: control_room_reports control_room_reports_select_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY control_room_reports_select_anon_auth ON public.control_room_reports FOR SELECT TO anon, authenticated USING (true);


--
-- Name: control_room_reports control_room_reports_update_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY control_room_reports_update_anon_auth ON public.control_room_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: data_change_audit; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.data_change_audit ENABLE ROW LEVEL SECURITY;

--
-- Name: data_change_audit data_change_audit_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY data_change_audit_delete_open ON public.data_change_audit FOR DELETE TO anon, authenticated USING (true);


--
-- Name: data_change_audit data_change_audit_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY data_change_audit_insert_open ON public.data_change_audit FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: data_change_audit data_change_audit_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY data_change_audit_select_open ON public.data_change_audit FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_boms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_boms ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_boms equipment_boms_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_boms_delete_open ON public.equipment_boms FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_classes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_classes ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_classes equipment_classes_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_classes_delete_open ON public.equipment_classes FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_classes equipment_classes_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_classes_insert_open ON public.equipment_classes FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: equipment_classes equipment_classes_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_classes_select_open ON public.equipment_classes FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment_classes equipment_classes_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_classes_update_open ON public.equipment_classes FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: equipment equipment_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_delete_open ON public.equipment FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_groups equipment_groups_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_groups_delete_open ON public.equipment_groups FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_groups equipment_groups_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_groups_insert_open ON public.equipment_groups FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: equipment_groups equipment_groups_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_groups_select_open ON public.equipment_groups FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment_groups equipment_groups_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_groups_update_open ON public.equipment_groups FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: equipment equipment_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_insert_open ON public.equipment FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: equipment_local_names; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_local_names ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_local_names equipment_local_names_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_local_names_delete_open ON public.equipment_local_names FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_local_names equipment_local_names_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_local_names_insert_open ON public.equipment_local_names FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: equipment_local_names equipment_local_names_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_local_names_select_open ON public.equipment_local_names FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment_local_names equipment_local_names_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_local_names_update_open ON public.equipment_local_names FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: equipment_runtime_hours; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_runtime_hours ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_runtime_hours equipment_runtime_hours_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_runtime_hours_all ON public.equipment_runtime_hours TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: equipment equipment_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_select_open ON public.equipment FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment_tree; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment_tree ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment_tree equipment_tree_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_tree_delete_open ON public.equipment_tree FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_tree equipment_tree_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_tree_insert_open ON public.equipment_tree FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: equipment_tree equipment_tree_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_tree_select_open ON public.equipment_tree FOR SELECT TO anon, authenticated USING (true);


--
-- Name: equipment_tree equipment_tree_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_tree_update_open ON public.equipment_tree FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: equipment equipment_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_update_open ON public.equipment FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: evaluation_criteria; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.evaluation_criteria ENABLE ROW LEVEL SECURITY;

--
-- Name: evaluation_criteria evaluation_criteria_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_criteria_delete_open ON public.evaluation_criteria FOR DELETE TO anon, authenticated USING (true);


--
-- Name: evaluation_criteria evaluation_criteria_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_criteria_insert_open ON public.evaluation_criteria FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: evaluation_criteria evaluation_criteria_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_criteria_select_open ON public.evaluation_criteria FOR SELECT TO anon, authenticated USING (true);


--
-- Name: evaluation_criteria evaluation_criteria_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_criteria_update_open ON public.evaluation_criteria FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: evaluation_periods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.evaluation_periods ENABLE ROW LEVEL SECURITY;

--
-- Name: evaluation_periods evaluation_periods_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_periods_delete_open ON public.evaluation_periods FOR DELETE TO anon, authenticated USING (true);


--
-- Name: evaluation_periods evaluation_periods_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_periods_insert_open ON public.evaluation_periods FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: evaluation_periods evaluation_periods_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_periods_select_open ON public.evaluation_periods FOR SELECT TO anon, authenticated USING (true);


--
-- Name: evaluation_periods evaluation_periods_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY evaluation_periods_update_open ON public.evaluation_periods FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: factory_goods_exits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.factory_goods_exits ENABLE ROW LEVEL SECURITY;

--
-- Name: factory_goods_exits factory_goods_exits_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY factory_goods_exits_all ON public.factory_goods_exits USING (true) WITH CHECK (true);


--
-- Name: hse_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hse_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: hse_reports hse_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY hse_reports_delete_open ON public.hse_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: import_tool_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.import_tool_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: import_tool_profiles import_tool_profiles_select_anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY import_tool_profiles_select_anon ON public.import_tool_profiles FOR SELECT TO anon, authenticated USING (true);


--
-- Name: import_tool_profiles import_tool_profiles_write_anon; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY import_tool_profiles_write_anon ON public.import_tool_profiles TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: lab_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.lab_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: lab_reports lab_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lab_reports_delete_open ON public.lab_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: lab_reports lab_reports_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lab_reports_insert_open ON public.lab_reports FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: lab_reports lab_reports_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lab_reports_select_open ON public.lab_reports FOR SELECT TO anon, authenticated USING (true);


--
-- Name: lab_reports lab_reports_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY lab_reports_update_open ON public.lab_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: locations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

--
-- Name: locations locations_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY locations_delete_open ON public.locations FOR DELETE TO anon, authenticated USING (true);


--
-- Name: locations locations_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY locations_insert_open ON public.locations FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: locations locations_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY locations_select_open ON public.locations FOR SELECT TO anon, authenticated USING (true);


--
-- Name: locations locations_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY locations_update_open ON public.locations FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: maintenance_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.maintenance_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: maintenance_plans maintenance_plans_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY maintenance_plans_delete_open ON public.maintenance_plans FOR DELETE TO anon, authenticated USING (true);


--
-- Name: maintenance_plans maintenance_plans_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY maintenance_plans_insert_open ON public.maintenance_plans FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: maintenance_plans maintenance_plans_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY maintenance_plans_select_open ON public.maintenance_plans FOR SELECT TO anon, authenticated USING (true);


--
-- Name: maintenance_plans maintenance_plans_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY maintenance_plans_update_open ON public.maintenance_plans FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: measurement_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.measurement_units ENABLE ROW LEVEL SECURITY;

--
-- Name: measurement_units measurement_units_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY measurement_units_delete_open ON public.measurement_units FOR DELETE TO anon, authenticated USING (true);


--
-- Name: measurement_units measurement_units_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY measurement_units_insert_open ON public.measurement_units FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: measurement_units measurement_units_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY measurement_units_select_open ON public.measurement_units FOR SELECT TO anon, authenticated USING (true);


--
-- Name: measurement_units measurement_units_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY measurement_units_update_open ON public.measurement_units FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: meeting_minutes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.meeting_minutes ENABLE ROW LEVEL SECURITY;

--
-- Name: meeting_minutes meeting_minutes_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY meeting_minutes_delete_open ON public.meeting_minutes FOR DELETE TO anon, authenticated USING (true);


--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

--
-- Name: messages messages_anon_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY messages_anon_all ON public.messages TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: org_chart; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.org_chart ENABLE ROW LEVEL SECURITY;

--
-- Name: org_chart org_chart_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_chart_delete_open ON public.org_chart FOR DELETE TO anon, authenticated USING (true);


--
-- Name: org_chart org_chart_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_chart_insert_open ON public.org_chart FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: org_chart org_chart_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_chart_select_open ON public.org_chart FOR SELECT TO anon, authenticated USING (true);


--
-- Name: org_chart org_chart_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_chart_update_open ON public.org_chart FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: part_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.part_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: part_categories part_categories_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_categories_delete_open ON public.part_categories FOR DELETE TO anon, authenticated USING (true);


--
-- Name: part_categories part_categories_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_categories_insert_open ON public.part_categories FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: part_categories part_categories_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_categories_select_open ON public.part_categories FOR SELECT TO anon, authenticated USING (true);


--
-- Name: part_categories part_categories_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_categories_update_open ON public.part_categories FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: part_request_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.part_request_items ENABLE ROW LEVEL SECURITY;

--
-- Name: part_request_items part_request_items_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_request_items_delete_open ON public.part_request_items FOR DELETE TO anon, authenticated USING (true);


--
-- Name: part_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.part_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: part_requests part_requests_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_requests_delete_open ON public.part_requests FOR DELETE TO anon, authenticated USING (true);


--
-- Name: part_requests part_requests_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_requests_insert_open ON public.part_requests FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: part_requests part_requests_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_requests_select_open ON public.part_requests FOR SELECT TO anon, authenticated USING (true);


--
-- Name: part_requests part_requests_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY part_requests_update_open ON public.part_requests FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: parts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;

--
-- Name: parts parts_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY parts_delete_open ON public.parts FOR DELETE TO anon, authenticated USING (true);


--
-- Name: parts parts_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY parts_insert_open ON public.parts FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: parts parts_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY parts_select_open ON public.parts FOR SELECT TO anon, authenticated USING (true);


--
-- Name: parts parts_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY parts_update_open ON public.parts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: performance_evaluations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.performance_evaluations ENABLE ROW LEVEL SECURITY;

--
-- Name: performance_evaluations performance_evaluations_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY performance_evaluations_delete_open ON public.performance_evaluations FOR DELETE TO anon, authenticated USING (true);


--
-- Name: personal_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.personal_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: personal_notes personal_notes_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personal_notes_delete_open ON public.personal_notes FOR DELETE TO anon, authenticated USING (true);


--
-- Name: personnel; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.personnel ENABLE ROW LEVEL SECURITY;

--
-- Name: personnel personnel_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personnel_delete_open ON public.personnel FOR DELETE TO anon, authenticated USING (true);


--
-- Name: personnel personnel_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personnel_insert_open ON public.personnel FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: personnel_missions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.personnel_missions ENABLE ROW LEVEL SECURITY;

--
-- Name: personnel_missions personnel_missions_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personnel_missions_all ON public.personnel_missions USING (true) WITH CHECK (true);


--
-- Name: personnel personnel_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personnel_select_open ON public.personnel FOR SELECT TO anon, authenticated USING (true);


--
-- Name: personnel_skills; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.personnel_skills ENABLE ROW LEVEL SECURITY;

--
-- Name: personnel personnel_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY personnel_update_open ON public.personnel FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: pm_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pm_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: pm_plans pm_plans_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY pm_plans_delete_open ON public.pm_plans FOR DELETE TO anon, authenticated USING (true);


--
-- Name: process_modules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.process_modules ENABLE ROW LEVEL SECURITY;

--
-- Name: process_modules process_modules_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY process_modules_select_open ON public.process_modules FOR SELECT TO anon, authenticated USING (true);


--
-- Name: process_modules process_modules_write_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY process_modules_write_open ON public.process_modules TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: production_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.production_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: production_plans production_plans_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_plans_delete_open ON public.production_plans FOR DELETE TO anon, authenticated USING (true);


--
-- Name: production_plans production_plans_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_plans_insert_open ON public.production_plans FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: production_plans production_plans_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_plans_select_open ON public.production_plans FOR SELECT TO anon, authenticated USING (true);


--
-- Name: production_plans production_plans_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_plans_update_open ON public.production_plans FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: production_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.production_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: production_reports production_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_reports_delete_open ON public.production_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: production_reports production_reports_insert_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_reports_insert_anon_auth ON public.production_reports FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: production_reports production_reports_select_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_reports_select_anon_auth ON public.production_reports FOR SELECT TO anon, authenticated USING (true);


--
-- Name: production_reports production_reports_update_anon_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY production_reports_update_anon_auth ON public.production_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: project_attachments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_attachments ENABLE ROW LEVEL SECURITY;

--
-- Name: project_attachments project_attachments_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_attachments_delete_open ON public.project_attachments FOR DELETE TO anon, authenticated USING (true);


--
-- Name: project_milestones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;

--
-- Name: project_milestones project_milestones_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_milestones_delete_open ON public.project_milestones FOR DELETE TO anon, authenticated USING (true);


--
-- Name: project_objectives; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.project_objectives ENABLE ROW LEVEL SECURITY;

--
-- Name: project_objectives project_objectives_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY project_objectives_delete_open ON public.project_objectives FOR DELETE TO anon, authenticated USING (true);


--
-- Name: projects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

--
-- Name: projects projects_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY projects_delete_open ON public.projects FOR DELETE TO anon, authenticated USING (true);


--
-- Name: purchase_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_requests purchase_requests_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY purchase_requests_delete_open ON public.purchase_requests FOR DELETE TO anon, authenticated USING (true);


--
-- Name: equipment_boms read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.equipment_boms FOR SELECT TO authenticated USING (true);


--
-- Name: hse_reports read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.hse_reports FOR SELECT TO authenticated USING (true);


--
-- Name: meeting_minutes read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.meeting_minutes FOR SELECT TO authenticated USING (true);


--
-- Name: part_request_items read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.part_request_items FOR SELECT TO authenticated USING (true);


--
-- Name: performance_evaluations read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.performance_evaluations FOR SELECT TO authenticated USING (true);


--
-- Name: pm_plans read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.pm_plans FOR SELECT TO authenticated USING (true);


--
-- Name: project_attachments read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.project_attachments FOR SELECT TO authenticated USING (true);


--
-- Name: project_milestones read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.project_milestones FOR SELECT TO authenticated USING (true);


--
-- Name: project_objectives read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.project_objectives FOR SELECT TO authenticated USING (true);


--
-- Name: projects read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.projects FOR SELECT TO authenticated USING (true);


--
-- Name: purchase_requests read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.purchase_requests FOR SELECT TO authenticated USING (true);


--
-- Name: report_templates read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.report_templates FOR SELECT TO authenticated USING (true);


--
-- Name: scale_reports read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.scale_reports FOR SELECT TO authenticated USING (true);


--
-- Name: system_config read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.system_config FOR SELECT TO authenticated USING (true);


--
-- Name: technical_documents read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.technical_documents FOR SELECT TO authenticated USING (true);


--
-- Name: technical_suggestions read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.technical_suggestions FOR SELECT TO authenticated USING (true);


--
-- Name: training_courses read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.training_courses FOR SELECT TO authenticated USING (true);


--
-- Name: work_permits read_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY read_auth ON public.work_permits FOR SELECT TO authenticated USING (true);


--
-- Name: report_control_room; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_control_room ENABLE ROW LEVEL SECURITY;

--
-- Name: report_definitions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_definitions ENABLE ROW LEVEL SECURITY;

--
-- Name: report_definitions report_definitions_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_definitions_delete_open ON public.report_definitions FOR DELETE TO anon, authenticated USING (true);


--
-- Name: report_definitions report_definitions_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_definitions_insert_open ON public.report_definitions FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: report_definitions report_definitions_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_definitions_select_open ON public.report_definitions FOR SELECT TO anon, authenticated USING (true);


--
-- Name: report_definitions report_definitions_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_definitions_update_open ON public.report_definitions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: report_modules; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_modules ENABLE ROW LEVEL SECURITY;

--
-- Name: report_modules report_modules_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_modules_delete_open ON public.report_modules FOR DELETE TO anon, authenticated USING ((NOT is_builtin));


--
-- Name: report_modules report_modules_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_modules_insert_open ON public.report_modules FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: report_modules report_modules_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_modules_select_open ON public.report_modules FOR SELECT TO anon, authenticated USING (true);


--
-- Name: report_modules report_modules_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_modules_update_open ON public.report_modules FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: report_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_records ENABLE ROW LEVEL SECURITY;

--
-- Name: report_records report_records_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_records_delete_open ON public.report_records FOR DELETE TO anon, authenticated USING (true);


--
-- Name: report_records report_records_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_records_insert_open ON public.report_records FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: report_records report_records_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_records_select_open ON public.report_records FOR SELECT TO anon, authenticated USING (true);


--
-- Name: report_records report_records_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_records_update_open ON public.report_records FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: report_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.report_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: report_templates report_templates_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY report_templates_delete_open ON public.report_templates FOR DELETE TO anon, authenticated USING (true);


--
-- Name: scale_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.scale_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: scale_reports scale_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY scale_reports_delete_open ON public.scale_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: service_repair_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_repair_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: service_repair_requests service_repair_requests_all; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_repair_requests_all ON public.service_repair_requests USING (true) WITH CHECK (true);


--
-- Name: shift_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shift_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: shift_reports shift_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shift_reports_delete_open ON public.shift_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: shift_reports shift_reports_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shift_reports_insert_open ON public.shift_reports FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: shift_reports shift_reports_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shift_reports_select_open ON public.shift_reports FOR SELECT TO anon, authenticated USING (true);


--
-- Name: shift_reports shift_reports_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shift_reports_update_open ON public.shift_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: shift_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shift_types ENABLE ROW LEVEL SECURITY;

--
-- Name: shifts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;

--
-- Name: system_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;

--
-- Name: system_config system_config_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY system_config_delete_open ON public.system_config FOR DELETE TO anon, authenticated USING (true);


--
-- Name: system_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: system_logs system_logs_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY system_logs_delete_open ON public.system_logs FOR DELETE TO anon, authenticated USING (true);


--
-- Name: system_logs system_logs_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY system_logs_insert_open ON public.system_logs FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: system_logs system_logs_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY system_logs_select_open ON public.system_logs FOR SELECT TO anon, authenticated USING (true);


--
-- Name: system_logs system_logs_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY system_logs_update_open ON public.system_logs FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: technical_documents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.technical_documents ENABLE ROW LEVEL SECURITY;

--
-- Name: technical_documents technical_documents_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY technical_documents_delete_open ON public.technical_documents FOR DELETE TO anon, authenticated USING (true);


--
-- Name: technical_suggestions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.technical_suggestions ENABLE ROW LEVEL SECURITY;

--
-- Name: technical_suggestions technical_suggestions_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY technical_suggestions_delete_open ON public.technical_suggestions FOR DELETE TO anon, authenticated USING (true);


--
-- Name: training_courses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.training_courses ENABLE ROW LEVEL SECURITY;

--
-- Name: training_courses training_courses_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY training_courses_delete_open ON public.training_courses FOR DELETE TO anon, authenticated USING (true);


--
-- Name: user_column_preferences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_column_preferences ENABLE ROW LEVEL SECURITY;

--
-- Name: user_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: user_groups user_groups_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_groups_delete_open ON public.user_groups FOR DELETE TO anon, authenticated USING (true);


--
-- Name: user_groups user_groups_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_groups_insert_open ON public.user_groups FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: user_groups user_groups_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_groups_select_open ON public.user_groups FOR SELECT TO anon, authenticated USING (true);


--
-- Name: user_groups user_groups_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY user_groups_update_open ON public.user_groups FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: warehouse_reports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.warehouse_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: warehouse_reports warehouse_reports_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY warehouse_reports_delete_open ON public.warehouse_reports FOR DELETE TO anon, authenticated USING (true);


--
-- Name: warehouse_reports warehouse_reports_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY warehouse_reports_insert_open ON public.warehouse_reports FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: warehouse_reports warehouse_reports_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY warehouse_reports_select_open ON public.warehouse_reports FOR SELECT TO anon, authenticated USING (true);


--
-- Name: warehouse_reports warehouse_reports_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY warehouse_reports_update_open ON public.warehouse_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: work_activity_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_activity_types ENABLE ROW LEVEL SECURITY;

--
-- Name: work_order_priorities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_order_priorities ENABLE ROW LEVEL SECURITY;

--
-- Name: work_order_status; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_order_status ENABLE ROW LEVEL SECURITY;

--
-- Name: work_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: work_orders work_orders_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY work_orders_delete_open ON public.work_orders FOR DELETE TO anon, authenticated USING (true);


--
-- Name: work_orders work_orders_insert_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY work_orders_insert_open ON public.work_orders FOR INSERT TO anon, authenticated WITH CHECK (true);


--
-- Name: work_orders work_orders_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY work_orders_select_open ON public.work_orders FOR SELECT TO anon, authenticated USING (true);


--
-- Name: work_orders work_orders_update_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY work_orders_update_open ON public.work_orders FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: work_permits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_permits ENABLE ROW LEVEL SECURITY;

--
-- Name: work_permits work_permits_delete_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY work_permits_delete_open ON public.work_permits FOR DELETE TO anon, authenticated USING (true);


--
-- Name: work_types; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.work_types ENABLE ROW LEVEL SECURITY;

--
-- Name: workflow_definitions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workflow_definitions ENABLE ROW LEVEL SECURITY;

--
-- Name: workflow_definitions workflow_definitions_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflow_definitions_select_open ON public.workflow_definitions FOR SELECT TO anon, authenticated USING (true);


--
-- Name: workflow_definitions workflow_definitions_write_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflow_definitions_write_open ON public.workflow_definitions TO anon, authenticated USING (true) WITH CHECK (true);


--
-- Name: workflow_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workflow_history ENABLE ROW LEVEL SECURITY;

--
-- Name: workflow_history workflow_history_select_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflow_history_select_open ON public.workflow_history FOR SELECT TO anon, authenticated USING (true);


--
-- Name: workflow_history workflow_history_write_open; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workflow_history_write_open ON public.workflow_history TO anon, authenticated USING (true) WITH CHECK (true);


--
-- PostgreSQL database dump complete
--

\unrestrict s58M7PJAYoiRnimZm5r214PGaSakSC5Fzyy32YQhnl8ZIkw64d2d3n1Lc12qDR1

