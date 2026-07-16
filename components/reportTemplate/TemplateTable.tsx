import React from 'react';
import type { ReportElement } from '../../services/reportTemplates';
import { getNestedValue, toDisplayValue } from '../../utils/reportTemplateRuntime';

interface Props {
  el: ReportElement;
  rows: Record<string, unknown>[];
  record: Record<string, unknown>;
}

export const TemplateTable: React.FC<Props> = ({ el, rows, record }) => {
  const props = el.props || {};
  const columns =
    props.columns?.length > 0
      ? props.columns
      : Object.keys(rows[0] || record || {})
          .slice(0, 6)
          .map((k: string, idx: number) => ({ id: `${k}-${idx}`, header: k, key: k, align: 'right' }));

  const headerStyle = props.headerStyle || {};
  const rowStyle = props.rowStyle || {};
  const altColor = props.alternateRowColor || '#f9fafb';
  const showRowNum = !!props.showRowNumber;
  const showBorders = props.showTableBorders !== false;

  const computeTotal = (key: string) =>
    rows.reduce((sum, row) => {
      const n = Number(getNestedValue(row, key));
      return Number.isNaN(n) ? sum : sum + n;
    }, 0);

  const totalFields: string[] = props.totalFields || [];

  return (
    <table className={`w-full text-xs ${showBorders ? 'border-collapse' : ''}`} style={{ fontFamily: 'Vazirmatn' }}>
      <thead>
        <tr style={{ backgroundColor: headerStyle.backgroundColor || '#f3f4f6' }}>
          {showRowNum && <th className="border p-2 w-8">#</th>}
          {columns.map((c: { id: string; header: string; align?: string }) => (
            <th
              key={c.id}
              className={showBorders ? 'border p-2' : 'p-2'}
              style={{ textAlign: (c.align as React.CSSProperties['textAlign']) || 'right', fontWeight: headerStyle.bold ? 'bold' : 600 }}
            >
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, idx) => (
          <tr
            key={idx}
            style={{
              backgroundColor: idx % 2 === 1 ? altColor : undefined,
              ...rowStyle,
            }}
          >
            {showRowNum && <td className="border p-2 text-center text-gray-500">{idx + 1}</td>}
            {columns.map((c: { id: string; key: string; align?: string }) => (
              <td
                key={`${c.id}-${idx}`}
                className={showBorders ? 'border p-2' : 'p-2'}
                style={{ textAlign: (c.align as React.CSSProperties['textAlign']) || 'right' }}
              >
                {toDisplayValue(getNestedValue(row, c.key))}
              </td>
            ))}
          </tr>
        ))}
        {props.showTotalsRow && totalFields.length > 0 && (
          <tr className="font-bold bg-gray-100">
            {showRowNum && <td className="border p-2" />}
            {columns.map((c: { id: string; key: string; header: string }) => (
              <td key={`total-${c.id}`} className="border p-2">
                {totalFields.includes(c.key) ? toDisplayValue(computeTotal(c.key)) : c.key === columns[0]?.key ? 'جمع' : ''}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
};
