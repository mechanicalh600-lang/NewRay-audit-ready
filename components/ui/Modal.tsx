/**
 * Modal primitive — پایه همه مودال‌ها
 *
 * قابلیت‌ها:
 *   - ESC برای بستن
 *   - click-outside برای بستن
 *   - focus trap (Tab در مودال می‌ماند)
 *   - ARIA (role="dialog", aria-modal, aria-labelledby)
 *   - restoration focus (focus برمی‌گردد به عنصر قبلی)
 *   - body scroll lock
 *
 * استفاده:
 *   <Modal open={isOpen} onClose={() => setOpen(false)} title="عنوان">
 *     <p>محتوا</p>
 *   </Modal>
 */
import React, { useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /** آیا دکمه بستن نمایش داده شود (پیش‌فرض: true) */
  showCloseButton?: boolean;
  /** آیا click-outside مودال را ببندد (پیش‌فرض: true) */
  closeOnOutsideClick?: boolean;
  /** آیا ESC مودال را ببندد (پیش‌فرض: true) */
  closeOnEsc?: boolean;
  /** حداکثر عرض (پیش‌فرض: max-w-lg) */
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  /** aria-labelledby id (اختیاری) */
  labelledBy?: string;
}

const MAX_WIDTH_MAP = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  showCloseButton = true,
  closeOnOutsideClick = true,
  closeOnEsc = true,
  maxWidth = 'lg',
  labelledBy,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const titleId = useRef(`modal-title-${Math.random().toString(36).slice(2, 8)}`);

  // ===== ESC handler =====
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open) return;

      if (e.key === 'Escape' && closeOnEsc) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      // Focus trap
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    },
    [open, closeOnEsc, onClose]
  );

  // ===== Effects =====
  useEffect(() => {
    if (!open) return;

    // ذخیره focus قبلی
    previouslyFocused.current = document.activeElement as HTMLElement;

    // body scroll lock
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // focus به مودال
    requestAnimationFrame(() => {
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable && focusable.length > 0) {
        focusable[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    // ESC + Tab listener
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = originalOverflow;

      // restoration focus
      previouslyFocused.current?.focus();
    };
  }, [open, handleKeyDown]);

  if (!open) return null;

  const modalLabelledBy = labelledBy || (title ? titleId.current : undefined);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={closeOnOutsideClick ? onClose : undefined}
      aria-hidden="true"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={modalLabelledBy}
        tabIndex={-1}
        className={`relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full ${MAX_WIDTH_MAP[maxWidth]} max-h-[90vh] flex flex-col border border-gray-200 dark:border-gray-700 outline-none`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* هدر */}
        {(title || showCloseButton) && (
          <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
            {title && (
              <h2 id={titleId.current} className="text-lg font-bold text-gray-800 dark:text-white">
                {title}
              </h2>
            )}
            {showCloseButton && (
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* محتوا */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;
