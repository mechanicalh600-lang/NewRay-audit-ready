import React from 'react';
import { useMasterTableOptions } from '../hooks/useMasterTableOptions';

interface Props {
  table: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

/** لیست انتخابی پویا از جدول پایه (shifts، shift_types، …) */
export const MasterDataSelect: React.FC<Props> = ({
  table,
  value,
  onChange,
  disabled,
  className,
  placeholder = 'انتخاب...',
  required,
}) => {
  const { options, loading } = useMasterTableOptions(table);

  return (
    <select
      className={className}
      value={value}
      onChange={e => onChange(e.target.value)}
      disabled={disabled || loading}
      required={required}
    >
      {!required && <option value="">{loading ? 'در حال بارگذاری...' : placeholder}</option>}
      {options.map(opt => (
        <option key={`${table}-${opt.value}`} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
};
