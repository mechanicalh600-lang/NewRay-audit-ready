import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const REPORT_MODULE_BACK_EVENT = 'report-module-back-to-list';

/**
 * دکمه بازگشت هدر Layout:
 * - در حالت لیست رکوردها → داشبورد
 * - در حالت فرم/ویرایش → برگشت به لیست همان گزارش
 */
export function useReportModuleLayoutBack(onBackToList: () => void, isListView: boolean) {
  const navigate = useNavigate();

  useEffect(() => {
    const handler = () => {
      if (isListView) {
        navigate('/');
      } else {
        onBackToList();
      }
    };
    window.addEventListener(REPORT_MODULE_BACK_EVENT, handler);
    return () => window.removeEventListener(REPORT_MODULE_BACK_EVENT, handler);
  }, [onBackToList, isListView, navigate]);
}
