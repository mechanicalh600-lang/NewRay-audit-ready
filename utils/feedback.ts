/**
 * سیستم Feedback کاربر — Toast + Confirmation
 *
 * این فایل قبل از بازنویسی فقط alert() می‌زد.
 * حالا از ToastProvider استفاده می‌کند.
 *
 * استفاده:
 *   import { showSaveSuccess, showError, showWarning } from '../utils/feedback';
 *   showSaveSuccess(); // → toast سبز
 *   showError('خطا در ثبت'); // → toast قرمز
 *
 * توجه: برای کار کردن، ToastProvider باید در بالای درخت کامپوننت نصب باشد.
 * اگر نصب نباشد، به fallback (console) برمی‌گردد.
 */

export const SAVE_SUCCESS_MESSAGE = 'تغییرات ذخیره شد.';
export const DELETE_SUCCESS_MESSAGE = 'رکورد با موفقیت حذف شد.';
export const UPDATE_SUCCESS_MESSAGE = 'تغییرات با موفقیت اعمال شد.';
export const ERROR_GENERIC = 'خطایی رخ داد. لطفاً دوباره تلاش کنید.';
export const ERROR_NETWORK = 'خطا در ارتباط با سرور. اتصال شبکه را بررسی کنید.';
export const ERROR_VALIDATION = 'لطفاً همه فیلدهای الزامی را پر کنید.';

// ===== Lazy import برای Toast (جلوگیری از circular dependency) =====
let toastApi: import('../components/ui/ToastProvider').ToastContextValue | null = null;

export function setToastApi(api: import('../components/ui/ToastProvider').ToastContextValue) {
  toastApi = api;
}

// ===== توابع کمکی =====

export function showSaveSuccess(message = SAVE_SUCCESS_MESSAGE): void {
  if (toastApi) {
    toastApi.success(message);
  } else {
    console.log('[feedback:success]', message);
  }
}

export function showDeleteSuccess(message = DELETE_SUCCESS_MESSAGE): void {
  if (toastApi) {
    toastApi.success(message);
  } else {
    console.log('[feedback:success]', message);
  }
}

export function showUpdateSuccess(message = UPDATE_SUCCESS_MESSAGE): void {
  if (toastApi) {
    toastApi.success(message);
  } else {
    console.log('[feedback:success]', message);
  }
}

export function showError(message = ERROR_GENERIC): void {
  if (toastApi) {
    toastApi.error(message);
  } else {
    console.error('[feedback:error]', message);
  }
}

export function showWarning(message: string): void {
  if (toastApi) {
    toastApi.warning(message);
  } else {
    console.warn('[feedback:warning]', message);
  }
}

export function showInfo(message: string): void {
  if (toastApi) {
    toastApi.info(message);
  } else {
    console.info('[feedback:info]', message);
  }
}

/**
 * نمایش خطای دیتابیس با پیام فارسی
 */
export function showDbError(error: unknown): void {
  const msg = error instanceof Error ? error.message : String(error);
  // اگر پیام خطای دیتابیس است
  if (msg.includes('duplicate key')) {
    showError('این رکورد از قبل وجود دارد (مقدار تکراری).');
  } else if (msg.includes('foreign key') || msg.includes('FK_VIOLATION')) {
    showError('ارجاع به رکورد نامعتبر است.');
  } else if (msg.includes('not-null') || msg.includes('REQUIRED')) {
    showError('یک یا چند فیلد الزامی خالی است.');
  } else if (msg.includes('network') || msg.includes('fetch')) {
    showError(ERROR_NETWORK);
  } else {
    showError(msg.length > 200 ? msg.slice(0, 200) + '...' : msg);
  }
}
