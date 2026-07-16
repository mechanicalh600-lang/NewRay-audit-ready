import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  Trash2,
  FileText,
  Hash,
  Calendar,
  Clock3,
  ListChecks,
  Search,
  ClipboardList,
  CheckSquare,
  Users,
  Layers,
  Timer,
  Grid3X3,
  FileUp,
  Repeat,
  Calculator,
} from 'lucide-react';
import type { ReportFieldSchema, ReportTabSchema } from '../../services/reportDefinitions';
import { FIELD_WIDTH_OPTIONS } from '../../utils/formFieldWidth';
import {
  SELECT_OPTIONS_TABLES,
  SELECT_OPTIONS_TABLE_CONFIG,
  MATRIX_QUERY_TABLES,
} from '../../pages/reports/reportFormDesign.constants';
import { fetchMasterData } from '../../workflowStore';
import { parseSelectOptions } from './parseSelectOptions';
import { showError } from '../../utils/feedback';

export const FIELD_TYPE_OPTIONS: Array<{
  id: ReportFieldSchema['type'];
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'text', title: 'متن', Icon: FileText },
  { id: 'number', title: 'عدد', Icon: Hash },
  { id: 'date', title: 'تاریخ', Icon: Calendar },
  { id: 'time', title: 'زمان', Icon: Clock3 },
  { id: 'select', title: 'لیست انتخابی', Icon: ListChecks },
  { id: 'multi_select', title: 'چندانتخابی', Icon: ListChecks },
  { id: 'radio', title: 'تک‌انتخاب (رادیویی)', Icon: ListChecks },
  { id: 'lookup', title: 'رابطه/جستجو', Icon: Search },
  { id: 'textarea', title: 'متن چندخطی', Icon: ClipboardList },
  { id: 'checkbox', title: 'چک‌باکس', Icon: CheckSquare },
  { id: 'attendance', title: 'حضور و غیاب', Icon: Users },
  { id: 'repeatable_list', title: 'لیست تکرارشونده', Icon: Layers },
  { id: 'time_pair', title: 'جفت زمان', Icon: Timer },
  { id: 'matrix', title: 'ماتریس', Icon: Grid3X3 },
  { id: 'file', title: 'آپلود فایل', Icon: FileUp },
  { id: 'repeatable_section', title: 'بخش تکرارشونده', Icon: Repeat },
  { id: 'computed', title: 'فیلد محاسباتی', Icon: Calculator },
];

/** عملگرهای مجاز برای شرط‌های requiredIf و showIf */
type ConditionalOp = NonNullable<ReportFieldSchema['requiredIf']>['op'];

const CONDITIONAL_OPS: Array<{ value: ConditionalOp; label: string }> = [
  { value: 'eq', label: 'مساوی (=)' },
  { value: 'neq', label: 'نامساوی (≠)' },
  { value: 'gt', label: 'بزرگتر از (>)' },
  { value: 'gte', label: 'بزرگتر مساوی (≥)' },
  { value: 'lt', label: 'کوچکتر از (<)' },
  { value: 'lte', label: 'کوچکتر مساوی (≤)' },
  { value: 'contains', label: 'شامل' },
  { value: 'in', label: 'عضو لیست' },
];

export const FieldCategory: React.FC<{ title: string; color: string; help?: string; children: React.ReactNode }> = ({
  title,
  color,
  help,
  children,
}) => (
  <div className="rounded-lg border-2 p-3 space-y-2" style={{ borderColor: `${color}40`, backgroundColor: `${color}08` }}>
    <h4 className="text-xs font-bold px-1 flex items-center gap-1" style={{ color }}>
      {title}
      {help ? <HelpHint text={help} /> : null}
    </h4>
    {children}
  </div>
);

export const HelpHint: React.FC<{ text: string }> = ({ text }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPos({ top: rect.bottom + 4, left: rect.left });
  }, [open]);

  return (
    <span className="relative inline-flex items-center" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <span ref={triggerRef} className="inline-flex items-center justify-center w-4 h-4 rounded-full text-gray-500 hover:text-primary cursor-help">
        <HelpCircle className="w-3.5 h-3.5" />
      </span>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            className="fixed z-[9999] w-72 max-w-[90vw] p-3 text-[11px] leading-5 rounded-lg border bg-white dark:bg-gray-800 shadow-xl text-gray-600 dark:text-gray-300"
            style={{ top: pos.top, left: pos.left, whiteSpace: 'pre-line' }}
          >
            {text}
          </span>,
          document.body
        )}
    </span>
  );
};

export interface FieldPropertiesEditorProps {
  field: ReportFieldSchema;
  fields: ReportFieldSchema[];
  tabs: ReportTabSchema[];
  activeDesignTabId?: string;
  keyLabel?: string;
  onUpdate: (id: string, patch: Partial<ReportFieldSchema>) => void;
  onUpdateFields: (updater: (prev: ReportFieldSchema[]) => ReportFieldSchema[]) => void;
  onRemove: (id: string) => void;
}

export const FieldPropertiesEditor: React.FC<FieldPropertiesEditorProps> = ({
  field: f,
  fields,
  tabs,
  activeDesignTabId,
  keyLabel = 'کلید فنی (key)',
  onUpdate,
  onUpdateFields,
  onRemove,
}) => {
  const [selectOptionsDraft, setSelectOptionsDraft] = useState<Record<string, string>>({});
  const [matrixRowsDraft, setMatrixRowsDraft] = useState<Record<string, string>>({});
  const [matrixColumnsDraft, setMatrixColumnsDraft] = useState<Record<string, string>>({});

  const idx = fields.findIndex(x => x.id === f.id);

  return (
    <div className="space-y-3">
      <FieldCategory title="اطلاعات اصلی" color="#2563eb">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">{keyLabel} <span className="text-red-500">*</span></div>
            <input
              className="w-full p-2 border rounded bg-white dark:bg-gray-700 font-mono text-sm"
              value={f.key}
              onChange={e => onUpdate(f.id, { key: e.target.value.replace(/\s/g, '_') })}
            />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">عنوان نمایشی</div>
            <input
              className="w-full p-2 border rounded bg-white dark:bg-gray-700 text-sm"
              value={f.label ?? ''}
              onChange={e => onUpdate(f.id, { label: e.target.value })}
            />
          </div>
          <div className="space-y-1 col-span-2">
            <div className="text-[11px] text-gray-500">باکس مربوطه</div>
            <select
              className="w-full p-2 border rounded bg-white dark:bg-gray-700 text-sm"
              value={(() => {
                const boxes = fields.filter(x => x.type === 'container');
                const match = boxes.find(b => (b.tabId || tabs[0]?.id) === (f.tabId || tabs[0]?.id) && (b.sectionId ?? '') === (f.sectionId ?? ''));
                return match ? `${match.tabId || tabs[0]?.id}::${match.sectionId ?? ''}` : '';
              })()}
              onChange={e => {
                const val = e.target.value;
                if (!val) {
                  onUpdate(f.id, { tabId: activeDesignTabId || tabs[0]?.id, sectionId: '__default__' });
                  return;
                }
                const [tabId, sectionId] = val.split('::');
                onUpdate(f.id, { tabId: tabId || tabs[0]?.id, sectionId: sectionId || '__default__' });
              }}
            >
              <option value="">— بدون باکس —</option>
              {fields
                .filter(x => x.type === 'container')
                .map(b => {
                  const t = tabs.find(t => t.id === (b.tabId || tabs[0]?.id));
                  return (
                    <option key={`${b.tabId}::${b.sectionId}`} value={`${b.tabId || tabs[0]?.id}::${b.sectionId ?? ''}`}>
                      {t?.label || b.tabId} — {b.sectionId || 'باکس بدون عنوان'}
                    </option>
                  );
                })}
            </select>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">عرض</div>
            <select
              className="w-full p-2 border rounded bg-white dark:bg-gray-700 text-sm"
              value={f.width || 2}
              onChange={e => onUpdate(f.id, { width: Number(e.target.value) as ReportFieldSchema['width'] })}
            >
              {FIELD_WIDTH_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">رنگ فیلد</div>
            <input
              type="color"
              className="w-full h-9 p-0 border rounded cursor-pointer"
              value={f.color || '#6b7280'}
              onChange={e => onUpdate(f.id, { color: e.target.value })}
            />
          </div>
        </div>
      </FieldCategory>

      <FieldCategory title="نوع فیلد" color="#16a34a">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FIELD_TYPE_OPTIONS.map(option => {
            const Icon = option.Icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onUpdate(f.id, { type: option.id })}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded border transition ${
                  f.type === option.id ? 'bg-primary text-white border-primary' : 'bg-white dark:bg-gray-700 border-gray-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {option.title}
              </button>
            );
          })}
        </div>
      </FieldCategory>

      <FieldCategory title="ظاهر و قوانین" color="#9333ea">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs flex items-center gap-1 p-2 border rounded bg-white dark:bg-gray-700">
            <input type="checkbox" checked={!!f.required} onChange={e => onUpdate(f.id, { required: e.target.checked })} />
            اجباری
          </label>
          <label className="text-xs flex items-center gap-1 p-2 border rounded bg-white dark:bg-gray-700">
            <input type="checkbox" checked={!!f.readOnly} onChange={e => onUpdate(f.id, { readOnly: e.target.checked })} />
            فقط خواندنی
          </label>
          <div className="col-span-2 space-y-1">
            <div className="text-[11px] text-gray-500">placeholder</div>
            <input className="w-full p-2 border rounded text-sm dark:bg-gray-700" value={f.placeholder || ''} onChange={e => onUpdate(f.id, { placeholder: e.target.value })} />
          </div>
          <div className="col-span-2 space-y-1">
            <div className="text-[11px] text-gray-500">توضیح فیلد</div>
            <input className="w-full p-2 border rounded text-sm dark:bg-gray-700" value={f.helpText || ''} onChange={e => onUpdate(f.id, { helpText: e.target.value })} />
          </div>
        </div>
      </FieldCategory>

      <FieldCategory title="اعتبارسنجی" color="#d97706">
        <div className="grid grid-cols-2 gap-2">
          {f.type === 'number' && (
            <>
              <div className="space-y-1">
                <div className="text-[11px] text-gray-500">حداقل</div>
                <input
                  type="number"
                  className="w-full p-2 border rounded text-sm dark:bg-gray-700"
                  value={f.validation?.min ?? ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      validation: { ...(f.validation || {}), min: e.target.value === '' ? undefined : Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] text-gray-500">حداکثر</div>
                <input
                  type="number"
                  className="w-full p-2 border rounded text-sm dark:bg-gray-700"
                  value={f.validation?.max ?? ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      validation: { ...(f.validation || {}), max: e.target.value === '' ? undefined : Number(e.target.value) },
                    })
                  }
                />
              </div>
            </>
          )}
          <div className="col-span-2 space-y-1">
            <div className="text-[11px] text-gray-500">regex</div>
            <input
              className="w-full p-2 border rounded font-mono text-xs dark:bg-gray-700"
              value={f.validation?.regex || ''}
              onChange={e =>
                onUpdate(f.id, { validation: { ...(f.validation || {}), regex: e.target.value || undefined } })
              }
            />
          </div>
          {(f.type === 'date' || f.type === 'time') && (
            <div className="col-span-2 space-y-1">
              <div className="text-[11px] text-gray-500">باید ≤ فیلد</div>
              <input
                className="w-full p-2 border rounded font-mono text-xs dark:bg-gray-700"
                value={f.validation?.mustBeLessOrEqualField || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    validation: { ...(f.validation || {}), mustBeLessOrEqualField: e.target.value.trim() || undefined },
                  })
                }
              />
            </div>
          )}

          <div className="col-span-2 space-y-2 p-2 rounded border border-amber-200 bg-amber-50/40 dark:bg-amber-900/10">
            <label className="text-xs flex items-center gap-1 font-medium">
              <input
                type="checkbox"
                checked={!!f.requiredIf}
                onChange={e =>
                  onUpdate(f.id, {
                    requiredIf: e.target.checked ? { field: '', op: 'eq', value: '' } : undefined,
                  })
                }
              />
              الزامی شرطی
            </label>
            {f.requiredIf && (
              <div className="grid grid-cols-3 gap-1">
                <select
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  value={f.requiredIf.field || ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      requiredIf: { ...f.requiredIf!, field: e.target.value },
                    })
                  }
                >
                  <option value="">— فیلد —</option>
                  {fields
                    .filter(x => x.id !== f.id)
                    .map(x => (
                      <option key={x.id} value={x.key}>
                        {x.label || x.key}
                      </option>
                    ))}
                </select>
                <select
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  value={f.requiredIf.op}
                  onChange={e =>
                    onUpdate(f.id, {
                      requiredIf: { ...f.requiredIf!, op: e.target.value as ConditionalOp },
                    })
                  }
                >
                  {CONDITIONAL_OPS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  placeholder="مقدار"
                  value={f.requiredIf.value ?? ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      requiredIf: { ...f.requiredIf!, value: e.target.value },
                    })
                  }
                />
              </div>
            )}
          </div>

          <div className="col-span-2 space-y-2 p-2 rounded border border-slate-300 bg-slate-50/40 dark:bg-slate-900/10">
            <label className="text-xs flex items-center gap-1 font-medium">
              <input
                type="checkbox"
                checked={!!f.showIf}
                onChange={e =>
                  onUpdate(f.id, {
                    showIf: e.target.checked ? { field: '', op: 'eq', value: '' } : undefined,
                  })
                }
              />
              نمایش شرطی
            </label>
            {f.showIf && (
              <div className="grid grid-cols-3 gap-1">
                <select
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  value={f.showIf.field || ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      showIf: { ...f.showIf!, field: e.target.value },
                    })
                  }
                >
                  <option value="">— فیلد —</option>
                  {fields
                    .filter(x => x.id !== f.id)
                    .map(x => (
                      <option key={x.id} value={x.key}>
                        {x.label || x.key}
                      </option>
                    ))}
                </select>
                <select
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  value={f.showIf.op}
                  onChange={e =>
                    onUpdate(f.id, {
                      showIf: { ...f.showIf!, op: e.target.value as ConditionalOp },
                    })
                  }
                >
                  {CONDITIONAL_OPS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  className="p-1.5 text-xs border rounded bg-white dark:bg-gray-700"
                  placeholder="مقدار"
                  value={f.showIf.value ?? ''}
                  onChange={e =>
                    onUpdate(f.id, {
                      showIf: { ...f.showIf!, value: e.target.value },
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>
      </FieldCategory>

      <FieldCategory title="شرطی و پیشرفته" color="#64748b">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">نمایش شرطی — فیلد مرجع</div>
            <input
              className="w-full p-2 border rounded text-sm dark:bg-gray-700"
              value={f.validation?.dependsOn?.field || ''}
              onChange={e =>
                onUpdate(f.id, {
                  validation: {
                    ...(f.validation || {}),
                    dependsOn: e.target.value ? { field: e.target.value, equals: f.validation?.dependsOn?.equals ?? '' } : undefined,
                  },
                })
              }
            />
          </div>
          <div className="space-y-1">
            <div className="text-[11px] text-gray-500">مقدار مورد انتظار</div>
            <input
              className="w-full p-2 border rounded text-sm dark:bg-gray-700"
              value={f.validation?.dependsOn?.equals ?? ''}
              onChange={e =>
                onUpdate(f.id, {
                  validation: {
                    ...(f.validation || {}),
                    dependsOn: f.validation?.dependsOn?.field
                      ? { field: f.validation.dependsOn.field, equals: e.target.value }
                      : undefined,
                  },
                })
              }
            />
          </div>

          {(f.type === 'select' || f.type === 'multi_select' || f.type === 'radio') && (
            <div className="col-span-2 space-y-2">
              <select
                className="p-2 text-xs border rounded dark:bg-gray-700"
                value=""
                onChange={async e => {
                  const table = e.target.value;
                  e.target.value = '';
                  if (!table) return;
                  try {
                    const rows: Record<string, unknown>[] = await fetchMasterData(table);
                    const cfg = SELECT_OPTIONS_TABLE_CONFIG[table as keyof typeof SELECT_OPTIONS_TABLE_CONFIG];
                    const labelCol = cfg?.labelCol ?? 'name';
                    const valueCol = cfg?.valueCol ?? 'code';
                    const opts = rows
                      .filter(r => r[labelCol] != null)
                      .map(r => ({ label: String(r[labelCol] ?? ''), value: String(r[valueCol] ?? r[labelCol] ?? '') }));
                    onUpdate(f.id, { options: opts, optionsTable: table });
                  } catch {
                    showError('خطا در بارگذاری از جدول');
                  }
                }}
              >
                <option value="">— بارگذاری از جدول —</option>
                {SELECT_OPTIONS_TABLES.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <textarea
                className="w-full p-2 border rounded min-h-[80px] font-mono text-sm dark:bg-gray-700"
                placeholder="label:value"
                value={selectOptionsDraft[f.id] ?? (f.options || []).map(o => `${o.label}:${o.value}`).join('\n')}
                onChange={e => setSelectOptionsDraft(prev => ({ ...prev, [f.id]: e.target.value }))}
                onBlur={e => {
                  onUpdate(f.id, { options: parseSelectOptions(e.currentTarget.value) });
                  setSelectOptionsDraft(prev => {
                    const next = { ...prev };
                    delete next[f.id];
                    return next;
                  });
                }}
              />
            </div>
          )}

          {f.type === 'lookup' && (
            <div className="col-span-2 space-y-2 p-2 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 dark:bg-blue-900/10">
              <div className="text-xs font-bold text-gray-600">منبع lookup</div>
              <select
                className="w-full p-2 text-xs border rounded dark:bg-gray-700"
                value={f.lookupConfig?.table || ''}
                onChange={e => {
                  const table = e.target.value;
                  const cfg = SELECT_OPTIONS_TABLE_CONFIG[table as keyof typeof SELECT_OPTIONS_TABLE_CONFIG];
                  onUpdate(f.id, {
                    lookupConfig: {
                      ...(f.lookupConfig || {}),
                      table,
                      valueField: f.lookupConfig?.valueField || cfg?.valueCol || 'id',
                      labelField: f.lookupConfig?.labelField || cfg?.labelCol || 'name',
                    },
                  });
                }}
              >
                <option value="">— جدول —</option>
                {SELECT_OPTIONS_TABLES.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
              <input
                className="w-full p-2 text-xs border rounded dark:bg-gray-700"
                placeholder="valueField"
                value={f.lookupConfig?.valueField || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    lookupConfig: { ...(f.lookupConfig || { table: '', labelField: 'name' }), valueField: e.target.value },
                  })
                }
              />
              <input
                className="w-full p-2 text-xs border rounded dark:bg-gray-700"
                placeholder="labelField"
                value={f.lookupConfig?.labelField || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    lookupConfig: { ...(f.lookupConfig || { table: '', valueField: 'id' }), labelField: e.target.value },
                  })
                }
              />
            </div>
          )}

          {(f.type === 'time_pair' || f.type === 'matrix') && (
            <div className="col-span-2 space-y-1">
              <div className="text-[11px] text-gray-500">totalMustEqualField</div>
              <input
                className="w-full p-2 border rounded text-sm dark:bg-gray-700"
                value={f.validation?.totalMustEqualField || ''}
                onChange={e =>
                  onUpdate(f.id, { validation: { ...(f.validation || {}), totalMustEqualField: e.target.value || undefined } })
                }
              />
            </div>
          )}

          {f.type === 'time_pair' && (
            <>
              <input
                className="col-span-2 p-2 border rounded text-sm dark:bg-gray-700"
                placeholder="برچسب کارکرد"
                value={f.timePairConfig?.workLabel || ''}
                onChange={e => onUpdate(f.id, { timePairConfig: { ...(f.timePairConfig || {}), workLabel: e.target.value } })}
              />
              <label className="col-span-2 text-xs flex items-center gap-1 p-2 border rounded">
                <input
                  type="checkbox"
                  checked={!!f.timePairConfig?.requireReasonWhenStop}
                  onChange={e =>
                    onUpdate(f.id, { timePairConfig: { ...(f.timePairConfig || {}), requireReasonWhenStop: e.target.checked } })
                  }
                />
                الزام علت توقف
              </label>
            </>
          )}

          {f.type === 'repeatable_list' && (
            <input
              className="col-span-2 p-2 border rounded text-sm dark:bg-gray-700"
              placeholder="placeholder"
              value={f.repeatableListConfig?.placeholder || ''}
              onChange={e =>
                onUpdate(f.id, { repeatableListConfig: { ...(f.repeatableListConfig || {}), placeholder: e.target.value } })
              }
            />
          )}

          {f.type === 'matrix' && (
            <div className="col-span-2 space-y-2">
              <textarea
                className="w-full p-2 border rounded min-h-[60px] text-sm dark:bg-gray-700"
                placeholder="ردیف‌ها (هر خط)"
                value={matrixRowsDraft[f.id] ?? (f.matrixConfig?.rows || []).join('\n')}
                onChange={e => setMatrixRowsDraft(prev => ({ ...prev, [f.id]: e.target.value }))}
                onBlur={e => {
                  const rows = e.currentTarget.value.split('\n').map(v => v.trim()).filter(Boolean);
                  onUpdate(f.id, { matrixConfig: { ...(f.matrixConfig || { rows: [], columns: [] }), rows } });
                  setMatrixRowsDraft(prev => {
                    const next = { ...prev };
                    delete next[f.id];
                    return next;
                  });
                }}
              />
              <textarea
                className="w-full p-2 border rounded min-h-[60px] text-sm dark:bg-gray-700"
                placeholder="ستون‌ها (هر خط)"
                value={matrixColumnsDraft[f.id] ?? (f.matrixConfig?.columns || []).join('\n')}
                onChange={e => setMatrixColumnsDraft(prev => ({ ...prev, [f.id]: e.target.value }))}
                onBlur={e => {
                  const columns = e.currentTarget.value.split('\n').map(v => v.trim()).filter(Boolean);
                  onUpdate(f.id, { matrixConfig: { ...(f.matrixConfig || { rows: [], columns: [] }), columns } });
                  setMatrixColumnsDraft(prev => {
                    const next = { ...prev };
                    delete next[f.id];
                    return next;
                  });
                }}
              />
            </div>
          )}
        </div>
      </FieldCategory>

      {f.type === 'computed' && (
        <FieldCategory
          title="فیلد محاسباتی"
          color="#0891b2"
          help="عبارت می‌تواند شامل +، -، *، /، IF()، SUM() باشد"
        >
          <div className="space-y-2">
            <div className="space-y-1">
              <div className="text-[11px] text-gray-500">عبارت محاسباتی</div>
              <textarea
                className="w-full p-2 border rounded font-mono text-xs min-h-[60px] bg-white dark:bg-gray-700"
                placeholder="مثلاً field_a + field_b یا IF(field_c > 10, 'بالا', 'پایین')"
                value={f.computed?.expression || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    computed: {
                      expression: e.target.value,
                      dependsOn: f.computed?.dependsOn || [],
                      format: f.computed?.format,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] text-gray-500">فیلدهای وابسته (کاما جدا)</div>
              <input
                className="w-full p-2 border rounded text-sm font-mono bg-white dark:bg-gray-700"
                placeholder="field_a, field_b"
                value={(f.computed?.dependsOn || []).join(', ')}
                onChange={e =>
                  onUpdate(f.id, {
                    computed: {
                      expression: f.computed?.expression || '',
                      dependsOn: e.target.value
                        .split(',')
                        .map(v => v.trim())
                        .filter(Boolean),
                      format: f.computed?.format,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] text-gray-500">قالب نمایش (اختیاری)</div>
              <input
                className="w-full p-2 border rounded text-sm bg-white dark:bg-gray-700"
                placeholder="مثلاً {{value}} تن"
                value={f.computed?.format || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    computed: {
                      expression: f.computed?.expression || '',
                      dependsOn: f.computed?.dependsOn || [],
                      format: e.target.value || undefined,
                    },
                  })
                }
              />
            </div>
            <div className="text-[10px] text-gray-400 leading-4">
              عبارت می‌تواند شامل +، -، *، /، IF()، SUM() باشد
            </div>
          </div>
        </FieldCategory>
      )}

      {f.type === 'file' && (
        <FieldCategory title="پیکربندی فایل" color="#db2777">
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 space-y-1">
              <div className="text-[11px] text-gray-500">انواع مجاز (accept)</div>
              <input
                className="w-full p-2 border rounded text-sm font-mono bg-white dark:bg-gray-700"
                placeholder=".pdf,.jpg,.png"
                value={f.fileConfig?.accept || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    fileConfig: { ...(f.fileConfig || {}), accept: e.target.value || undefined },
                  })
                }
              />
            </div>
            <label className="text-xs flex items-center gap-1 p-2 border rounded bg-white dark:bg-gray-700">
              <input
                type="checkbox"
                checked={!!f.fileConfig?.multiple}
                onChange={e =>
                  onUpdate(f.id, {
                    fileConfig: { ...(f.fileConfig || {}), multiple: e.target.checked },
                  })
                }
              />
              اجازه چند فایل
            </label>
            <div className="space-y-1">
              <div className="text-[11px] text-gray-500">حداکثر حجم (مگابایت)</div>
              <input
                type="number"
                className="w-full p-2 border rounded text-sm bg-white dark:bg-gray-700"
                placeholder="مثلاً 5"
                value={
                  f.fileConfig?.maxSize
                    ? Math.round(f.fileConfig.maxSize / (1024 * 1024))
                    : ''
                }
                onChange={e =>
                  onUpdate(f.id, {
                    fileConfig: {
                      ...(f.fileConfig || {}),
                      maxSize:
                        e.target.value === ''
                          ? undefined
                          : Number(e.target.value) * 1024 * 1024,
                    },
                  })
                }
              />
            </div>
            <div className="col-span-2 space-y-1">
              <div className="text-[11px] text-gray-500">نام bucket استوریج</div>
              <input
                className="w-full p-2 border rounded text-sm bg-white dark:bg-gray-700"
                placeholder="مثلاً report-attachments"
                value={f.fileConfig?.bucket || ''}
                onChange={e =>
                  onUpdate(f.id, {
                    fileConfig: { ...(f.fileConfig || {}), bucket: e.target.value || undefined },
                  })
                }
              />
            </div>
          </div>
        </FieldCategory>
      )}

      {f.type !== 'container' && (
        <button
          type="button"
          className="w-full text-red-600 hover:bg-red-50 p-2 rounded border text-sm flex items-center justify-center gap-1"
          onClick={() => onRemove(f.id)}
        >
          <Trash2 className="w-4 h-4" /> حذف فیلد
        </button>
      )}
    </div>
  );
};
