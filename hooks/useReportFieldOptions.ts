import { useEffect, useMemo, useState } from 'react';
import type { ReportFieldSchema } from '../services/reportDefinitions';
import {
  fetchSelectOptionsFromTable,
  fieldNeedsDynamicOptions,
  resolveOptionsTable,
  type SelectOption,
} from '../utils/selectOptionsFromTable';

/** گزینه‌های select/radio/multi_select را از جداول پایه (مثل shifts، shift_types) بارگذاری می‌کند. */
export function useReportFieldOptions(fields: ReportFieldSchema[]): ReportFieldSchema[] {
  const [tableOptions, setTableOptions] = useState<Record<string, SelectOption[]>>({});

  const tablesKey = useMemo(() => {
    const tables = new Set<string>();
    for (const f of fields) {
      const table = resolveOptionsTable(f);
      if (table && fieldNeedsDynamicOptions(f)) tables.add(table);
    }
    return Array.from(tables).sort().join('\0');
  }, [fields]);

  useEffect(() => {
    const tables = tablesKey ? tablesKey.split('\0') : [];
    if (!tables.length) {
      setTableOptions({});
      return;
    }
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        tables.map(async table => [table, await fetchSelectOptionsFromTable(table)] as const),
      );
      if (!cancelled) setTableOptions(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [tablesKey]);

  return useMemo(
    () =>
      fields.map(f => {
        const table = resolveOptionsTable(f);
        if (!table || !fieldNeedsDynamicOptions(f)) return f;
        const opts = tableOptions[table];
        const base = { ...f, optionsTable: f.optionsTable ?? table };
        // هرگز از options ثابت snapshot‌شده استفاده نکن — فقط مقادیر DB
        if (opts === undefined) {
          const { options: _removed, ...rest } = base;
          return rest;
        }
        return { ...base, options: opts };
      }),
    [fields, tableOptions],
  );
}
