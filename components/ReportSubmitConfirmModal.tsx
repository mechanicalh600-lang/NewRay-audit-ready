import React from 'react';
import { Check } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
}

/** کادر تأیید ثبت نهایی گزارش — مشابه فرم گزارش شیفت */
export const ReportSubmitConfirmModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'ذخیره گزارش',
  message = 'آیا از صحت اطلاعات وارد شده اطمینان دارید؟',
  confirmText = 'بله، ذخیره شود',
  cancelText = 'بازگشت و اصلاح',
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform scale-100 transition-all"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-submit-confirm-title"
      >
        <div className="p-6 text-center">
          <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
            <Check className="w-10 h-10 text-green-600 dark:text-green-400" />
          </div>
          <h3
            id="report-submit-confirm-title"
            className="text-2xl font-bold mb-2 text-gray-900 dark:text-white"
          >
            {title}
          </h3>
          <p className="text-gray-500 dark:text-gray-400 mb-6 whitespace-pre-line leading-relaxed">
            {message}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 border border-gray-300 dark:border-gray-600 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition font-bold text-gray-700 dark:text-gray-300"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="flex-1 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 shadow-lg transition font-bold"
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
