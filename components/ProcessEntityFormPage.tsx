import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Loader2, Save, X } from 'lucide-react';
import { DataPage } from './DataPage';
import DynamicFormRenderer from './DynamicFormRenderer';
import { User } from '../types';
import { ProcessFormDefinition } from '../services/processFormDefinitions';
import {
  dbRowToFormValues,
  deleteEntityRecords,
  getListColumns,
  saveEntityFormRecord,
} from '../services/entityFormRuntime';
import { useServerTable } from '../hooks/useServerTable';
import { fetchMasterData } from '../workflowStore';
import { getShamsiDate, formatRegisteredAt } from '../utils';
import { defaultVisibleKeysFromColumns } from '../utils/columnVisibility';
import { formatDbError } from '../utils/formatDbError';
import { showSaveSuccess, showError } from '../utils/feedback';
import { enrichPerformanceEvaluation, PERFORMANCE_LIST_SELECT } from '../utils/performanceDisplay';
import { ReportFieldSchema, ReportTabSchema } from '../services/reportDefinitions';

function ensureTabsCoverFields(
  tabs: ReportTabSchema[],
  fields: ReportFieldSchema[]
): ReportTabSchema[] {
  const base = tabs.length
    ? [...tabs]
    : [{ id: 'tab-main', label: 'عمومی', color: 'gray', icon: 'clipboard' as const }];
  const known = new Set(base.map(t => t.id));
  for (const field of fields) {
    const tabId = field.tabId || base[0]?.id || 'tab-main';
    if (!known.has(tabId)) {
      base.push({ id: tabId, label: tabId, color: 'gray', icon: 'clipboard' });
      known.add(tabId);
    }
  }
  return base;
}

interface Props {
  def: ProcessFormDefinition;
  user: User;
  /** مسیر /.../new — فرم ثبت جدید بلافاصله باز شود */
  autoOpenNew?: boolean;
  /** مسیر بازگشت به لیست (مثلاً /work-orders) */
  listPath?: string;
}

export const ProcessEntityFormPage: React.FC<Props> = ({
  def,
  user,
  autoOpenNew = false,
  listPath,
}) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'LIST' | 'FORM'>(autoOpenNew ? 'FORM' : 'LIST');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValue, setFormValue] = useState<Record<string, unknown>>({});
  const [personnel, setPersonnel] = useState<unknown[]>([]);
  const [orgUnits, setOrgUnits] = useState<unknown[]>([]);
  const [saving, setSaving] = useState(false);

  const listSelect = useMemo(
    () => (def.slug === 'performance' ? PERFORMANCE_LIST_SELECT : '*'),
    [def.slug]
  );

  const fields = (def.form_schema?.fields || []) as ReportFieldSchema[];
  const tabs = useMemo(
    () => ensureTabsCoverFields(
      (def.form_schema?.tabs?.length ? def.form_schema.tabs : []) as ReportTabSchema[],
      fields
    ),
    [def.form_schema?.tabs, fields]
  );
  const groups = def.form_schema?.groups || [];

  const columns = useMemo(() => getListColumns(def, fields), [def, fields]);

  // ستون‌های قابل جستجو (همهٔ ستون‌های لیست؛ در API محلی ilike به ::text کست می‌شود)
  const searchColumns = useMemo(() => columns.map(c => c.key), [columns]);

  const table = useServerTable<Record<string, unknown>>({
    table: def.entity_table,
    select: listSelect,
    searchColumns,
    initialSort: { key: 'created_at', direction: 'desc' },
    initialPageSize: 10,
  });
  const records = table.rows;
  const loading = table.loading;
  const loadRecords = table.reload;

  const orgById = useMemo(
    () => new Map<string, { name?: string }>(
      (orgUnits as { id?: string; name?: string }[]).map((o) => [String(o.id), o])
    ),
    [orgUnits]
  );

  const displayRecords = useMemo(() => {
    if (def.slug !== 'performance') return records;
    return records.map((row) => enrichPerformanceEvaluation(row, orgById));
  }, [records, def.slug, orgById]);

  useEffect(() => {
    fetchMasterData('personnel').then(setPersonnel);
    fetchMasterData('org_chart').then(setOrgUnits);
  }, []);

  // نمایش خطای واکشی در صورت وجود
  useEffect(() => {
    if (table.error) console.error('خطا در واکشی رکوردها:', table.error);
  }, [table.error]);

  // با تعویض منو/ماژول همیشه لیست رکوردها نمایش داده شود، نه فرم
  useEffect(() => {
    if (autoOpenNew) return;
    setMode('LIST');
    setEditingId(null);
    setFormValue({});
    setSelectedIds([]);
  }, [def.slug, autoOpenNew]);

  const buildNewFormValue = useCallback(() => {
    const initial: Record<string, unknown> = {};
    fields.forEach(field => {
      if (field.defaultValue !== undefined && field.defaultValue !== '') {
        initial[field.key] = field.defaultValue;
      }
    });
    if (!initial.request_date && fields.some(x => x.key === 'request_date')) {
      initial.request_date = getShamsiDate();
    }
    if (!initial.request_date && fields.some(x => x.key === 'exit_date')) {
      initial.exit_date = getShamsiDate();
    }
    if (!initial.mission_date && fields.some(x => x.key === 'mission_date')) {
      initial.mission_date = getShamsiDate();
      initial.start_date = getShamsiDate();
      initial.end_date = getShamsiDate();
    }
    return initial;
  }, [fields]);

  useEffect(() => {
    if (!autoOpenNew) return;
    setEditingId(null);
    setFormValue(buildNewFormValue());
    setMode('FORM');
  }, [autoOpenNew, def.slug, buildNewFormValue]);

  const exitForm = useCallback(() => {
    if (autoOpenNew && listPath) {
      navigate(listPath);
      return;
    }
    setMode('LIST');
    setEditingId(null);
    setFormValue({});
  }, [autoOpenNew, listPath, navigate]);

  const openNew = () => {
    setEditingId(null);
    setFormValue(buildNewFormValue());
    setMode('FORM');
  };

  const openEdit = (row: Record<string, unknown>) => {
    setEditingId(String(row.id));
    setFormValue(dbRowToFormValues(row, fields));
    setMode('FORM');
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveEntityFormRecord(def, user, formValue, editingId);
      showSaveSuccess();
      if (autoOpenNew && listPath) {
        navigate(listPath);
        return;
      }
      setMode('LIST');
      setEditingId(null);
      setFormValue({});
      await loadRecords();
    } catch (e) {
      if ((e as Error)?.message !== 'validation_failed') {
        showError(formatDbError(e));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ids: string[]) => {
    if (!ids.length) return;
    if (!window.confirm('حذف رکورد(ها)؟')) return;
    try {
      await deleteEntityRecords(def.entity_table, ids);
      setSelectedIds([]);
      await loadRecords();
    } catch (e) {
      showError(formatDbError(e));
    }
  };

  const tableColumns = [
    ...columns.map(c => ({
      header: c.label,
      sortKey: c.key,
      accessor: (row: Record<string, unknown>) => {
        const val = row[c.key];
        if (val == null || val === '') return '—';
        if (typeof val === 'object') return JSON.stringify(val).slice(0, 40);
        return String(val);
      },
    })),
    {
      header: 'تاریخ ثبت',
      sortKey: 'created_at',
      accessor: (row: Record<string, unknown>) => formatRegisteredAt(row.created_at as string | undefined, '—'),
    },
  ];

  if (mode === 'FORM') {
    return (
      <div className="p-4 max-w-5xl mx-auto pb-24">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-bold">{editingId ? 'ویرایش' : 'ثبت جدید'} — {def.title}</h1>
          <button
            type="button"
            onClick={exitForm}
            className="p-2 rounded-lg border hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl border p-4">
          <DynamicFormRenderer
            fields={fields}
            tabs={tabs}
            groups={groups}
            value={formValue}
            onChange={setFormValue}
            personnel={personnel as never[]}
          />
        </div>
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/90 dark:bg-gray-900/90 border-t flex justify-end gap-2 z-40">
          <button type="button" onClick={exitForm} className="px-4 py-2 border rounded-lg">انصراف</button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2 bg-primary text-white rounded-lg flex items-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            ذخیره
          </button>
        </div>
      </div>
    );
  }

  return (
    <DataPage
      title={def.title}
      icon={FilePlus2}
      data={displayRecords as { id: string }[]}
      isLoading={loading}
      columns={tableColumns}
      selectedIds={selectedIds}
      onSelect={setSelectedIds}
      onAdd={openNew}
      onEdit={(item) => {
        const row = (item ?? records.find(r => String(r.id) === selectedIds[0])) as Record<string, unknown> | undefined;
        if (row) openEdit(row);
      }}
      onViewDetails={(row) => openEdit(row as Record<string, unknown>)}
      onDelete={handleDelete}
      onReload={loadRecords}
      exportName={def.slug}
      columnVisibilityKey={`process_form:${def.slug}`}
      defaultVisibleColumnKeys={defaultVisibleKeysFromColumns(tableColumns)}
      serverError={table.error}
    />
  );
};

export default ProcessEntityFormPage;
