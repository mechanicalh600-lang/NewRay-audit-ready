import React from 'react';
import { Loader2, Save } from 'lucide-react';

interface Props {
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  size?: 'md' | 'lg';
}

/** دکمه یکسان «ذخیره» در فرم‌های گزارش */
export const ReportSaveButton: React.FC<Props> = ({
  onClick,
  type = 'button',
  disabled = false,
  loading = false,
  className = '',
  size = 'md',
}) => {
  const sizeCls = size === 'lg' ? 'px-8 py-3 text-lg gap-2' : 'px-4 py-2.5 text-base gap-2';
  const iconCls = size === 'lg' ? 'w-6 h-6' : 'w-5 h-5';

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`bg-primary text-white rounded-xl shadow-lg hover:bg-red-800 transition flex items-center font-bold transform active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed ${sizeCls} ${className}`}
    >
      {loading ? (
        <Loader2 className={`${iconCls} animate-spin`} />
      ) : (
        <Save className={iconCls} />
      )}
      ذخیره
    </button>
  );
};
