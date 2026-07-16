import React, { useEffect, useRef, useState } from 'react';
import {
  extractPlateDigits,
  formatIranianPlate,
  IRAN_PLATE_LETTERS,
  IranianPlateParts,
  parseIranianPlate,
  toPersianDigits,
} from '../utils/iranianPlate';

interface Props {
  value: string;
  onChange: (value: string) => void;
  onPartsChange?: (parts: IranianPlateParts) => void;
  disabled?: boolean;
  label?: string;
  error?: string;
  compact?: boolean;
  /** ظاهر گرافیکی پلاک ملی ایران */
  styled?: boolean;
  /** نوع پلاک: عمومی (زرد) یا شخصی (سفید) */
  plateVariant?: 'public' | 'private';
  /** حرف پیش‌فرض هنگام خالی بودن مقدار */
  defaultLetter?: string;
}

const EMPTY_PARTS: IranianPlateParts = { part1: '', letter: '', part2: '', province: '' };

const PLATE_BG = {
  public: '#F5A623',
  private: '#FFFEF5',
} as const;

const resolveParts = (value: string, defaultLetter?: string): IranianPlateParts => {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    return { ...EMPTY_PARTS, letter: defaultLetter || '' };
  }
  return parseIranianPlate(value);
};

const IranFlag: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 900 600"
    className={className}
    aria-hidden
    xmlns="http://www.w3.org/2000/svg"
  >
    <rect width="900" height="200" fill="#239F40" />
    <rect y="200" width="900" height="200" fill="#FFFFFF" />
    <rect y="400" width="900" height="200" fill="#DA0000" />
    <g transform="translate(450 300)">
      <path
        fill="#DA0000"
        d="M0-78c-43 0-78 35-78 78s35 78 78 78 78-35 78-78-35-78-78-78zm0 28c27.6 0 50 22.4 50 50s-22.4 50-50 50-50-22.4-50-50 22.4-50 50-50z"
      />
      <path
        fill="#DA0000"
        d="M-34 46c-8 14-24 24-42 24-4 0-8-.5-12-1.5 10 18 29 30 50 30 21 0 40-12 50-30-4 1-8 1.5-12 1.5-18 0-34-10-42-24z"
      />
      <path
        fill="#DA0000"
        d="M0-18c-8 0-14 6-14 14h28c0-8-6-14-14-14z"
      />
    </g>
  </svg>
);

export const IranianPlateInput: React.FC<Props> = ({
  value,
  onChange,
  onPartsChange,
  disabled = false,
  label,
  error,
  compact = false,
  styled = false,
  plateVariant = 'public',
  defaultLetter,
}) => {
  const [parts, setParts] = useState<IranianPlateParts>(() => resolveParts(value, defaultLetter));
  const lastEmitted = useRef(value);

  useEffect(() => {
    if (value !== lastEmitted.current) {
      const next = resolveParts(value, defaultLetter);
      setParts(next);
      onPartsChange?.(next);
      lastEmitted.current = value;
    }
  }, [value, defaultLetter]);

  const update = (patch: Partial<IranianPlateParts>) => {
    const next = { ...parts, ...patch };
    setParts(next);
    onPartsChange?.(next);
    const formatted = formatIranianPlate(next);
    lastEmitted.current = formatted;
    onChange(formatted);
  };

  if (styled) {
    const plateBg = PLATE_BG[plateVariant];
    const digitClass =
      'w-full bg-transparent text-center font-bold text-black outline-none placeholder:text-black/35 disabled:cursor-not-allowed tabular-nums';
    const digit2Size = compact ? 'text-xl max-w-[2.5rem]' : 'text-2xl max-w-[3rem]';
    const digit3Size = compact ? 'text-xl max-w-[3.5rem]' : 'text-2xl max-w-[4.25rem]';
    const letterSize = compact ? 'text-lg max-w-[2.75rem]' : 'text-xl max-w-[3.25rem]';

    return (
      <div>
        {label && (
          <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
        )}
        <div
          className={`inline-flex overflow-hidden rounded-[4px] border-[3px] border-black shadow-md ${compact ? 'max-w-[19rem]' : 'max-w-[22rem]'}`}
          dir="ltr"
        >
          {/* نوار آبی سمت چپ + پرچم */}
          <div className="flex w-11 shrink-0 flex-col items-center justify-between bg-[#003893] px-1 py-1.5">
            <IranFlag className="h-[18px] w-[30px] rounded-[1px]" />
            <div className="flex flex-col items-center leading-none text-white">
              <span className="text-[6px] font-bold tracking-[0.08em]">I.R</span>
              <span className="text-[7px] font-bold tracking-[0.1em]">IRAN</span>
            </div>
          </div>

          {/* بخش اصلی: دو رقم + حرف + سه رقم */}
          <div
            className="flex flex-1 items-center justify-center gap-1 px-2 py-2"
            style={{ backgroundColor: plateBg }}
          >
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              disabled={disabled}
              value={toPersianDigits(parts.part1)}
              onChange={(e) => update({ part1: extractPlateDigits(e.target.value, 2) })}
              placeholder="۱۲"
              className={`${digitClass} ${digit2Size}`}
              aria-label="دو رقم پلاک"
            />
            <select
              disabled={disabled}
              value={parts.letter}
              onChange={(e) => update({ letter: e.target.value })}
              className={`${digitClass} ${letterSize} cursor-pointer appearance-none text-center`}
              aria-label="حرف پلاک"
            >
              <option value="">—</option>
              {IRAN_PLATE_LETTERS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <input
              type="text"
              inputMode="numeric"
              maxLength={3}
              disabled={disabled}
              value={toPersianDigits(parts.part2)}
              onChange={(e) => update({ part2: extractPlateDigits(e.target.value, 3) })}
              placeholder="۳۸۱"
              className={`${digitClass} ${digit3Size}`}
              aria-label="سه رقم پلاک"
            />
          </div>

          {/* سمت راست: ایران + کد استان */}
          <div
            className="flex w-12 shrink-0 flex-col items-center justify-center border-l-2 border-black px-1 py-1.5"
            style={{ backgroundColor: plateBg }}
          >
            <span className="text-[11px] font-bold leading-none text-black">ایران</span>
            <div className="mt-1 px-1 py-0.5" style={{ backgroundColor: plateBg }}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                disabled={disabled}
                value={toPersianDigits(parts.province)}
                onChange={(e) => update({ province: extractPlateDigits(e.target.value, 2) })}
                placeholder="۱۸"
                className="w-7 bg-transparent text-center text-lg font-bold text-black outline-none placeholder:text-black/35 disabled:cursor-not-allowed tabular-nums"
                aria-label="کد استان"
              />
            </div>
          </div>
        </div>
        {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
      </div>
    );
  }

  const inputClass =
    'border rounded-lg bg-white dark:bg-gray-700 text-center font-mono outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-gray-100 dark:disabled:bg-gray-600 disabled:cursor-not-allowed';
  const digit2Class = compact ? `w-10 p-1.5 text-sm ${inputClass}` : `w-14 p-2 ${inputClass}`;
  const digit3Class = compact ? `w-12 p-1.5 text-sm ${inputClass}` : `w-16 p-2 ${inputClass}`;
  const letterClass = compact ? `w-12 p-1.5 text-sm ${inputClass}` : `w-16 p-2 ${inputClass}`;

  return (
    <div>
      {label && (
        <label className="block text-xs font-bold text-gray-500 mb-1.5">{label}</label>
      )}
      <div
        className={`flex flex-wrap items-center justify-start gap-1.5 border rounded-xl bg-gray-50 dark:bg-gray-800/50 ${compact ? 'p-2' : 'p-3 gap-2'}`}
        dir="rtl"
      >
        <input
          type="text"
          inputMode="numeric"
          maxLength={3}
          disabled={disabled}
          value={toPersianDigits(parts.part2)}
          onChange={(e) => update({ part2: extractPlateDigits(e.target.value, 3) })}
          placeholder="۳۸۱"
          className={digit3Class}
          aria-label="سه رقم پلاک"
        />
        <select
          disabled={disabled}
          value={parts.letter}
          onChange={(e) => update({ letter: e.target.value })}
          className={`${letterClass} cursor-pointer`}
          aria-label="حرف پلاک"
        >
          <option value="">حرف</option>
          {IRAN_PLATE_LETTERS.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </select>
        <input
          type="text"
          inputMode="numeric"
          maxLength={2}
          disabled={disabled}
          value={toPersianDigits(parts.part1)}
          onChange={(e) => update({ part1: extractPlateDigits(e.target.value, 2) })}
          placeholder="۱۲"
          className={digit2Class}
          aria-label="دو رقم پلاک"
        />
        <span className="text-[10px] font-bold text-gray-500 px-0.5">ایران</span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={2}
          disabled={disabled}
          value={toPersianDigits(parts.province)}
          onChange={(e) => update({ province: extractPlateDigits(e.target.value, 2) })}
          placeholder="۱۸"
          className={digit2Class}
          aria-label="کد استان"
        />
      </div>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
};
