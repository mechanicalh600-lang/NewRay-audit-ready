export type CodingFormatRow = {
  id: string;
  prefix_value: string;
  label: string;
  linked_to: string | null;
  sort_order?: number;
};

export function normalizeCodingPrefix(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeCodingLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function findCodingFormatConflict(
  rows: CodingFormatRow[],
  candidate: { prefix_value: string; label: string; linked_to: string | null },
  excludeId?: string,
): string | null {
  const prefix = normalizeCodingPrefix(candidate.prefix_value);
  const label = normalizeCodingLabel(candidate.label);
  const linked = candidate.linked_to?.trim() || null;

  if (!prefix) return 'پیشوند کد الزامی است';
  if (!label) return 'عنوان الزامی است';

  for (const row of rows) {
    if (excludeId && row.id === excludeId) continue;

    if (normalizeCodingPrefix(row.prefix_value) === prefix) {
      return `پیشوند «${prefix}» قبلاً برای «${row.label}» ثبت شده است`;
    }
    if (normalizeCodingLabel(row.label) === label) {
      return `عنوان «${label}» قبلاً با پیشوند «${row.prefix_value}» ثبت شده است`;
    }
    if (linked && row.linked_to && row.linked_to.trim() === linked) {
      return `این منو/گزارش قبلاً به «${row.label}» (${row.prefix_value}) متصل شده است`;
    }
  }

  return null;
}

export function formatCodingFormatDbError(err: unknown): string {
  const msg = (err as { message?: string })?.message || String(err);
  if (/uq_coding_formats_prefix_ci|prefix_value/i.test(msg)) {
    return 'این پیشوند کد قبلاً ثبت شده است';
  }
  if (/uq_coding_formats_label_trim/i.test(msg)) {
    return 'این عنوان قبلاً ثبت شده است';
  }
  if (/uq_coding_formats_linked_to|linked_to/i.test(msg)) {
    return 'این منو/گزارش قبلاً به فرمت دیگری متصل شده است';
  }
  if (/duplicate key|unique constraint/i.test(msg)) {
    return 'رکورد تکراری — پیشوند یا عنوان یا اتصال منو تکراری است';
  }
  return msg;
}
