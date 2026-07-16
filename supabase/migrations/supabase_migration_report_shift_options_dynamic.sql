-- فرم‌های گزارش: فیلدهای شیفت/نوبت کاری → optionsTable (بدون options ثابت)
UPDATE report_definitions rd
SET form_schema = jsonb_set(
  rd.form_schema,
  '{fields}',
  (
    SELECT COALESCE(jsonb_agg(normalized ORDER BY ord), '[]'::jsonb)
    FROM (
      SELECT
        ord,
        CASE
          WHEN elem->>'type' IN ('select', 'multi_select', 'radio')
               AND elem->>'key' IN ('shift_name', 'shift', 'shift_type') THEN
            (elem - 'options') || jsonb_build_object(
              'optionsTable',
              CASE elem->>'key' WHEN 'shift_type' THEN 'shift_types' ELSE 'shifts' END
            )
          ELSE elem
        END AS normalized
      FROM jsonb_array_elements(rd.form_schema->'fields') WITH ORDINALITY AS t(elem, ord)
    ) x
  ),
  true
)
WHERE rd.form_schema ? 'fields'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(rd.form_schema->'fields') f
    WHERE f->>'key' IN ('shift_name', 'shift', 'shift_type')
      AND f->>'type' IN ('select', 'multi_select', 'radio')
  );
