import { useEffect } from 'react';

interface NavigationViews {
  LOGIN?: string;
  HOME: string;
  SCANNER: string;
  ASSET_SEARCH: string;
  HISTORY: string;
  ADMIN_DASHBOARD?: string;
  REPORTS_DASHBOARD: string;
  FORCE_PASSWORD_CHANGE?: string;
  ACTIVITY_SELECT: string;
  FORM: string;
  SUCCESS: string;
  SUBMITTING: string;
}

interface UseBackNavigationArgs {
  view: string;
  views: NavigationViews;
  hasAvailableActivities: boolean;
  submitError: string | null;
  returnToAdmin: boolean;
  setReturnToAdmin: (value: boolean) => void;
  resetApp: () => void;
  setView: (view: string) => void;
  handleLogout: () => void;
  openLogoutConfirm: () => void;
  currentUser?: unknown;
  onExit?: () => void;
  /** حالت یکپارچه در رای‌نو — دکمه بازگشت HOME خروج از اپ نیست */
  embedded?: boolean;
}

export const useBackNavigation = ({
  view,
  views,
  hasAvailableActivities,
  submitError,
  returnToAdmin,
  setReturnToAdmin,
  resetApp,
  setView,
  handleLogout,
  openLogoutConfirm,
  currentUser,
  onExit,
  embedded,
}: UseBackNavigationArgs) => {
  useEffect(() => {
    const handleBackButton = () => {
      if (view === views.HOME) {
        window.history.pushState(null, '', window.location.href);
        if (!embedded && currentUser && onExit) onExit();
        else if (!embedded) openLogoutConfirm();
        return;
      }

      window.history.pushState(null, '', window.location.href);
      switch (view) {
        case views.SCANNER:
        case views.ASSET_SEARCH:
        case views.HISTORY:
        case views.REPORTS_DASHBOARD:
          setView(views.HOME);
          break;
        case views.ACTIVITY_SELECT:
          setView(views.HOME);
          break;
        case views.FORM:
          if (hasAvailableActivities) setView(views.ACTIVITY_SELECT);
          else setView(views.HOME);
          break;
        case views.SUCCESS:
          if (returnToAdmin) {
            setView(views.REPORTS_DASHBOARD);
            setReturnToAdmin(false);
          } else {
            resetApp();
          }
          break;
        case views.SUBMITTING:
          if (submitError) setView(views.FORM);
          break;
      }
    };

    const skipBackTrap = view === views.HOME || (views.LOGIN != null && view === views.LOGIN);
    if (!skipBackTrap) {
      window.history.pushState(null, '', window.location.href);
      window.addEventListener('popstate', handleBackButton);
    }

    return () => {
      const skipCleanup = view === views.HOME || (views.LOGIN != null && view === views.LOGIN);
      if (!skipCleanup) {
        window.removeEventListener('popstate', handleBackButton);
      }
    };
  }, [
    view,
    views,
    hasAvailableActivities,
    submitError,
    returnToAdmin,
    setReturnToAdmin,
    resetApp,
    setView,
    handleLogout,
    openLogoutConfirm,
    currentUser,
    onExit,
    embedded,
  ]);
};
