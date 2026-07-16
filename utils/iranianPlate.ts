/** حروف مجاز پلاک ملی ایران */
export const IRAN_PLATE_LETTERS = [
  'الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'ژ',
  'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ک', 'گ', 'ل', 'م', 'ن', 'و', 'ه', 'ی',
] as const;

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toLatinDigits(value: string): string {
  return (value || '').replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
}

export function toPersianDigits(value: string): string {
  return (value || '').replace(/\d/g, (d) => PERSIAN_DIGITS[parseInt(d, 10)] ?? d);
}

export function extractPlateDigits(value: string, maxLen: number): string {
  return toLatinDigits(value).replace(/\D/g, '').slice(0, maxLen);
}

export type IranianPlateParts = {
  part1: string;
  letter: string;
  part2: string;
  province: string;
};

export function formatIranianPlate(parts: IranianPlateParts): string {
  const { part1, letter, part2, province } = parts;
  if (part1.length !== 2 || !letter || part2.length !== 3 || province.length !== 2) return '';
  return `${part1}${letter}${part2} - ایران ${province}`;
}

export function parseIranianPlate(value: string): IranianPlateParts {
  const trimmed = toLatinDigits((value || '').trim());
  const m = trimmed.match(/^(\d{2})([آ-ی]+)(\d{3})\s*-\s*ایران\s*(\d{2})$/);
  if (m) {
    return { part1: m[1], letter: m[2], part2: m[3], province: m[4] };
  }
  return { part1: '', letter: '', part2: '', province: '' };
}

export function isValidIranianPlate(value: string): boolean {
  return /^(\d{2})([آ-ی]+)(\d{3})\s*-\s*ایران\s*(\d{2})$/.test(toLatinDigits((value || '').trim()));
}

/** آیا بخش‌های پلاک برای اعتبارسنجی کامل شده‌اند؟ */
export function isCompleteIranianPlateParts(parts: IranianPlateParts): boolean {
  return parts.part1.length === 2 && !!parts.letter && parts.part2.length === 3 && parts.province.length === 2;
}
