import React from 'react';
import { Plus, Trash2, GripVertical } from 'lucide-react';
import type { ReportTabSchema } from '../../services/reportDefinitions';
import { blankTab, COLOR_SWATCHES } from '../../pages/reports/reportFormDesign.constants';

export interface TabEditorProps {
  tabs: ReportTabSchema[];
  onChange: (tabs: ReportTabSchema[]) => void;
  activeTabId?: string;
  onActiveTabChange?: (id: string) => void;
  onPickIcon?: (tabId: string, tabIndex: number) => void;
}

export const TabEditor: React.FC<TabEditorProps> = ({ tabs, onChange, activeTabId, onActiveTabChange, onPickIcon }) => {
  const addTab = () => {
    const nt = blankTab();
    onChange([...tabs, nt]);
    onActiveTabChange?.(nt.id);
  };

  const removeTab = (id: string) => {
    if (tabs.length <= 1) return;
    const next = tabs.filter(t => t.id !== id);
    onChange(next);
    if (activeTabId === id) onActiveTabChange?.(next[0]?.id || '');
  };

  const moveTab = (id: string, dir: -1 | 1) => {
    const idx = tabs.findIndex(t => t.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= tabs.length) return;
    const next = [...tabs];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold">تب‌ها</span>
        <button type="button" onClick={addTab} className="text-xs text-primary flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> تب
        </button>
      </div>
      {tabs.map(t => (
        <div
          key={t.id}
          className={`rounded-lg border p-2 space-y-2 ${activeTabId === t.id ? 'border-primary bg-primary/5' : 'border-gray-200 dark:border-gray-700'}`}
          onClick={() => onActiveTabChange?.(t.id)}
        >
          <div className="flex items-center gap-1">
            <button type="button" className="p-1 text-gray-400" onClick={e => { e.stopPropagation(); moveTab(t.id, -1); }}><GripVertical className="w-3.5 h-3.5" /></button>
            <input
              className="flex-1 p-1.5 border rounded text-sm dark:bg-gray-700"
              value={t.label}
              onClick={e => e.stopPropagation()}
              onChange={e => onChange(tabs.map(x => (x.id === t.id ? { ...x, label: e.target.value } : x)))}
            />
            <button type="button" className="p-1 text-red-500" onClick={e => { e.stopPropagation(); removeTab(t.id); }}><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="p-1.5 border rounded text-xs font-mono dark:bg-gray-700"
              value={t.id}
              placeholder="tab-id"
              onClick={e => e.stopPropagation()}
              onChange={e => onChange(tabs.map(x => (x.id === t.id ? { ...x, id: e.target.value } : x)))}
            />
            <input
              type="color"
              className="w-full h-8 p-0 border rounded cursor-pointer"
              value={t.color || '#2563eb'}
              onClick={e => e.stopPropagation()}
              onChange={e => onChange(tabs.map(x => (x.id === t.id ? { ...x, color: e.target.value } : x)))}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {COLOR_SWATCHES.slice(0, 6).map(c => (
              <button
                key={c}
                type="button"
                className="w-5 h-5 rounded border"
                style={{ backgroundColor: c }}
                onClick={e => { e.stopPropagation(); onChange(tabs.map(x => (x.id === t.id ? { ...x, color: c } : x))); }}
              />
            ))}
          </div>
          {onPickIcon && (
            <button
              type="button"
              className="w-full text-xs px-2 py-1.5 rounded border hover:bg-gray-50 dark:hover:bg-gray-700"
              onClick={e => { e.stopPropagation(); onPickIcon(t.id, tabs.findIndex(x => x.id === t.id)); }}
            >
              انتخاب آیکون تب
            </button>
          )}
        </div>
      ))}
    </div>
  );
};
