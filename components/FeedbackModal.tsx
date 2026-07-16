/**
 * FeedbackModal — مودال بازخورد با استفاده از Modal primitive
 */
import React from 'react';
import { Check, AlertCircle, HelpCircle } from 'lucide-react';
import { Modal } from './ui/Modal';

export type FeedbackModalVariant = 'success' | 'confirm' | 'error';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  variant?: FeedbackModalVariant;
  title: string;
  message?: string;
  primaryText?: string;
  secondaryText?: string;
  onPrimary?: () => void;
}

const VARIANT_STYLES: Record<
  FeedbackModalVariant,
  { iconBg: string; iconColor: string; primaryBtn: string; Icon: typeof Check }
> = {
  success: {
    iconBg: 'bg-green-100 dark:bg-green-900/30',
    iconColor: 'text-green-600 dark:text-green-400',
    primaryBtn: 'bg-green-600 hover:bg-green-700 shadow-lg',
    Icon: Check,
  },
  confirm: {
    iconBg: 'bg-green-100 dark:bg-green-900/30',
    iconColor: 'text-green-600 dark:text-green-400',
    primaryBtn: 'bg-green-600 hover:bg-green-700 shadow-lg',
    Icon: HelpCircle,
  },
  error: {
    iconBg: 'bg-red-100 dark:bg-red-900/30',
    iconColor: 'text-red-600 dark:text-red-400',
    primaryBtn: 'bg-red-600 hover:bg-red-700 shadow-lg',
    Icon: AlertCircle,
  },
};

export const FeedbackModal: React.FC<Props> = ({
  isOpen,
  onClose,
  variant = 'success',
  title,
  message,
  primaryText,
  secondaryText = 'بازگشت',
  onPrimary,
}) => {
  const styles = VARIANT_STYLES[variant];
  const Icon = styles.Icon;
  const isConfirm = variant === 'confirm';

  const handlePrimary = () => {
    if (onPrimary) onPrimary();
    else onClose();
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      maxWidth="md"
      showCloseButton={false}
      closeOnOutsideClick={true}
      closeOnEsc={true}
    >
      <div className="text-center">
        <div
          className={`w-20 h-20 ${styles.iconBg} rounded-full flex items-center justify-center mx-auto mb-4 ${
            variant === 'success' ? 'animate-bounce' : ''
          }`}
        >
          <Icon className={`w-10 h-10 ${styles.iconColor}`} />
        </div>
        <h3 className="text-2xl font-bold mb-2 text-gray-900 dark:text-white">
          {title}
        </h3>
        {message && (
          <p className="text-gray-500 dark:text-gray-400 mb-6 whitespace-pre-line leading-relaxed">
            {message}
          </p>
        )}

        <div className={`flex gap-3 ${message ? '' : 'mt-2'}`}>
          {isConfirm && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 border border-gray-300 dark:border-gray-600 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition font-bold text-gray-700 dark:text-gray-300"
            >
              {secondaryText}
            </button>
          )}
          <button
            type="button"
            onClick={handlePrimary}
            className={`${isConfirm ? 'flex-1' : 'w-full'} py-3 text-white rounded-xl transition font-bold ${styles.primaryBtn}`}
          >
            {primaryText ?? (isConfirm ? 'بله، تأیید' : 'متوجه شدم')}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default FeedbackModal;
