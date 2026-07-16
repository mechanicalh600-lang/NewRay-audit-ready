import type { ReactNode } from 'react';
import type { ReportDefinition } from '../services/reportDefinitions';
import { formatRegisteredAt } from './index';
export function reportListPageKey(slugOrId: string): string {
  return `report_list:${slugOrId}`;
}

const SKIP_LIST_FIELD_TYPES = new Set([
  'container',
  'matrix',
  'repeatable_list',
  'time_pair',
  'attendance',
  'section',
  'divider',
]);

/** پیش‌فرض نمایش لیست اتاق کنترل وقتی list_schema کامل نیست */
const CONTROL_ROOM_DEFAULT_VISIBLE = [
  'tracking_code',
  'payload.report_date',
  'payload.shift_name',
  'payload.supervisor_name',
  'created_at',
];

function formatListCell(value: unknown): string {
  if (value == null || value === '') return '-';
  if (typeof value === 'object') return '-';
  return String(value);
}

function normalizeModulePath(path: unknown): string {
  return '/' + String(path || '').replace(/^\/+/, '');
}

export type ReportListColumn = {
  header: string;
  accessor: (row: any) => ReactNode;
  sortKey: string;
};

/** ستون‌های لیست رکورد گزارش — list_schema + فیلدهای جدید form_schema به‌صورت خودکار */
export function buildDynamicReportListColumns(definition: ReportDefinition): {
  columns: ReportListColumn[];
  defaultVisibleKeys: string[];
} {
  const listCols = definition.list_schema?.columns || [];
  const listVisibleByKey = new Map<string, boolean>();
  for (const c of listCols) {
    const key = (c.key || '').trim();
    if (key) listVisibleByKey.set(key, c.visible !== false);
  }

  const codeCol = {
    header: 'کد گزارش',
    accessor: (row: any) => row.tracking_code ?? row.payload?.tracking_code ?? '-',
    sortKey: 'tracking_code',
  };

  const usedKeys = new Set<string>(['tracking_code']);
  const schemaCols: ReportListColumn[] = [];

  const pushFieldColumn = (key: string, label: string) => {
    if (!key || usedKeys.has(key) || key.toLowerCase() === 'tracking_code') return;
    usedKeys.add(key);
    schemaCols.push({
      header: label || key,
      accessor: (row: any) => formatListCell(row.payload?.[key] ?? row[key]),
      sortKey: `payload.${key}`,
    });
  };

  for (const c of listCols) {
    pushFieldColumn((c.key || '').trim(), c.label || c.key || '');
  }

  const fields = definition.form_schema?.fields || [];
  for (const f of fields) {
    const key = (f.key || '').trim();
    if (!key || usedKeys.has(key) || SKIP_LIST_FIELD_TYPES.has(f.type)) continue;
    pushFieldColumn(key, f.label || key);
    if (!listVisibleByKey.has(key)) listVisibleByKey.set(key, false);
  }

  const createdCol = {
    header: 'تاریخ ثبت',
    accessor: (row: any) => formatRegisteredAt(row.created_at),
    sortKey: 'created_at',
  };

  const columns = [codeCol, ...schemaCols, createdCol];
  const allSortKeys = new Set(columns.map(c => c.sortKey));

  const defaultFromListSchema = listCols
    .filter(c => {
      const key = (c.key || '').trim();
      return key && key.toLowerCase() !== 'tracking_code' && c.visible !== false;
    })
    .map(c => `payload.${(c.key || '').trim()}`)
    .filter(k => allSortKeys.has(k));

  let defaultVisibleKeys: string[];
  if (defaultFromListSchema.length > 0) {
    defaultVisibleKeys = ['tracking_code', ...defaultFromListSchema, 'created_at'];
  } else if (schemaCols.length > 0) {
    defaultVisibleKeys = [
      'tracking_code',
      ...schemaCols.slice(0, 6).map(c => c.sortKey),
      'created_at',
    ];
  } else {
    defaultVisibleKeys = columns.map(c => c.sortKey);
  }

  const modulePath = normalizeModulePath((definition.template_schema as any)?.modulePath);
  if (modulePath === '/control-room') {
    const crPicked = CONTROL_ROOM_DEFAULT_VISIBLE.filter(k => allSortKeys.has(k));
    if (crPicked.length > 0) defaultVisibleKeys = crPicked;
  }

  return { columns, defaultVisibleKeys };
}
