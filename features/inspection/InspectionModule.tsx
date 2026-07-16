import React, { useState, useEffect, useCallback } from 'react';
import { AssetMaster, InspectionReportData, User, InspectionForm } from '@inspection/types';
import {
  getInspectionDetailsByIds,
  getMasterAssets,
} from '@inspection/services/supabaseClient';
import { exportInspectionHistoryToExcel } from '@inspection/services/exportService';
import { AppRouter } from '@inspection/components/AppRouter';
import { useHistory } from '@inspection/hooks/useHistory';
import { useInspectionFlow } from '@inspection/hooks/useInspectionFlow';
import { useBackNavigation } from '@inspection/hooks/useBackNavigation';

enum AppView {
  HOME = 'HOME',
  SCANNER = 'SCANNER',
  ACTIVITY_SELECT = 'ACTIVITY_SELECT',
  FORM = 'FORM',
  SUBMITTING = 'SUBMITTING',
  SUCCESS = 'SUCCESS',
  ASSET_SEARCH = 'ASSET_SEARCH',
  HISTORY = 'HISTORY',
  REPORTS_DASHBOARD = 'REPORTS_DASHBOARD',
}

const INSPECTION_VIEWS = {
  HOME: AppView.HOME,
  ACTIVITY_SELECT: AppView.ACTIVITY_SELECT,
  FORM: AppView.FORM,
  SUBMITTING: AppView.SUBMITTING,
  SUCCESS: AppView.SUCCESS,
} as const;

const BACK_NAVIGATION_VIEWS = {
  HOME: AppView.HOME,
  SCANNER: AppView.SCANNER,
  ASSET_SEARCH: AppView.ASSET_SEARCH,
  HISTORY: AppView.HISTORY,
  REPORTS_DASHBOARD: AppView.REPORTS_DASHBOARD,
  ACTIVITY_SELECT: AppView.ACTIVITY_SELECT,
  FORM: AppView.FORM,
  SUCCESS: AppView.SUCCESS,
  SUBMITTING: AppView.SUBMITTING,
} as const;

export interface InspectionModuleProps {
  /** کاربر لاگین‌شده رای‌نو — الزامی */
  currentUser: User;
}

export const InspectionModule: React.FC<InspectionModuleProps> = ({ currentUser }) => {
  const [user] = useState<User>(currentUser);
  const [view, setView] = useState<AppView>(AppView.HOME);
  const [dbAssets, setDbAssets] = useState<AssetMaster[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(true);

  const isAdmin = user.role === 'super_admin' || user.role === 'admin';

  const setAppView = useCallback((nextView: string) => {
    setView(nextView as AppView);
  }, []);

  const {
    inspectionHistory,
    isLoadingHistory,
    filterDateRange,
    setFilterDateRange,
    historyPage,
    setHistoryPage,
    historyItemsPerPage,
    setHistoryItemsPerPage,
    historyTotalPages,
    paginatedHistory,
    selectedHistoryIndices,
    setSelectedHistoryIndices,
    toggleHistorySelection,
    selectAllHistory,
    loadHistory,
  } = useHistory(user);

  const {
    currentEquipment,
    availableActivities,
    selectedActivity,
    checklistItems,
    loadingChecklist,
    analysisResult,
    generatedTrackingCode,
    submissionDateObject,
    reportInspector,
    searchTerm,
    loadingText,
    submitError,
    returnToAdmin,
    setReturnToAdmin,
    filteredAssets,
    setSearchTerm,
    handleScan,
    startInspection,
    handleUpdateItem,
    calculateProgress,
    getIncompleteCount,
    handleSubmit,
    handleShareReport,
    resetApp,
    clearInspectionFlow,
    getTraditionalName,
    handleViewReport,
  } = useInspectionFlow({
    user,
    dbAssets,
    loadHistory,
    filterDateRange,
    setView: setAppView,
    views: INSPECTION_VIEWS,
  });

  useEffect(() => {
    let cancelled = false;
    setIsLoadingAssets(true);
    getMasterAssets()
      .then((assets) => {
        if (!cancelled) setDbAssets(assets);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingAssets(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) {
      void loadHistory(user, filterDateRange.start, filterDateRange.end);
    }
  }, [user, loadHistory, filterDateRange.start, filterDateRange.end]);

  useEffect(() => {
    if (view !== AppView.HISTORY) {
      setSelectedHistoryIndices([]);
    }
  }, [view, setSelectedHistoryIndices]);

  const noop = useCallback(() => {}, []);

  useBackNavigation({
    view,
    views: BACK_NAVIGATION_VIEWS,
    hasAvailableActivities: availableActivities.length > 0,
    submitError,
    returnToAdmin,
    setReturnToAdmin,
    resetApp,
    setView: setAppView,
    handleLogout: noop,
    openLogoutConfirm: noop,
    embedded: true,
  });

  const handleExportExcel = async () => {
    let targetHistory: InspectionForm[] =
      selectedHistoryIndices.length > 0
        ? inspectionHistory.filter((_, idx) => selectedHistoryIndices.includes(idx))
        : inspectionHistory;

    if (targetHistory.length === 0) {
      alert('داده‌ای برای خروجی وجود ندارد.');
      return;
    }

    const missingDetailIds = targetHistory
      .filter((report) => (!report.items || report.items.length === 0) && report.id)
      .map((report) => report.id as string);

    if (missingDetailIds.length > 0) {
      const detailed = await getInspectionDetailsByIds(missingDetailIds);
      if (detailed.length > 0) {
        const detailsMap = new Map<string, InspectionForm>(
          detailed
            .filter((r): r is InspectionForm & { id: string } => Boolean(r.id))
            .map((report) => [report.id, report]),
        );
        targetHistory = targetHistory.map(
          (report) => (report.id ? detailsMap.get(report.id) : undefined) ?? report,
        );
      }
    }

    await exportInspectionHistoryToExcel(targetHistory);
  };

  const formatHistoryDate = (timestamp: number) =>
    new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(timestamp),
    );

  const getStatusColor = (status?: string) => {
    switch (status) {
      case 'ارسال به cmms':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'اتمام یافته':
        return 'bg-green-100 text-green-700 border-green-200';
      default:
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    }
  };

  const goHome = useCallback(() => {
    setView(AppView.HOME);
  }, []);

  const goAssetSearch = useCallback(() => {
    setView(AppView.ASSET_SEARCH);
  }, []);

  const handleInternalBack = useCallback(() => {
    switch (view) {
      case AppView.SCANNER:
      case AppView.ASSET_SEARCH:
      case AppView.HISTORY:
      case AppView.REPORTS_DASHBOARD:
      case AppView.ACTIVITY_SELECT:
        setView(AppView.HOME);
        break;
      case AppView.FORM:
        if (availableActivities.length > 0) setView(AppView.ACTIVITY_SELECT);
        else setView(AppView.HOME);
        break;
      case AppView.SUCCESS:
        if (returnToAdmin) {
          setView(AppView.REPORTS_DASHBOARD);
          setReturnToAdmin(false);
        } else {
          clearInspectionFlow();
          resetApp();
        }
        break;
      case AppView.SUBMITTING:
        if (submitError) setView(AppView.FORM);
        break;
      default:
        break;
    }
  }, [
    view,
    availableActivities.length,
    returnToAdmin,
    setReturnToAdmin,
    submitError,
    clearInspectionFlow,
    resetApp,
  ]);

  useEffect(() => {
    const onLayoutBack = () => handleInternalBack();
    window.addEventListener('inspection-module-back', onLayoutBack);
    return () => window.removeEventListener('inspection-module-back', onLayoutBack);
  }, [handleInternalBack]);

  const handleDashboardViewReport = useCallback(
    (report: InspectionReportData) => {
      void handleViewReport(report, true);
    },
    [handleViewReport],
  );

  return (
    <div className="w-full max-w-full pb-8">
      <AppRouter
        view={view}
        views={BACK_NAVIGATION_VIEWS}
        dashboard={{
          onBackHome: goHome,
          userRole: user.role || 'other',
          onDashboardViewReport: handleDashboardViewReport,
        }}
        home={{
          isLoadingHistory: isLoadingHistory || isLoadingAssets,
          inspectionHistory,
          filterDateRange,
          getTraditionalName,
          getStatusColor,
          formatHistoryDate,
          onOpenScanner: () => setView(AppView.SCANNER),
          onOpenAssetSearch: () => setView(AppView.ASSET_SEARCH),
          onOpenHistory: () => setView(AppView.HISTORY),
          onOpenReports: isAdmin ? () => setView(AppView.REPORTS_DASHBOARD) : undefined,
          showReportsLink: isAdmin,
        }}
        inspection={{
          onScan: handleScan,
          searchTerm,
          setSearchTerm,
          filteredAssets,
          onBackToHome: goHome,
          onOpenAssetSearch: goAssetSearch,
          currentEquipment,
          availableActivities,
          startInspection,
          selectedActivity,
          checklistItems,
          loadingChecklist,
          calculateProgress,
          getIncompleteCount,
          onUpdateItem: handleUpdateItem,
          onSubmitInspection: handleSubmit,
          onBackToForm: () => setView(AppView.FORM),
          submitError,
          loadingText,
        }}
        success={{
          reportInspector,
          generatedTrackingCode,
          user,
          submissionDateObject,
          currentEquipment,
          checklistItems,
          analysisResult,
          returnToAdmin,
          onShareReport: handleShareReport,
          onCloseFromAdmin: () => {
            setView(AppView.REPORTS_DASHBOARD);
            setReturnToAdmin(false);
          },
          onResetApp: () => {
            clearInspectionFlow();
            resetApp();
          },
        }}
        history={{
          user,
          inspectionHistory,
          selectedHistoryIndices,
          isLoadingHistory,
          filterDateRange,
          setFilterDateRange,
          historyItemsPerPage,
          setHistoryItemsPerPage,
          historyPage,
          setHistoryPage,
          historyTotalPages,
          paginatedHistory,
          onSelectAllHistory: selectAllHistory,
          onExportExcel: handleExportExcel,
          onRefreshHistory: () => {
            if (user) void loadHistory(user, filterDateRange.start, filterDateRange.end);
          },
          onToggleHistorySelection: toggleHistorySelection,
          getTraditionalName,
          getStatusColor,
        }}
      />
    </div>
  );
};
