import React, { useMemo } from 'react';
import { showError } from '../../utils/feedback';

export const EXTENSIBLE_ADMIN_TABS = new Set(['equipment', 'parts', 'personnel']);

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function extTextFieldKeys(count = 5) {
  return Array.from({ length: count }, (_, i) => `ext_text_${pad2(i + 1)}`);
}

export function extNumFieldKeys(count = 3) {
  return Array.from({ length: count }, (_, i) => `ext_num_${pad2(i + 1)}`);
}

interface AdminExtFieldsSectionProps {
  editingItem: Record<string, unknown>;
  setEditingItem: (item: Record<string, unknown>) => void;
}

export const AdminExtFieldsSection: React.FC<AdminExtFieldsSectionProps> = ({
  editingItem,
  setEditingItem,
}) => {
  const textFields = useMemo(() => extTextFieldKeys(), []);
  const numFields = useMemo(() => extNumFieldKeys(), []);

  const customFieldsRaw = useMemo(() => {
    const cf = editingItem.custom_fields;
    if (!cf || typeof cf !== 'object') return '{}';
    try {
      return JSON.stringify(cf, null, 2);
    } catch {
      return '{}';
    }
  }, [editingItem.custom_fields]);

  return (
    <details className="rounded-xl border border-dashed border-gray-300 dark:border-gray-600 bg-gray-50/80 dark:bg-gray-900/40 p-3">
      <summary className="cursor-pointer text-sm font-bold text-gray-700 dark:text-gray-300 select-none">
        فیلدهای توسعه‌پذیر (ext / custom_fields)
      </summary>
      <div className="mt-3 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {textFields.map((key, idx) => (
            <div key={key}>
              <label className="block text-xs font-medium mb-1 text-gray-600 dark:text-gray-400">
                متن اضافی {idx + 1} ({key})
              </label>
              <input
                type="text"
                value={String(editingItem[key] ?? '')}
                onChange={(e) => setEditingItem({ ...editingItem, [key]: e.target.value })}
                className="w-full p-2 text-sm border rounded-lg bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600"
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {numFields.map((key, idx) => (
            <div key={key}>
              <label className="block text-xs font-medium mb-1 text-gray-600 dark:text-gray-400">
                عدد اضافی {idx + 1} ({key})
              </label>
              <input
                type="number"
                step="any"
                value={editingItem[key] != null && editingItem[key] !== '' ? String(editingItem[key]) : ''}
                onChange={(e) =>
                  setEditingItem({
                    ...editingItem,
                    [key]: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full p-2 text-sm border rounded-lg bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600"
              />
            </div>
          ))}
        </div>
        <div>
          <label className="block text-xs font-medium mb-1 text-gray-600 dark:text-gray-400">
            custom_fields (JSON)
          </label>
          <textarea
            rows={4}
            defaultValue={customFieldsRaw}
            onBlur={(e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                setEditingItem({ ...editingItem, custom_fields: {} });
                return;
              }
              try {
                setEditingItem({ ...editingItem, custom_fields: JSON.parse(raw) });
              } catch {
                showError('فرمت JSON در custom_fields نامعتبر است.');
              }
            }}
            className="w-full p-2 text-xs font-mono border rounded-lg bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600"
            dir="ltr"
          />
        </div>
      </div>
    </details>
  );
};
