import React, { Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ReportRouteResolver } from './components/ReportRouteResolver';
import { useCustomReportModules } from './components/DynamicReportModuleRoutes';

const ReportModulePage = React.lazy(() =>
  import('./components/ReportModulePage').then(m => ({ default: m.ReportModulePage }))
);
import { SnowEffect } from './components/SnowEffect';
import { SplashScreen } from './components/SplashScreen';
import { AppProvider, useApp } from './contexts/AppContext';
import { RequireAuth, RequireAdmin, GuestOnly } from './routes/guards';
import { ToastProvider, useToast } from './components/ui/ToastProvider';
import { setToastApi } from './utils/feedback';
import { initializeEventListeners } from './services/eventListeners';
import { Loader2, Clock } from 'lucide-react';

const Login = React.lazy(() => import('./pages/auth/Login'));
const ChatAssistant = React.lazy(() =>
  import('./components/ChatAssistant').then(m => ({ default: m.ChatAssistant }))
);
const Dashboard = React.lazy(() => import('./pages/core/Dashboard'));
const AdminPanel = React.lazy(() => import('./pages/admin/AdminPanel'));
const WorkOrders = React.lazy(() => import('./pages/maintenance/WorkOrders'));
const WorkOrderList = React.lazy(() => import('./pages/maintenance/WorkOrderList'));
const Inspections = React.lazy(() => import('./pages/maintenance/Inspections'));
const PartRequests = React.lazy(() => import('./pages/supply/PartRequests'));
const Documents = React.lazy(() => import('./pages/engineering/Documents'));
const Meetings = React.lazy(() => import('./pages/engineering/Meetings'));
const Suggestions = React.lazy(() => import('./pages/engineering/Suggestions'));
const PurchaseRequests = React.lazy(() => import('./pages/supply/PurchaseRequests'));
const Settings = React.lazy(() => import('./pages/core/Settings'));
const Projects = React.lazy(() => import('./pages/engineering/Projects'));
const Performance = React.lazy(() => import('./pages/hr/Performance'));
const Inbox = React.lazy(() => import('./pages/workflow/Inbox'));
const Messages = React.lazy(() => import('./pages/workflow/Messages'));
const Notes = React.lazy(() => import('./pages/workflow/Notes'));
const WorkflowDesigner = React.lazy(() => import('./pages/workflow/WorkflowDesigner'));
const ProcessDesign = React.lazy(() => import('./pages/workflow/ProcessDesign'));
const ProcessFormDesign = React.lazy(() => import('./pages/workflow/ProcessFormDesign'));
const ProcessFormRoute = React.lazy(() => import('./components/ProcessFormRoute'));
const Reports = React.lazy(() => import('./pages/reports/Reports'));
const ListReport = React.lazy(() => import('./pages/reports/ListReport'));
const ReportDesign = React.lazy(() => import('./pages/reports/ReportDesign'));
const ReportTemplateDesign = React.lazy(() => import('./pages/reports/ReportTemplateDesign'));
const ReportFormDesign = React.lazy(() => import('./pages/reports/ReportFormDesign'));
const ReportTemplatePreview = React.lazy(() => import('./pages/reports/ReportTemplatePreview'));
const DynamicReportRuntime = React.lazy(() => import('./pages/reports/DynamicReportRuntime'));
const ShiftHandover = React.lazy(() => import('./pages/reports/ShiftHandover'));
const ProductionReport = React.lazy(() => import('./pages/reports/ProductionReport'));
const WorkCalendar = React.lazy(() => import('./pages/core/WorkCalendar'));
const ControlRoomReport = React.lazy(() => import('./pages/reports/ControlRoomReport'));
const LabReport = React.lazy(() => import('./pages/reports/LabReport'));
const WarehouseReport = React.lazy(() => import('./pages/reports/WarehouseReport'));
const ScaleReport = React.lazy(() => import('./pages/reports/ScaleReport'));
const PMScheduler = React.lazy(() => import('./pages/maintenance/PMScheduler'));
const BillOfMaterials = React.lazy(() => import('./pages/engineering/BillOfMaterials'));
const PermitToWork = React.lazy(() => import('./pages/hse/PermitToWork'));
const Inventory = React.lazy(() => import('./pages/supply/Inventory'));
const KPIs = React.lazy(() => import('./pages/maintenance/KPIs'));
const Training = React.lazy(() => import('./pages/hr/Training'));
const TrainingCourses = React.lazy(() => import('./pages/hr/TrainingCourses'));
const Integration = React.lazy(() => import('./pages/core/Integration'));
const HSEReport = React.lazy(() => import('./pages/reports/HSEReport'));
const SystemConfig = React.lazy(() => import('./pages/system/SystemConfig'));
const AccessManagement = React.lazy(() => import('./pages/system/AccessManagement'));
const DataEntryToolSettings = React.lazy(() => import('./pages/system/DataEntryToolSettings'));
const SoftwareErrors = React.lazy(() => import('./pages/system/SoftwareErrors'));
const DataChangeTracking = React.lazy(() => import('./pages/system/DataChangeTracking'));
const DataDictionary = React.lazy(() => import('./pages/system/DataDictionary'));
const ServiceRepair = React.lazy(() => import('./pages/maintenance/ServiceRepair'));
const Missions = React.lazy(() => import('./pages/hr/Missions'));
const FactoryExit = React.lazy(() => import('./pages/supply/FactoryExit'));

const PageLoader = () => (
  <div className="flex flex-col items-center justify-center h-full w-full min-h-[400px]">
    <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
    <span className="text-gray-500 text-sm">در حال بارگذاری...</span>
  </div>
);

function ProcessFormEntry({
  slug,
  Legacy,
  preferLegacy,
}: {
  slug: string;
  Legacy: React.ComponentType<any>;
  preferLegacy?: boolean;
}) {
  const { user } = useApp();
  if (!user) return null;
  return (
    <ProcessFormRoute slug={slug} user={user} LegacyComponent={Legacy} preferLegacy={preferLegacy} />
  );
}

function AppBody() {
  const { user, darkMode, setDarkMode, snowMode, setSnowMode, showSplash, autoLogoutModal, setAutoLogoutModal, logoutWarning, setLogoutWarning, logoutCountdown, extendSession, handleLogin, handleLogout, handleUpdateUser } = useApp();
  const customReportModules = useCustomReportModules(!!user);

  if (showSplash) return <SplashScreen />;

  const processForm = (slug: string, Legacy: React.ComponentType<any>, opts?: { preferLegacy?: boolean }) => (
    <RequireAuth>
      <ProcessFormEntry slug={slug} Legacy={Legacy} preferLegacy={opts?.preferLegacy} />
    </RequireAuth>
  );

  return (
    <HashRouter>
      <SnowEffect enabled={snowMode} />
      {autoLogoutModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full overflow-visible border border-gray-200 dark:border-gray-600">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
              <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center ring-4 ring-white dark:ring-gray-800">
                <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400" strokeWidth={2} />
              </div>
            </div>
            <div className="p-6 pt-12 flex flex-col items-center text-center">
              <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">پایان نشست کاربری</h3>
              <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-6">
                کاربر گرامی، به دلیل عدم فعالیت به مدت <span className="font-bold text-primary">{autoLogoutModal.minutes}</span> دقیقه، جهت حفظ امنیت از سیستم خارج شدید.
              </p>
              <button
                onClick={() => setAutoLogoutModal(null)}
                className="w-full py-3 px-4 bg-gray-800 hover:bg-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 text-white font-bold rounded-xl transition-colors"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 🔔 هشدار قبل از auto-logout — ۶۰ ثانیه فرصت برای تمدید */}
      {logoutWarning && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="relative bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full border border-amber-200 dark:border-amber-800">
            <div className="p-6 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mb-4 ring-4 ring-amber-50 dark:ring-amber-900/20">
                <Clock className="w-8 h-8 text-amber-600 dark:text-amber-400" strokeWidth={2} />
              </div>
              <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">نشست شما به‌زودی پایان می‌یابد</h3>
              <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-4">
                به دلیل عدم فعالیت، نشست شما در <span className="font-bold text-amber-600 dark:text-amber-400 text-2xl">{logoutCountdown}</span> ثانیه پایان می‌یابد.
              </p>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">
                برای ادامه کار، دکمه «ادامه نشست» را بزنید.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => { setLogoutWarning(false); handleLogout(true); }}
                  className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold rounded-xl transition-colors"
                >
                  خروج
                </button>
                <button
                  onClick={extendSession}
                  className="flex-1 py-3 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors shadow-lg"
                >
                  ادامه نشست
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {user && (import.meta.env.VITE_GEMINI_API_KEY || '').trim() && (
        <Suspense fallback={null}>
          <ChatAssistant user={user} />
        </Suspense>
      )}
      <Layout user={user} onLogout={() => handleLogout(false)} darkMode={darkMode} toggleDarkMode={() => setDarkMode(!darkMode)}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={<GuestOnly><Login onLogin={handleLogin} /></GuestOnly>} />
            <Route path="/" element={<RequireAuth><Dashboard /></RequireAuth>} />
            <Route path="/work-calendar" element={<RequireAuth><WorkCalendar /></RequireAuth>} />
            <Route path="/inbox" element={<RequireAuth><Inbox user={user!} /></RequireAuth>} />
            <Route path="/messages" element={<RequireAuth><Messages user={user!} /></RequireAuth>} />
            <Route path="/notes" element={<RequireAuth><Notes user={user!} /></RequireAuth>} />
            <Route path="/reports" element={<RequireAuth><Reports /></RequireAuth>} />
            <Route path="/list-report" element={<RequireAuth><ListReport /></RequireAuth>} />
            <Route path="/list-report/new" element={<RequireAuth><ListReport /></RequireAuth>} />
            <Route path="/list-report/edit/:id" element={<RequireAuth><ListReport /></RequireAuth>} />
            <Route path="/report-design" element={<RequireAdmin><ReportDesign user={user!} /></RequireAdmin>} />
            <Route path="/report-template-design" element={<RequireAuth><ReportTemplateDesign /></RequireAuth>} />
            <Route path="/report-form-design" element={<RequireAdmin><ReportFormDesign user={user!} /></RequireAdmin>} />
            <Route path="/report-template-preview" element={<RequireAuth><ReportTemplatePreview /></RequireAuth>} />
            <Route path="/reports/:slug" element={<RequireAuth><DynamicReportRuntime user={user!} /></RequireAuth>} />
            <Route
              path="/control-room"
              element={
                <RequireAuth>
                  <ReportRouteResolver path="/control-room" FallbackComponent={ControlRoomReport} user={user!} />
                </RequireAuth>
              }
            />
            <Route path="/shift-report" element={<RequireAuth><ReportRouteResolver path="/shift-report" FallbackComponent={ShiftHandover} user={user!} /></RequireAuth>} />
            <Route path="/production-report" element={<RequireAuth><ReportRouteResolver path="/production-report" FallbackComponent={ProductionReport} user={user!} /></RequireAuth>} />
            <Route path="/lab-report" element={<RequireAuth><ReportRouteResolver path="/lab-report" FallbackComponent={LabReport} user={user!} /></RequireAuth>} />
            <Route path="/warehouse-report" element={<RequireAuth><ReportRouteResolver path="/warehouse-report" FallbackComponent={WarehouseReport} user={user!} /></RequireAuth>} />
            <Route path="/scale-report" element={<RequireAuth><ReportRouteResolver path="/scale-report" FallbackComponent={ScaleReport} user={user!} /></RequireAuth>} />
            <Route path="/hse-report" element={<RequireAuth><ReportRouteResolver path="/hse-report" FallbackComponent={HSEReport} user={user!} /></RequireAuth>} />
            <Route path="/work-orders" element={<RequireAuth><WorkOrderList /></RequireAuth>} />
            <Route path="/work-orders/new" element={processForm('work-order', WorkOrders, { preferLegacy: true })} />
            <Route path="/projects" element={processForm('project', Projects)} />
            <Route path="/performance" element={processForm('performance', Performance, { preferLegacy: true })} />
            <Route path="/missions" element={processForm('mission', Missions)} />
            <Route path="/part-requests" element={processForm('part-request', PartRequests)} />
            <Route path="/inspections" element={<RequireAuth><Inspections user={user!} /></RequireAuth>} />
            <Route path="/service-repair" element={processForm('service-repair', ServiceRepair)} />
            <Route path="/documents" element={processForm('tech-doc', Documents)} />
            <Route path="/meetings" element={processForm('meeting', Meetings)} />
            <Route path="/suggestions" element={processForm('suggestion', Suggestions)} />
            <Route path="/purchases" element={processForm('purchase', PurchaseRequests)} />
            <Route path="/factory-exit" element={processForm('factory-exit', FactoryExit)} />
            <Route path="/process-design" element={<RequireAdmin><ProcessDesign user={user!} /></RequireAdmin>} />
            <Route path="/process-form-design" element={<RequireAdmin><ProcessFormDesign user={user!} /></RequireAdmin>} />
            <Route path="/workflow-designer" element={<RequireAdmin><WorkflowDesigner /></RequireAdmin>} />
            <Route path="/admin" element={<RequireAdmin><AdminPanel /></RequireAdmin>} />
            <Route path="/admin/:tab" element={<RequireAdmin><AdminPanel /></RequireAdmin>} />
            <Route path="/settings" element={<RequireAuth><Settings user={user!} onUpdateUser={handleUpdateUser} snowMode={snowMode} setSnowMode={setSnowMode} /></RequireAuth>} />
            <Route path="/system-config" element={<RequireAdmin><SystemConfig /></RequireAdmin>} />
            <Route path="/access-management" element={<RequireAdmin><AccessManagement /></RequireAdmin>} />
            <Route path="/data-entry-tool-settings" element={<RequireAdmin><DataEntryToolSettings /></RequireAdmin>} />
            <Route path="/software-errors" element={<RequireAdmin><SoftwareErrors /></RequireAdmin>} />
            <Route path="/data-change-tracking" element={<RequireAdmin><DataChangeTracking /></RequireAdmin>} />
            <Route path="/data-dictionary" element={<RequireAdmin><DataDictionary /></RequireAdmin>} />
            <Route path="/pm-scheduler" element={processForm('pm-plan', PMScheduler)} />
            <Route path="/bom" element={<RequireAuth><BillOfMaterials user={user!} /></RequireAuth>} />
            <Route path="/permits" element={processForm('permit', PermitToWork)} />
            <Route path="/inventory" element={<RequireAuth><Inventory /></RequireAuth>} />
            <Route path="/kpis" element={<RequireAuth><KPIs /></RequireAuth>} />
            <Route path="/training" element={processForm('personnel-skill', Training)} />
            <Route path="/training-courses" element={processForm('training-course', TrainingCourses)} />
            <Route path="/integration" element={<RequireAuth><Integration /></RequireAuth>} />
            {customReportModules.map(mod => (
              <Route
                key={mod.id}
                path={mod.path}
                element={
                  <RequireAuth>
                    <Suspense fallback={<PageLoader />}>
                      <ReportModulePage user={user!} module={mod} />
                    </Suspense>
                  </RequireAuth>
                }
              />
            ))}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </Layout>
    </HashRouter>
  );
}

// کامپوننت واسط برای اتصال Toast به feedback.ts
const ToastBridge: React.FC = () => {
  const toast = useToast();
  React.useEffect(() => {
    setToastApi(toast);
  }, [toast]);
  // 🔧 RC3: راه‌اندازی Event Bus listener‌ها
  React.useEffect(() => {
    initializeEventListeners();
  }, []);
  return null;
};

const App: React.FC = () => (
  <AppProvider>
    <ToastProvider>
      <ToastBridge />
      <AppBody />
    </ToastProvider>
  </AppProvider>
);

export default App;
