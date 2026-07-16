/**
 * ConfirmModal — مودال تأیید با استفاده از Modal primitive
 *
 * قابلیت‌ها:
 *   - ESC برای بستن
 *   - click-outside برای بستن
 *   - focus trap
 *   - ARIA
 */
import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Modal } from './ui/Modal';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'تأیید حذف',
  message = 'آیا از حذف این مورد اطمینان دارید؟ این عملیات غیرقابل بازگشت است.',
  confirmText = 'بله، حذف شود',
  cancelText = 'انصراف',
  variant = 'danger'
}) => {
  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="md"
      showCloseButton={false}
      closeOnOutsideClick={true}
      closeOnEsc={true}
    >
      <div className="text-center">
        <div className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-6 shadow-lg ${
          variant === 'danger'
            ? 'bg-red-50 dark:bg-red-900/20 text-red-600'
            : variant === 'warning'
            ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-600'
            : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600'
        }`}>
          {variant === 'danger' ? <Trash2 className="w-10 h-10" /> : <AlertTriangle className="w-10 h-10" />}
        </div>

        <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-8">
          {message}
        </p>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl font-bold transition-colors"
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 px-4 py-3 text-white rounded-xl font-bold shadow-lg transition-transform active:scale-95 ${
              variant === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : variant === 'warning'
                ? 'bg-orange-600 hover:bg-orange-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </Modal>
  );
};
