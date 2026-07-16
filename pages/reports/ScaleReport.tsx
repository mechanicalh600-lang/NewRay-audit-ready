
import React, { useCallback, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User } from '../../types';
import { Scale, X } from 'lucide-react';
import { DataPage } from '../../components/DataPage';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { ClockTimePicker } from '../../components/ClockTimePicker';
import { IranianPlateInput } from '../../components/IranianPlateInput';
import { api } from '../../apiClient';
import { exportToExcel } from '../../utils/excelExport';
import { openReportTemplatePreview } from '../../utils/reportTemplateNavigation';
import { defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { ensureDefaultReportTemplate } from '../../services/reportTemplates';
import { resolveReportTrackingCode } from '../../workflowStore';
import { showError, showWarning, showSaveSuccess } from '../../utils/feedback';
import { useReportModuleLayoutBack } from '../../hooks/useReportModuleLayoutBack';
import { formatRegisteredAt, getShamsiDate, getTime } from '../../utils';
import { formatIranianPlate, IranianPlateParts, isCompleteIranianPlateParts, isValidIranianPlate, parseIranianPlate } from '../../utils/iranianPlate';
import { ReportSubmitConfirmModal } from '../../components/ReportSubmitConfirmModal';
import { ReportSaveButton } from '../../components/ReportSaveButton';

interface Props {
  user: User;
}

type ScaleFormData = {
  report_date: string;
  report_time: string;
  truck_no: string;
  driver_name: string;
  material: string;
  gross_weight: string;
  tare_weight: string;
  net_weight: string;
  origin: string;
  destination: string;
};

const emptyScaleForm = (): ScaleFormData => ({
  report_date: getShamsiDate(),
  report_time: getTime(),
  truck_no: '',
  driver_name: '',
  material: '',
  gross_weight: '',
  tare_weight: '',
  net_weight: '',
  origin: '',
  destination: '',
});

const emptyPlateParts = (): IranianPlateParts => ({ part1: '', letter: 'ع', part2: '', province: '' });

export const ScaleReport: React.FC<Props> = ({ user }) => {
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
  const [filterMaterial, setFilterMaterial] = useState('ALL');
  const [formData, setFormData] = useState<ScaleFormData>(emptyScaleForm);
  const [plateParts, setPlateParts] = useState<IranianPlateParts>(emptyPlateParts);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  useEffect(() => {
    ensureDefaultReportTemplate('scale-report', 'قالب پیش فرض گزارش باسکول');
    fetchReports();
  }, []);

  useEffect(() => {
    let res = items;
    if (filterMaterial !== 'ALL') {
      res = res.filter(i => i.material === filterMaterial);
    }
    setFilteredItems(res);
  }, [items, filterMaterial]);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const { data, error } = await api
        .from('scale_reports')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setItems(data);
    } catch (error) {
      console.error('Error fetching scale reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (ids: string[]) => {
    try {
      const { error } = await api.from('scale_reports').delete().in('id', ids);
      if (error) throw error;
      setItems(prev => prev.filter(i => !ids.includes(i.id)));
      setSelectedIds([]);
    } catch (error) {
      console.error('Error deleting scale reports:', error);
      showError('خطا در حذف اطلاعات');
    }
  };

  const handleExport = async () => {
    const dataToExport = selectedIds.length > 0 
      ? filteredItems.filter(i => selectedIds.includes(i.id))
      : filteredItems;
    await exportToExcel(dataToExport, 'scale_reports', 'ScaleReports');
  };

  const openEdit = (item: any) => {
    if (!item) return;
    setEditingId(item.id);
    setPlateParts(parseIranianPlate(item.truck_no || ''));
    setFormData({
      report_date: item.report_date || getShamsiDate(),
      report_time: item.report_time || getTime(),
      truck_no: item.truck_no || '',
      driver_name: item.driver_name || '',
      material: item.material || '',
      gross_weight: item.gross_weight != null ? String(item.gross_weight) : '',
      tare_weight: item.tare_weight != null ? String(item.tare_weight) : '',
      net_weight: item.net_weight != null ? String(item.net_weight) : '',
      origin: item.origin || '',
      destination: item.destination || '',
    });
    setView('NEW');
  };

  const openNew = () => {
    setEditingId(null);
    setFormData(emptyScaleForm());
    setPlateParts(emptyPlateParts());
    setView('NEW');
  };

  const filterContent = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-bold text-gray-500 mb-1">نوع محموله</label>
        <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-800" value={filterMaterial} onChange={e => setFilterMaterial(e.target.value)}>
          <option value="ALL">همه</option>
          <option>کنسانتره سنگ آهن</option>
          <option>سنگ آهن دانه بندی</option>
          <option>گندله</option>
        </select>
      </div>
    </div>
  );

  if (view === 'NEW') {
    const requestSubmit = () => {
      const truckNo = formatIranianPlate(plateParts) || formData.truck_no.trim();
      if (!formData.report_date || !formData.report_time || !formData.material.trim()) {
        showWarning('تاریخ، ساعت و نوع محموله الزامی است.');
        return;
      }
      if (!isCompleteIranianPlateParts(plateParts) || !isValidIranianPlate(truckNo)) {
        showWarning('پلاک خودرو را به فرمت پلاک ملی ایران وارد کنید؛ مثال: 12ط381 - ایران 18');
        return;
      }
      setSubmitConfirmOpen(true);
    };

    const submitForm = async () => {
      const truckNo = formatIranianPlate(plateParts) || formData.truck_no.trim();
      try {
        const gross = Number(formData.gross_weight || 0);
        const tare = Number(formData.tare_weight || 0);
        const net = formData.net_weight ? Number(formData.net_weight) : Math.max(0, gross - tare);
        const tracking_code = await resolveReportTrackingCode(
          editingId,
          items,
          '/scale-report',
          formData.report_date
        );
        const payload = {
          tracking_code,
          report_date: formData.report_date,
          report_time: formData.report_time,
          truck_no: truckNo,
          driver_name: formData.driver_name || null,
          material: formData.material,
          gross_weight: gross || null,
          tare_weight: tare || null,
          net_weight: net || null,
          origin: formData.origin || null,
          destination: formData.destination || null,
          operator_id: user.id || null,
          operator_name: user.fullName || null,
        };
        if (editingId) {
          const { error } = await api.from('scale_reports').update(payload).eq('id', editingId);
          if (error) throw error;
          showSaveSuccess('رکورد باسکول بروزرسانی شد.');
        } else {
          const { error } = await api.from('scale_reports').insert([payload]);
          if (error) throw error;
          showSaveSuccess('رکورد باسکول ثبت شد.');
        }
        setFormData(emptyScaleForm());
        setPlateParts(emptyPlateParts());
        setEditingId(null);
        setSubmitConfirmOpen(false);
        await fetchReports();
        setView('LIST');
      } catch (error: any) {
        console.error('Scale report save failed:', error);
        showError(`خطا در ذخیره: ${error?.message || 'خطای ناشناخته'}`);
      }
    };

    return (
      <div className="w-full max-w-full p-6 bg-white dark:bg-gray-800 rounded-xl shadow space-y-4">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xl font-bold">{editingId ? 'ویرایش توزین' : 'ثبت توزین جدید'}</h2>
          <button
            type="button"
            onClick={handleBackToList}
            className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ShamsiDatePicker
            label="تاریخ توزین"
            value={formData.report_date}
            onChange={(d) => setFormData((prev) => ({ ...prev, report_date: d }))}
            disableFuture
          />
          <ClockTimePicker
            label="ساعت توزین"
            value={formData.report_time}
            onChange={(t) => setFormData((prev) => ({ ...prev, report_time: t }))}
          />
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">ثبت‌کننده</label>
            <input
              readOnly
              className="w-full p-2 border rounded-lg bg-gray-100 dark:bg-gray-600 cursor-not-allowed"
              value={user.fullName}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">نام راننده</label>
            <input
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.driver_name}
              onChange={(e) => setFormData((prev) => ({ ...prev, driver_name: e.target.value }))}
            />
          </div>
          <div>
            <IranianPlateInput
              label="پلاک خودرو *"
              styled
              plateVariant="public"
              defaultLetter="ع"
              value={formData.truck_no}
              onChange={(v) => setFormData((prev) => ({ ...prev, truck_no: v }))}
              onPartsChange={setPlateParts}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">نوع محموله *</label>
            <input
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.material}
              onChange={(e) => setFormData((prev) => ({ ...prev, material: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">وزن ناخالص (تن)</label>
            <input
              type="number"
              min="0"
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.gross_weight}
              onChange={(e) => setFormData((prev) => ({ ...prev, gross_weight: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">وزن خالی (تن)</label>
            <input
              type="number"
              min="0"
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.tare_weight}
              onChange={(e) => setFormData((prev) => ({ ...prev, tare_weight: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">وزن خالص (تن)</label>
            <input
              type="number"
              min="0"
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.net_weight}
              onChange={(e) => setFormData((prev) => ({ ...prev, net_weight: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">مبدا</label>
            <input
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.origin}
              onChange={(e) => setFormData((prev) => ({ ...prev, origin: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">مقصد</label>
            <input
              className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
              value={formData.destination}
              onChange={(e) => setFormData((prev) => ({ ...prev, destination: e.target.value }))}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ReportSaveButton onClick={requestSubmit} />
        </div>
        <ReportSubmitConfirmModal
          isOpen={submitConfirmOpen}
          onClose={() => setSubmitConfirmOpen(false)}
          onConfirm={() => void submitForm()}
        />
      </div>
    );
  }

  const scaleListColumns = [
    { header: 'کد گزارش', accessor: (i: any) => <span className="font-mono font-bold">{i.tracking_code}</span>, sortKey: 'tracking_code' },
    { header: 'تاریخ توزین', accessor: (i: any) => i.report_date, sortKey: 'report_date' },
    { header: 'ساعت', accessor: (i: any) => i.report_time || '—', sortKey: 'report_time' },
    { header: 'تاریخ ثبت', accessor: (i: any) => formatRegisteredAt(i.created_at), sortKey: 'created_at' },
    { header: 'ثبت‌کننده', accessor: (i: any) => i.operator_name || '—', sortKey: 'operator_name' },
    { header: 'محموله', accessor: (i: any) => i.material, sortKey: 'material' },
    { header: 'پلاک خودرو', accessor: (i: any) => i.truck_no, sortKey: 'truck_no' },
    { header: 'وزن خالص', accessor: (i: any) => i.net_weight, sortKey: 'net_weight' },
    { header: 'مبدا/مقصد', accessor: (i: any) => `${i.origin || '-'} / ${i.destination || '-'}`, sortKey: 'origin' },
  ];

  return (
    <DataPage
        title="گزارشات باسکول"
        icon={Scale}
        data={filteredItems}
        isLoading={loading}
        columns={scaleListColumns}
        defaultVisibleColumnKeys={defaultVisibleKeysFromColumns(scaleListColumns)}
        selectedIds={selectedIds}
        onSelect={setSelectedIds}
        filterContent={filterContent}
        onAdd={openNew}
        onReload={fetchReports}
        onDelete={handleDelete}
        onEdit={openEdit}
        onViewDetails={openEdit}
        onPrint={(item) => openReportTemplatePreview(navigate, 'scale-report', item)}
        onExport={handleExport}
        exportName="ScaleReports"
        columnVisibilityKey="report_list:scale-report"
        userId={user.id}
    />
  );
};

export default ScaleReport;
