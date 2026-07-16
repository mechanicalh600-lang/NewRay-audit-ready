
import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { Factory, Save, ChevronRight, ChevronLeft, X } from 'lucide-react';
import { getShamsiDate, formatRegisteredAt } from '../../utils';
import { PRODUCTION_TABS } from './ProductionReportTypes';
import { TabBudget, TabFeed, TabProduction, TabWaste, TabDowntime, TabAvailability, TabLogistics } from './ProductionReportTabs';
import { DataPage } from '../../components/DataPage';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { openReportTemplatePreview } from '../../utils/reportTemplateNavigation';
import { defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { ensureDefaultReportTemplate } from '../../services/reportTemplates';
import { api } from '../../apiClient';
import { resolveReportTrackingCode } from '../../workflowStore';
import { showError, showWarning, showSaveSuccess } from '../../utils/feedback';
import {
  buildProductionReportSnapshot,
  syncProductionPlanUsage,
  SHAMSI_MONTHS,
  type ShamsiMonthName,
} from '../../services/productionReportAggregation';
import { useReportModuleLayoutBack } from '../../hooks/useReportModuleLayoutBack';
import { ReportSubmitConfirmModal } from '../../components/ReportSubmitConfirmModal';
import { ReportSaveButton } from '../../components/ReportSaveButton';

interface Props {
  user: User;
}

export const ProductionReport: React.FC<Props> = ({ user }) => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'LIST' | 'FORM'>('LIST');
  const [activeTab, setActiveTab] = useState(1);
  const [reportDate, setReportDate] = useState(getShamsiDate());
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const [budgetData, setBudgetData] = useState({ feedUsage: '', feedDevPercent: '100', prodUsage: '', prodDevPercent: '100' });
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  const handleBackToList = useCallback(() => {
    setViewMode('LIST');
    setActiveTab(1);
    setEditingId(null);
  }, []);

  useReportModuleLayoutBack(handleBackToList, viewMode === 'LIST');

  useEffect(() => {
      ensureDefaultReportTemplate('productionreport', 'قالب پیش فرض گزارش تولید');
      fetchReports();
  }, [viewMode]);

  useEffect(() => {
      let res = data;
      if (fromDate) res = res.filter(i => i.date >= fromDate);
      if (toDate) res = res.filter(i => i.date <= toDate);
      if (filterStatus !== 'ALL') res = res.filter(i => i.status === filterStatus);
      setFilteredData(res);
  }, [fromDate, toDate, filterStatus, data]);

  const fetchReports = async () => {
      setLoading(true);
      try {
          const { data: rows, error } = await api
            .from('production_reports')
            .select('*')
            .order('created_at', { ascending: false });
          if (error) throw error;
          const mapped = (rows || []).map((row: any) => ({
            id: row.id,
            code: row.tracking_code,
            date: row.report_date,
            created_at: row.created_at,
            totalProd: Number(row.total_production || 0),
            status: row.status || 'تکمیل شده',
            raw: row,
          }));
          setData(mapped);
          setFilteredData(mapped);
      } catch {
          setData([]);
          setFilteredData([]);
      } finally {
          setLoading(false);
      }
  };

  const handleDelete = async (ids: string[]) => {
      const { error } = await api.from('production_reports').delete().in('id', ids);
      if (error) {
          showError(`خطا در حذف: ${error.message}`);
          return;
      }
      setData(prev => prev.filter(i => !ids.includes(i.id)));
      setSelectedIds([]);
  };

  const columns = [
      { header: 'کد گزارش', accessor: (i: any) => <span className="font-mono font-bold">{i.code}</span>, sortKey: 'code' },
      { header: 'تاریخ گزارش', accessor: (i: any) => i.date, sortKey: 'date' },
      { header: 'تاریخ ثبت', accessor: (i: any) => formatRegisteredAt(i.created_at), sortKey: 'created_at' },
      { header: 'تولید کل (تن)', accessor: (i: any) => i.totalProd.toLocaleString(), sortKey: 'totalProd' },
      { header: 'وضعیت', accessor: (i: any) => i.status, sortKey: 'status' },
  ];
  const defaultVisibleColumnKeys = defaultVisibleKeysFromColumns(columns);

  const openEdit = (item: any) => {
    if (!item) return;
    setEditingId(item.id);
    setReportDate(item.date || getShamsiDate());
    const raw = item.raw || {};
    setBudgetData({
      feedUsage: String(raw.feed_usage ?? ''),
      feedDevPercent: String(raw.feed_dev_percent ?? '100'),
      prodUsage: String(raw.total_production ?? item.totalProd ?? ''),
      prodDevPercent: String(raw.prod_dev_percent ?? '100'),
    });
    setActiveTab(1);
    setViewMode('FORM');
  };

  const filterContent = (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
              <ShamsiDatePicker label="از تاریخ" value={fromDate} onChange={setFromDate} />
          </div>
          <div>
              <ShamsiDatePicker label="تا تاریخ" value={toDate} onChange={setToDate} />
          </div>
          <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">وضعیت</label>
              <select className="w-full p-2 border rounded-lg" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                  <option value="ALL">همه</option>
                  <option value="تکمیل شده">تکمیل شده</option>
                  <option value="در حال انجام">در حال انجام</option>
              </select>
          </div>
      </div>
  );

  if (viewMode === 'LIST') {
      return (
          <DataPage
            title="گزارش جامع تولید"
            icon={Factory}
            data={filteredData}
            isLoading={loading}
            columns={columns}
            onAdd={() => { setEditingId(null); setReportDate(getShamsiDate()); setViewMode('FORM'); setActiveTab(1); }}
            onReload={fetchReports}
            onDelete={handleDelete}
            selectedIds={selectedIds}
            onSelect={setSelectedIds}
            filterContent={filterContent}
            onViewDetails={openEdit}
            onEdit={openEdit}
            onPrint={(item) => openReportTemplatePreview(navigate, 'productionreport', item)}
            exportName="ProductionReports"
            columnVisibilityKey="report_list:production-report"
            userId={user.id}
            defaultVisibleColumnKeys={defaultVisibleColumnKeys}
          />
      );
  }

  const requestSave = () => {
    if (!reportDate) {
      showWarning('تاریخ گزارش الزامی است.');
      return;
    }
    setSubmitConfirmOpen(true);
  };

  const saveProductionReport = async () => {
    try {
      const snapshot = await buildProductionReportSnapshot(reportDate);
      const trackingCode = await resolveReportTrackingCode(
        editingId,
        data.map((row) => ({ id: row.id, tracking_code: row.code, code: row.code })),
        '/production-report',
        reportDate
      );
      const parts = reportDate.split('/');
      const year = parseInt(parts[0], 10);
      const monthName = SHAMSI_MONTHS[(parseInt(parts[1], 10) || 0) - 1] as ShamsiMonthName;
      const feedUsage = Number(budgetData.feedUsage || snapshot.feed.total || 0);
      const prodUsage = Number(budgetData.prodUsage || snapshot.product.total || 0);
      const feedDev = Number(budgetData.feedDevPercent || 100);
      const prodDev = Number(budgetData.prodDevPercent || 100);

      const payload = {
        tracking_code: trackingCode,
        report_date: reportDate,
        total_production: prodUsage,
        status: 'تکمیل شده',
        full_data: {
          reportDate,
          budgetData,
          snapshot,
          createdBy: user.fullName,
        },
      };
      if (editingId) {
        const { error } = await api.from('production_reports').update(payload).eq('id', editingId);
        if (error) {
          showError(`خطا در بروزرسانی: ${error.message}`);
          return;
        }
        showSaveSuccess('گزارش جامع تولید بروزرسانی شد.');
      } else {
        const { error } = await api.from('production_reports').insert([payload]);
        if (error) {
          showError(`خطا در ثبت: ${error.message}`);
          return;
        }
        if (monthName && year) {
          await syncProductionPlanUsage(year, monthName, feedUsage, prodUsage, feedDev, prodDev);
        }
        showSaveSuccess('گزارش جامع تولید ذخیره شد.');
      }
      setEditingId(null);
      setSubmitConfirmOpen(false);
      await fetchReports();
      setViewMode('LIST');
    } catch (err: any) {
      showError(`خطا: ${err?.message || 'ثبت ناموفق بود'}`);
    }
  };

  // FORM VIEW
  return (
      <div className="report-form w-full max-w-full h-full min-h-0 flex flex-col bg-gray-50 dark:bg-gray-900">
          <div className="flex justify-between items-center flex-shrink-0 py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
            <div className="flex items-center gap-2">
                <Factory className="w-8 h-8 text-primary" />
                <h1 className="text-2xl font-bold">ثبت گزارش تولید روزانه</h1>
            </div>
            <button onClick={handleBackToList} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full"><X className="w-6 h-6"/></button>
          </div>

          <div className="bg-white dark:bg-gray-800 flex-shrink-0 border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
              <div className="flex min-w-max">
                  {PRODUCTION_TABS.map(tab => (
                      <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex-1 py-4 px-6 flex items-center justify-center gap-2 text-sm font-bold transition-all border-b-4 ${activeTab === tab.id ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
                          <tab.icon className="w-5 h-5" /> {tab.label}
                      </button>
                  ))}
              </div>
          </div>

          <form className="flex-1 min-h-0 flex flex-col" onSubmit={(e) => e.preventDefault()}>
            <div className="flex-1 min-h-0 overflow-y-auto px-1">
              <div className="py-4 space-y-6">
               {activeTab === 1 && <TabBudget reportDate={reportDate} onDateChange={setReportDate} budgetData={budgetData} onBudgetChange={setBudgetData} user={user} />}
               {activeTab === 2 && <TabFeed reportDate={reportDate} />}
               {activeTab === 3 && <TabProduction reportDate={reportDate} />}
               {activeTab === 4 && <TabWaste reportDate={reportDate} />}
               {activeTab === 5 && <TabDowntime reportDate={reportDate} />}
               {activeTab === 6 && <TabAvailability reportDate={reportDate} />}
               {activeTab === 7 && <TabLogistics reportDate={reportDate} />}
              </div>
            </div>

               <div className="flex-shrink-0 flex items-center justify-between pt-4 pb-4 border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
                  <button type="button" onClick={() => setActiveTab(prev => Math.max(1, prev - 1))} disabled={activeTab === 1} className="px-6 py-3 rounded-xl border hover:bg-gray-100 disabled:opacity-50 transition flex items-center gap-2">
                      <ChevronRight className="w-5 h-5" /> مرحله قبل
                  </button>
                  
                  {activeTab === PRODUCTION_TABS.length ? (
                      <ReportSaveButton onClick={requestSave} size="lg" />
                  ) : (
                      <button type="button" onClick={() => setActiveTab(prev => Math.min(PRODUCTION_TABS.length, prev + 1))} className="px-8 py-3 rounded-xl shadow transition flex items-center gap-2 font-bold bg-blue-600 text-white hover:bg-blue-700">
                          مرحله بعد <ChevronLeft className="w-5 h-5" />
                      </button>
                  )}
              </div>
          </form>
          <ReportSubmitConfirmModal
            isOpen={submitConfirmOpen}
            onClose={() => setSubmitConfirmOpen(false)}
            onConfirm={() => void saveProductionReport()}
          />
      </div>
  );
};

export default ProductionReport;
