import { InspectionForm } from '@inspection/types';
import ExcelJS from 'exceljs';

type InspectionExcelRow = {
  'کد رهگیری': string;
  تاریخ: string;
  زمان: string;
  'نام تجهیز': string;
  'کد تجهیز': string;
  بازرس: string;
  فعالیت: string;
  'آیتم چک‌لیست': string;
  'وضعیت آیتم': string;
  'توضیحات/علت خرابی': string;
  'وضعیت کل گزارش': string;
};

export const buildInspectionExcelRows = (history: InspectionForm[]): InspectionExcelRow[] => {
  return history.flatMap((report) =>
    report.items.map((item) => ({
      'کد رهگیری': report.trackingCode || '-',
      تاریخ: new Date(report.timestamp).toLocaleDateString('fa-IR'),
      زمان: new Date(report.timestamp).toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      'نام تجهیز': report.equipmentName,
      'کد تجهیز': report.equipmentId,
      بازرس: report.inspectorName,
      فعالیت: report.activityName || 'بازرسی عمومی',
      'آیتم چک‌لیست': item.task,
      'وضعیت آیتم': item.status === 'PASS' ? 'سالم' : item.status === 'FAIL' ? 'خراب' : item.status,
      'توضیحات/علت خرابی': item.comment || '-',
      'وضعیت کل گزارش': report.status || 'بازبینی',
    }))
  );
};

export const buildInspectionExportFilename = (date = new Date()) => {
  const dateStr = date.toLocaleDateString('fa-IR-u-nu-latn').replace(/\//g, '-');
  const timeStr = date
    .toLocaleTimeString('fa-IR-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false })
    .replace(/:/g, '-');
  return `Inspection_Report_${dateStr}_${timeStr}.xlsx`;
};

const COLUMN_WIDTHS = [15, 12, 8, 20, 15, 15, 20, 30, 10, 30, 15];

export const exportInspectionHistoryToExcel = async (history: InspectionForm[]) => {
  const excelData = buildInspectionExcelRows(history);
  const headerLabels: (keyof InspectionExcelRow)[] = [
    'کد رهگیری',
    'تاریخ',
    'زمان',
    'نام تجهیز',
    'کد تجهیز',
    'بازرس',
    'فعالیت',
    'آیتم چک‌لیست',
    'وضعیت آیتم',
    'توضیحات/علت خرابی',
    'وضعیت کل گزارش',
  ];

  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('History', { views: [{ rightToLeft: true }] });

  // Header + body rows
  ws.addRow(headerLabels);
  excelData.forEach((row) => {
    ws.addRow(headerLabels.map((h) => row[h] ?? ''));
  });

  // Column widths
  COLUMN_WIDTHS.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  };

  // Header style (row 1): dark fill + white bold font
  const headerRow = ws.getRow(1);
  headerRow.font = { name: 'Vazirmatn', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
  headerRow.border = thinBorder;
  headerRow.height = 24;

  // Body style — alternating fills, red emphasis for "خراب"
  // Original 0-indexed: R%2==0 (R=2,4,...) gets alt fill. ExcelJS is 1-indexed:
  // r=3,5,7,... correspond to those rows.
  for (let r = 2; r <= excelData.length + 1; r += 1) {
    const row = ws.getRow(r);
    row.font = { name: 'Vazirmatn', size: 10 };
    row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    row.border = thinBorder;
    if (r % 2 === 1) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
    // Check the "وضعیت آیتم" cell (column 9 = index 8 = column letter I)
    const statusCell = row.getCell(9);
    if (statusCell.value === 'خراب') {
      row.font = { name: 'Vazirmatn', size: 10, bold: true, color: { argb: 'FFEF4444' } };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = buildInspectionExportFilename();
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
