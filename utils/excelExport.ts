/**
 * ابزار یکپارچه Export به Excel با استفاده از ExcelJS (امن، بدون آسیب‌پذیری)
 * جایگزین xlsx و xlsx-js-style
 */
import ExcelJS from 'exceljs';

export type ExportRow = Record<string, string | number | boolean | null | undefined>;

/**
 * خروجی Excel از آرایه‌ای از آبجکت‌ها
 * @param rows آرایه ردیف‌ها (هر ردیف یک آبجکت)
 * @param fileName نام فایل خروجی (بدون پسوند)
 * @param sheetName نام شیت (پیش‌فرض: Sheet1)
 */
export async function exportToExcel(
  rows: ExportRow[],
  fileName: string,
  sheetName: string = 'Sheet1'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: true }], // RTL برای فارسی
  });

  if (rows.length === 0) {
    worksheet.addRow(['داده‌ای برای خروجی وجود ندارد']);
  } else {
    // هدرها از کلیدهای اولین ردیف
    const headers = Object.keys(rows[0]);
    worksheet.addRow(headers);

    // استایل هدر
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, size: 12 };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF800020' }, // رنگ سازمانی
    };
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 25;

    // ردیف‌های داده
    rows.forEach((row) => {
      worksheet.addRow(headers.map((h) => row[h] ?? ''));
    });

    // عرض ستون‌ها (auto-fit ساده)
    worksheet.columns.forEach((column, i) => {
      let maxLength = headers[i]?.length || 10;
      rows.forEach((row) => {
        const val = String(row[headers[i]] ?? '');
        if (val.length > maxLength) maxLength = val.length;
      });
      column.width = Math.min(Math.max(maxLength + 2, 10), 50);
    });

    // راست‌چین کردن همه سلول‌ها
    worksheet.eachRow((row) => {
      row.alignment = { ...row.alignment, vertical: 'middle' };
    });
  }

  // ذخیره فایل
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}_${Date.now()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * خروجی Excel از آرایه‌ای از آرایه‌ها (AOA - Array of Arrays)
 * برای مواقعی که هدر و داده‌ها به‌صورت آرایه دو بعدی دارید
 */
export async function exportAOAToExcel(
  aoa: (string | number | boolean | null)[][],
  fileName: string,
  sheetName: string = 'Sheet1'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: true }],
  });

  // افزودن همه ردیف‌ها
  aoa.forEach((row, idx) => {
    worksheet.addRow(row);
  });

  // استایل هدر (ردیف اول)
  if (aoa.length > 0) {
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF800020' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 25;
  }

  // عرض ستون‌ها
  const maxCols = aoa.reduce((max, row) => Math.max(max, row.length), 0);
  for (let i = 1; i <= maxCols; i++) {
    let maxLength = 10;
    aoa.forEach((row) => {
      const val = String(row[i - 1] ?? '');
      if (val.length > maxLength) maxLength = val.length;
    });
    worksheet.getColumn(i).width = Math.min(Math.max(maxLength + 2, 10), 50);
  }

  // ذخیره فایل
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}_${Date.now()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * خواندن فایل Excel (Import) — با ExcelJS
 * @param file فایل ورودی
 * @returns آرایه ردیف‌ها به‌صورت آبجکت
 */
export async function readExcelFile(
  file: File
): Promise<ExportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const rows: ExportRow[] = [];
  let headers: string[] = [];

  worksheet.eachRow((row, rowNum) => {
    const values = (row.values as any[]).slice(1); // اولین عنگاه null است
    if (rowNum === 1) {
      headers = values.map((v) => String(v || ''));
    } else {
      const obj: ExportRow = {};
      headers.forEach((h, i) => {
        obj[h] = values[i] ?? '';
      });
      rows.push(obj);
    }
  });

  return rows;
}
