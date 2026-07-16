import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ReportFieldSchema, ReportFormGroup, ReportTabSchema } from '../../services/reportDefinitions';
import { FormDesignWorkspace } from './FormDesignWorkspace';
import { SectionHeader } from './SectionHeader';

export interface ReportFormFieldsPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  fields: ReportFieldSchema[];
  tabs: ReportTabSchema[];
  groups: ReportFormGroup[];
  onFieldsChange: (fields: ReportFieldSchema[]) => void;
  onTabsChange: (tabs: ReportTabSchema[]) => void;
  onGroupsChange: (groups: ReportFormGroup[]) => void;
  previewValue: Record<string, unknown>;
  onPreviewChange: (v: Record<string, unknown>) => void;
  personnel?: unknown[];
  selectedFieldId?: string | null;
  onSelectedFieldChange?: (id: string | null) => void;
  activeTabId?: string;
  onActiveTabChange?: (id: string) => void;
  onPickTabIcon?: (tabId: string, tabIndex: number) => void;
}

/** پنل فشردهٔ ویرایش فیلد/تب — برای سایدبار طراحی فرم گزارش (پیش‌نمایش جداگانه است). */
export const ReportFormFieldsPanel: React.FC<ReportFormFieldsPanelProps> = ({
  open,
  onToggleOpen,
  fields,
  tabs,
  groups,
  onFieldsChange,
  onTabsChange,
  onGroupsChange,
  previewValue,
  onPreviewChange,
  personnel = [],
  selectedFieldId,
  onSelectedFieldChange,
  activeTabId,
  onActiveTabChange,
  onPickTabIcon,
}) => (
  <div className="bg-white dark:bg-gray-800 rounded-xl border p-4 space-y-3">
    <div className="flex items-center justify-between">
      <SectionHeader
        index={4}
        title="ویرایشگر فیلد و تب"
        help="فیلدها، باکس‌ها، تب‌ها و قوانین اعتبارسنجی — همان موتور مشترک با «طراحی فرم عملیاتی». پیش‌نمایش در ستون راست."
      />
      <button
        type="button"
        onClick={onToggleOpen}
        className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500"
        aria-label={open ? 'جمع کردن ویرایشگر' : 'نمایش ویرایشگر'}
      >
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
    </div>
    {open && (
      <FormDesignWorkspace
        layout="stacked"
        fields={fields}
        tabs={tabs}
        groups={groups}
        onFieldsChange={onFieldsChange}
        onTabsChange={onTabsChange}
        onGroupsChange={onGroupsChange}
        previewValue={previewValue}
        onPreviewChange={onPreviewChange}
        personnel={personnel}
        keyLabel="کلید فنی (key)"
        selectedFieldId={selectedFieldId}
        onSelectedFieldChange={onSelectedFieldChange}
        activeTabId={activeTabId}
        onActiveTabChange={onActiveTabChange}
        onPickTabIcon={onPickTabIcon}
        hidePreview
      />
    )}
  </div>
);
