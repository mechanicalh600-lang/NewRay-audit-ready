
import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { Warehouse, X } from 'lucide-react';
import { api } from '../../apiClient';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { ClockTimePicker } from '../../components/ClockTimePicker';
import { DataPage } from '../../components/DataPage';
import { openReportTemplatePreview } from '../../utils/reportTemplateNavigation';
import { defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { ensureDefaultReportTemplate } from '../../services/reportTemplates';
import { resolveReportTrackingCode, fetchMasterData } from '../../workflowStore';
import { useReportModuleLayoutBack } from '../../hooks/useReportModuleLayoutBack';
import { formatRegisteredAt, getShamsiDate, getTime } from '../../utils';
import { ReportSubmitConfirmModal } from '../../components/ReportSubmitConfirmModal';
import { ReportSaveButton } from '../../components/ReportSaveButton';
import { fetchWarehouseReports, saveWarehouseReport } from '../../services/warehouseReports';
import { showSaveSuccess, showError, showWarning } from '../../utils/feedback';

interface Props {
  user: User;
}

type WarehouseFormData = {
  report_date: string;
  report_time: string;
  type: string;
  part_id: string;
  qty: string;
  unit_id: string;
  receiver_id: string;
  doc_ref: string;
};

const emptyWarehouseForm = (): WarehouseFormData => ({
  report_date: getShamsiDate(),
  report_time: getTime(),
  type: 'ENTRY',
  part_id: '',
  qty: '',
  unit_id: '',
  receiver_id: '',
  doc_ref: '',
});

export const WarehouseReport: React.FC<Props> = ({ user }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [filteredItems, setFilteredItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'LIST' | 'NEW'>('LIST');
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleBackToList = useCallback(() => {
    setEditingId(null);
    setView('LIST');
  }, []);
  useReportModuleLayoutBack(handleBackToList, view === 'LIST');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [personnelList, setPersonnelList] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  
  // Filters
  const [filterType, setFilterType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [formData, setFormData] = useState<WarehouseFormData>(emptyWarehouseForm);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    ensureDefaultReportTemplate('warehouse-report', 'قالب پیش فرض گزارش انبار');
    fetchReports();
    api.from('parts').select('id,name').order('name', { ascending: true }).then(({ data }) => setParts(data || []));
    fetchMasterData('personnel').then((d: any) => setPersonnelList(d || []));
    fetchMasterData('measurement_units').then((d: any) => setUnits(d || []));
  }, []);

  useEffect(() => {
    let res = items;
    if (filterType !== 'ALL') res = res.filter(i => i.type === filterType);
    if (fromDate) res = res.filter(i => i.report_date >= fromDate);
    if (toDate) res = res.filter(i => i.report_date <= toDate);
    setFilteredItems(res);
  }, [items, filterType, fromDate, toDate]);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const data = await fetchWarehouseReports();
      setItems(data);
    } catch (error) {
      console.error('Error fetching warehouse reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (ids: string[]) => {
    await api.from('warehouse_reports').delete().in('id', ids);
    setItems(prev => prev.filter(i => !ids.includes(i.id)));
    setSelectedIds([]);
  };

  const openEdit = (item: any) => {
    if (!item) return;
    const unitMatch = units.find((u: any) => u.id === item.unit || u.title === item.unit);
    const receiverMatch = personnelList.find((p: any) => p.full_name === item.receiver_name);
    setEditingId(item.id);
    setFormData({
      report_date: item.report_date || getShamsiDate(),
      report_time: item.report_time || getTime(),
      type: item.type || 'ENTRY',
      part_id: item.part_id || '',
      qty: item.qty != null ? String(item.qty) : '',
      unit_id: unitMatch?.id || '',
      receiver_id: receiverMatch?.id || '',
      doc_ref: item.doc_ref || '',
    });
    setView('NEW');
  };

  const openNew = () => {
    setEditingId(null);
    setFormData(emptyWarehouseForm());
    setView('NEW');
  };

  const filterContent = (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <label className="block text-xs font-bold text-gray-500 mb-1">نوع تراکنش</label>
        <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-800" value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="ALL">همه</option>
          <option value="ENTRY">ورود</option>
          <option value="EXIT">خروج</option>
        </select>
      </div>
      <div>
        <ShamsiDatePicker label="از تاریخ" value={fromDate} onChange={setFromDate} />
      </div>
      <div>
        <ShamsiDatePicker label="تا تاریخ" value={toDate} onChange={setToDate} />
      </div>
    </div>
  );

  const requestSubmit = () => {
    if (!formData.report_date || !formData.part_id || !String(formData.qty).trim()) {
      showWarning('تاریخ، کالا و تعداد الزامی است.');
      return;
    }
    if (!Number.isFinite(Number(formData.qty)) || Number(formData.qty) < 0) {
      showWarning('تعداد معتبر وارد کنید.');
      return;
    }
    setSubmitConfirmOpen(true);
  };

  const submitForm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const receiver = personnelList.find((p: any) => p.id === formData.receiver_id);
      const unitRow = units.find((u: any) => u.id === formData.unit_id);
      const tracking_code = await resolveReportTrackingCode(
        editingId,
        items,
        '/warehouse-report',
        formData.report_date
      );
      const payload = {
        tracking_code,
        report_date: formData.report_date,
        report_time: formData.report_time || null,
        type: formData.type,
        part_id: formData.part_id,
        qty: Number(formData.qty),
        unit: unitRow?.title || null,
        receiver_name: receiver?.full_name || null,
        doc_ref: formData.doc_ref || null,
        operator_id: user.id || null,
      };
      await saveWarehouseReport(payload, editingId);
      showSaveSuccess(editingId ? 'سند انبار بروزرسانی شد.' : 'سند انبار ثبت شد.');
      setEditingId(null);
      setFormData(emptyWarehouseForm());
      setSubmitConfirmOpen(false);
      await fetchReports();
      setView('LIST');
    } catch (error: any) {
      console.error('Warehouse report save failed:', error);
      showError(`خطا در ذخیره: ${error?.message || 'خطای ناشناخته'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (view === 'NEW') {
    return (
      <div className="w-full max-w-full p-6 bg-white dark:bg-gray-800 rounded-xl shadow space-y-4">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xl font-bold">{editingId ? 'ویرایش سند انبار' : 'ثبت سند انبار'}</h2>
          <button
            type="button"
            onClick={handleBackToList}
            className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ShamsiDatePicker label="تاریخ" value={formData.report_date} onChange={v => setFormData(prev => ({ ...prev, report_date: v }))} />
          <ClockTimePicker label="ساعت" value={formData.report_time} onChange={t => setFormData(prev => ({ ...prev, report_time: t }))} />
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">نوع سند</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.type} onChange={e => setFormData(prev => ({ ...prev, type: e.target.value }))}>
              <option value="ENTRY">ورود</option>
              <option value="EXIT">خروج</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">کالا *</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.part_id} onChange={e => setFormData(prev => ({ ...prev, part_id: e.target.value }))}>
              <option value="">انتخاب کالا...</option>
              {parts.map((part: any) => <option key={part.id} value={part.id}>{part.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">تعداد *</label>
            <input type="number" min="0" className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.qty} onChange={e => setFormData(prev => ({ ...prev, qty: e.target.value }))} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">واحد</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.unit_id} onChange={e => setFormData(prev => ({ ...prev, unit_id: e.target.value }))}>
              <option value="">انتخاب واحد...</option>
              {units.map((u: any) => <option key={u.id} value={u.id}>{u.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">تحویل‌گیرنده</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.receiver_id} onChange={e => setFormData(prev => ({ ...prev, receiver_id: e.target.value }))}>
              <option value="">انتخاب پرسنل...</option>
              {personnelList.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}{p.personnel_code ? ` (${p.personnel_code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-500 mb-1">شماره سند/حواله</label>
            <input className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.doc_ref} onChange={e => setFormData(prev => ({ ...prev, doc_ref: e.target.value }))} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ReportSaveButton onClick={requestSubmit} disabled={isSubmitting} loading={isSubmitting} />
        </div>
        <ReportSubmitConfirmModal
          isOpen={submitConfirmOpen}
          onClose={() => setSubmitConfirmOpen(false)}
          onConfirm={() => void submitForm()}
        />
      </div>
    );
  }

  const warehouseListColumns = [
    { header: 'کد گزارش', accessor: (i: any) => <span className="font-mono font-bold">{i.tracking_code}</span>, sortKey: 'tracking_code' },
    { header: 'تاریخ سند', accessor: (i: any) => i.report_date, sortKey: 'report_date' },
    { header: 'ساعت', accessor: (i: any) => i.report_time || '—', sortKey: 'report_time' },
    { header: 'تاریخ ثبت', accessor: (i: any) => formatRegisteredAt(i.created_at), sortKey: 'created_at' },
    { header: 'نوع', accessor: (i: any) => i.type === 'ENTRY' ? 'ورود' : 'خروج', sortKey: 'type' },
    { header: 'کالا', accessor: (i: any) => i.part_name, sortKey: 'part_name' },
    { header: 'تعداد', accessor: (i: any) => `${i.qty} ${i.unit || ''}`, sortKey: 'qty' },
    { header: 'تحویل گیرنده', accessor: (i: any) => i.receiver_name, sortKey: 'receiver_name' },
  ];

  return (
      <DataPage
        title="گزارشات انبار"
        icon={Warehouse}
        data={filteredItems}
        isLoading={loading}
        onAdd={openNew}
        onReload={fetchReports}
        onDelete={handleDelete}
        selectedIds={selectedIds}
        onSelect={setSelectedIds}
        filterContent={filterContent}
        onEdit={openEdit}
        onViewDetails={openEdit}
        onPrint={(item) => openReportTemplatePreview(navigate, 'warehouse-report', item)}
        exportName="WarehouseReports"
        columnVisibilityKey="report_list:warehouse-report"
        userId={user.id}
        columns={warehouseListColumns}
        defaultVisibleColumnKeys={defaultVisibleKeysFromColumns(warehouseListColumns)}
      />
  );
};

export default WarehouseReport;
