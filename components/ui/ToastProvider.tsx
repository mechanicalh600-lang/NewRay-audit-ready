/**
 * سیستم Toast — اطلاع‌رسانی غیرمسدودکننده به کاربر
 *
 * استفاده:
 *   import { useToast } from '../components/ui/ToastProvider';
 *   const toast = useToast();
 *   toast.success('ذخیره شد');
 *   toast.error('خطا در ثبت');
 *   toast.warning('توجه');
 *   toast.info('اطلاع');
 *   toast.confirm('آیا مطمئن هستید؟').then(ok => { if (ok) ... });
 */
import React, { createContext, useContext, useCallback, useRef, useState, useEffect } from 'react';
import { CheckCircle, XCircle, AlertTriangle, Info, X, Clock } from 'lucide-react';

// ===== Types =====
type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

export interface ToastContextValue {
  show: (message: string, type?: ToastType, duration?: number) => void;
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  dismiss: (id: string) => void;
}

// ===== Context =====
const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // fallback برای زمانی که Provider نصب نیست
    return {
      show: (msg) => console.log('[toast]', msg),
      success: (msg) => console.log('[toast:success]', msg),
      error: (msg) => console.error('[toast:error]', msg),
      warning: (msg) => console.warn('[toast:warning]', msg),
      info: (msg) => console.info('[toast:info]', msg),
      dismiss: () => {},
    };
  }
  return ctx;
};

// ===== Config =====
const ICONS = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const COLORS = {
  success: { bg: 'bg-green-50 dark:bg-green-900/30', border: 'border-green-200 dark:border-green-800', icon: 'text-green-600 dark:text-green-400', text: 'text-green-800 dark:text-green-200' },
  error: { bg: 'bg-red-50 dark:bg-red-900/30', border: 'border-red-200 dark:border-red-800', icon: 'text-red-600 dark:text-red-400', text: 'text-red-800 dark:text-red-200' },
  warning: { bg: 'bg-amber-50 dark:bg-amber-900/30', border: 'border-amber-200 dark:border-amber-800', icon: 'text-amber-600 dark:text-amber-400', text: 'text-amber-800 dark:text-amber-200' },
  info: { bg: 'bg-blue-50 dark:bg-blue-900/30', border: 'border-blue-200 dark:border-blue-800', icon: 'text-blue-600 dark:text-blue-400', text: 'text-blue-800 dark:text-blue-200' },
};

// ===== Toast Item Component =====
const ToastItemComponent: React.FC<{ item: ToastItem; onDismiss: (id: string) => void }> = ({ item, onDismiss }) => {
  const Icon = ICONS[item.type];
  const colors = COLORS[item.type];
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(100);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // انیمیشن ورود
    requestAnimationFrame(() => setVisible(true));

    // نوار پیشرفت
    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 100 - (elapsed / item.duration) * 100);
      setProgress(remaining);
      if (remaining <= 0) {
        if (timerRef.current) clearInterval(timerRef.current);
      }
    }, 50);

    // تایمر بسته شدن
    dismissTimerRef.current = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onDismiss(item.id), 300);
    }, item.duration);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [item.id, item.duration, onDismiss]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    setTimeout(() => onDismiss(item.id), 300);
  }, [item.id, onDismiss]);

  return (
    <div
      className={`flex items-start gap-3 p-4 rounded-xl border shadow-lg max-w-md w-full transition-all duration-300 ${colors.bg} ${colors.border} ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-4 scale-95'
      }`}
      role="alert"
      aria-live="assertive"
    >
      <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${colors.icon}`} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium ${colors.text} break-words`}>{item.message}</p>
        {/* نوار پیشرفت */}
        <div className="mt-2 h-0.5 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
          <div
            className={`h-full ${colors.icon} bg-current transition-all duration-75`}
            style={{ width: `${progress}%`, opacity: 0.3 }}
          />
        </div>
      </div>
      <button
        onClick={handleDismiss}
        className={`flex-shrink-0 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${colors.icon}`}
        aria-label="بستن اطلاع‌رسانی"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

// ===== Provider =====
export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idCounter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((message: string, type: ToastType = 'info', duration = 4000) => {
    const id = `toast-${++idCounter.current}-${Date.now()}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message, duration }]); // حداکثر ۴ toast همزمان
  }, []);

  const success = useCallback((msg: string, dur?: number) => show(msg, 'success', dur), [show]);
  const error = useCallback((msg: string, dur?: number) => show(msg, 'error', dur ?? 6000), [show]); // خطا بیشتر می‌ماند
  const warning = useCallback((msg: string, dur?: number) => show(msg, 'warning', dur ?? 5000), [show]);
  const info = useCallback((msg: string, dur?: number) => show(msg, 'info', dur), [show]);

  const value: ToastContextValue = { show, success, error, warning, info, dismiss };

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Container */}
      <div
        className="fixed bottom-4 left-4 z-[9998] flex flex-col gap-2 pointer-events-none"
        aria-live="polite"
        aria-atomic="true"
      >
        {toasts.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <ToastItemComponent item={item} onDismiss={dismiss} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export default ToastProvider;
