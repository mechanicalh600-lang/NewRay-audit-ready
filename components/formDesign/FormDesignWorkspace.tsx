import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Layers, ChevronDown } from 'lucide-react';
import DynamicFormRenderer from '../DynamicFormRenderer';
import type { ReportFieldSchema, ReportFormGroup, ReportTabSchema } from '../../services/reportDefinitions';
import { blankField, getNextFieldLabel } from '../../pages/reports/reportFormDesign.constants';
import { FieldPropertiesEditor } from './FieldPropertiesEditor';
import { TabEditor } from './TabEditor';

export interface FormDesignWorkspaceProps {
  fields: ReportFieldSchema[];
  tabs: ReportTabSchema[];
  groups: ReportFormGroup[];
  onFieldsChange: (fields: ReportFieldSchema[]) => void;
  onTabsChange: (tabs: ReportTabSchema[]) => void;
  onGroupsChange: (groups: ReportFormGroup[]) => void;
  previewValue: Record<string, unknown>;
  onPreviewChange: (v: Record<string, unknown>) => void;
  personnel?: unknown[];
  keyLabel?: string;
  /** full = سه ستون با پیش‌نمایش | stacked = لیست+ویژگی عمودی (سایدبار گزارش) */
  layout?: 'full' | 'stacked';
  hidePreview?: boolean;
  selectedFieldId?: string | null;
  onSelectedFieldChange?: (id: string | null) => void;
  activeTabId?: string;
  onActiveTabChange?: (id: string) => void;
  onPickTabIcon?: (tabId: string, tabIndex: number) => void;
}

export const FormDesignWorkspace: React.FC<FormDesignWorkspaceProps> = ({
  fields,
  tabs,
  groups,
  onFieldsChange,
  onTabsChange,
  onGroupsChange,
  previewValue,
  onPreviewChange,
  personnel = [],
  keyLabel = 'کلید فنی (key)',
  layout = 'full',
  hidePreview = false,
  selectedFieldId: selectedFieldIdProp,
  onSelectedFieldChange,
  activeTabId: activeTabIdProp,
  onActiveTabChange,
  onPickTabIcon,
}) => {
  const [selectedFieldIdLocal, setSelectedFieldIdLocal] = useState<string | null>(null);
  const [activeTabIdLocal, setActiveTabIdLocal] = useState(tabs[0]?.id || '');

  const selectedFieldId = selectedFieldIdProp !== undefined ? selectedFieldIdProp : selectedFieldIdLocal;
  const setSelectedFieldId = (id: string | null) => {
    onSelectedFieldChange?.(id);
    if (selectedFieldIdProp === undefined) setSelectedFieldIdLocal(id);
  };

  const activeDesignTabId = activeTabIdProp ?? activeTabIdLocal;
  const setActiveDesignTabId = (id: string) => {
    onActiveTabChange?.(id);
    if (activeTabIdProp === undefined) setActiveTabIdLocal(id);
  };

  useEffect(() => {
    if (tabs.length && !tabs.some(t => t.id === activeDesignTabId)) {
      setActiveDesignTabId(tabs[0].id);
    }
  }, [tabs, activeDesignTabId]);

  const selectedField = useMemo(() => fields.find(f => f.id === selectedFieldId) || null, [fields, selectedFieldId]);

  const updateField = (id: string, patch: Partial<ReportFieldSchema>) => {
    onFieldsChange(fields.map(f => (f.id === id ? { ...f, ...patch } : f)));
  };

  const addField = () => {
    const tabId = activeDesignTabId || tabs[0]?.id || 'tab-main';
    const nf = { ...blankField(), label: getNextFieldLabel(fields), tabId };
    onFieldsChange([...fields, nf]);
    setSelectedFieldId(nf.id);
  };

  const addBox = () => {
    const tabId = activeDesignTabId || tabs[0]?.id || 'tab-main';
    const sectionId = `باکس ${fields.filter(f => f.type === 'container').length + 1}`;
    const container: ReportFieldSchema = {
      ...blankField(),
      type: 'container',
      key: `box_${Date.now().toString(36).slice(-4)}`,
      label: sectionId,
      sectionId,
      tabId,
      width: 4,
    };
    onFieldsChange([...fields, container]);
    setSelectedFieldId(container.id);
  };

  const visibleFields = fields.filter(f => f.type !== 'container');

  const fieldList = (
    <>
      <div className="flex flex-wrap gap-1 mb-2">
        <button type="button" onClick={addField} className="text-xs px-2 py-1 rounded bg-blue-600 text-white flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> فیلد
        </button>
        <button type="button" onClick={addBox} className="text-xs px-2 py-1 rounded border flex items-center gap-1">
          <Layers className="w-3.5 h-3.5" /> باکس
        </button>
      </div>
      {visibleFields.map(f => (
        <button
          key={f.id}
          type="button"
          onClick={() => setSelectedFieldId(f.id)}
          className={`w-full text-right p-2 rounded-lg border text-sm mb-1 ${
            selectedFieldId === f.id ? 'border-primary bg-primary/5' : 'border-gray-200 dark:border-gray-700'
          }`}
        >
          <div className="font-medium">{f.label || '(بدون برچسب)'}</div>
          <div className="text-xs text-gray-500 font-mono">{f.key || '—'} · {f.type}</div>
        </button>
      ))}
    </>
  );

  const propertiesPanel = selectedField ? (
    <FieldPropertiesEditor
      field={selectedField}
      fields={fields}
      tabs={tabs}
      activeDesignTabId={activeDesignTabId}
      keyLabel={keyLabel}
      onUpdate={updateField}
      onUpdateFields={updater => onFieldsChange(updater(fields))}
      onRemove={id => {
        onFieldsChange(fields.filter(f => f.id !== id));
        if (selectedFieldId === id) setSelectedFieldId(null);
      }}
    />
  ) : (
    <p className="text-sm text-gray-500">یک فیلد را از لیست انتخاب کنید.</p>
  );

  const tabEditor = (
    <TabEditor
      tabs={tabs}
      onChange={onTabsChange}
      activeTabId={activeDesignTabId}
      onActiveTabChange={setActiveDesignTabId}
      onPickIcon={onPickTabIcon}
    />
  );

  if (layout === 'stacked') {
    return (
      <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
        {fieldList}
        <hr />
        {tabEditor}
        <hr />
        <span className="font-bold text-sm block">ویژگی فیلد</span>
        {propertiesPanel}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-3 bg-white dark:bg-gray-800 border rounded-xl p-3 space-y-2 max-h-[75vh] overflow-y-auto">
        {fieldList}
        <hr className="my-2" />
        {tabEditor}
      </div>

      <div className="xl:col-span-4 bg-white dark:bg-gray-800 border rounded-xl p-3 max-h-[75vh] overflow-y-auto">
        <span className="font-bold text-sm block mb-2">ویژگی فیلد</span>
        {propertiesPanel}
      </div>

      {!hidePreview && (
        <div className="xl:col-span-5 bg-white dark:bg-gray-800 border rounded-xl p-4 min-h-[400px]">
          <div className="text-sm font-bold mb-3 flex items-center gap-2">
            <ChevronDown className="w-4 h-4" /> پیش‌نمایش
          </div>
          <DynamicFormRenderer
            fields={fields}
            tabs={tabs}
            groups={groups}
            value={previewValue}
            onChange={onPreviewChange}
            personnel={personnel as never[]}
            activeTabId={activeDesignTabId}
            onTabChange={setActiveDesignTabId}
            onFieldClick={setSelectedFieldId}
          />
        </div>
      )}
    </div>
  );
};
