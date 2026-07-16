
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { HardHat, Plus, X, Mic } from 'lucide-react';
import { DataPage } from '../../components/DataPage';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { ClockTimePicker } from '../../components/ClockTimePicker';
import { openReportTemplatePreview } from '../../utils/reportTemplateNavigation';
import { defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { ensureDefaultReportTemplate } from '../../services/reportTemplates';
import { api } from '../../apiClient';
import { resolveReportTrackingCode, fetchMasterData } from '../../workflowStore';
import { useReportModuleLayoutBack } from '../../hooks/useReportModuleLayoutBack';
import { formatRegisteredAt, getShamsiDate, getTime } from '../../utils';
import { ReportSubmitConfirmModal } from '../../components/ReportSubmitConfirmModal';
import { showError, showWarning, showSaveSuccess, showInfo } from '../../utils/feedback';
import { ReportSaveButton } from '../../components/ReportSaveButton';

export const HSEReport: React.FC = () => {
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
  const [filterType, setFilterType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [personnelList, setPersonnelList] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [involvedRows, setInvolvedRows] = useState<string[]>(['']);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const [formData, setFormData] = useState({
    type: 'INCIDENT',
    date: '',
    time: '',
    location: '',
    description: '',
    involved_persons: '',
    corrective_action: '',
    status: 'OPEN',
  });
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  useEffect(() => {
    ensureDefaultReportTemplate('hse-report', 'قالب پیش فرض گزارش HSE');
    api
      .from('hse_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => setItems(data || []));
    fetchMasterData('personnel').then((d: any) => setPersonnelList(d || []));
    fetchMasterData('locations').then((d: any) => setLocations(d || []));
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    const { data } = await api
      .from('hse_reports')
      .select('*')
      .order('created_at', { ascending: false });
    setItems(data || []);
    setLoading(false);
  };

  useEffect(() => {
    let res = items;
    if (filterType !== 'ALL') res = res.filter(i => i.type === filterType);
    if (fromDate) res = res.filter(i => i.date >= fromDate);
    if (toDate) res = res.filter(i => i.date <= toDate);
    setFilteredItems(res);
  }, [items, filterType, fromDate, toDate]);

  const handleDelete = async (ids: string[]) => {
    const { error } = await api.from('hse_reports').delete().in('id', ids);
    if (error) {
      showError(`خطا در حذف: ${error.message}`);
      return;
    }
    setItems(prev => prev.filter(i => !ids.includes(i.id)));
    setSelectedIds([]);
  };

  const parseInvolvedIds = (raw: string): string[] => {
    const names = (raw || '')
      .split(/[،,]/)
      .map(s => s.trim())
      .filter(Boolean);
    const ids = [...new Set(names.map(name => personnelList.find((p: any) => p.full_name === name)?.id).filter(Boolean) as string[])];
    return ids.length ? ids : [''];
  };

  const involvedPersonNames = (ids: string[]) =>
    ids
      .map(id => personnelList.find((p: any) => p.id === id)?.full_name)
      .filter(Boolean)
      .join('، ');

  const updateInvolvedRow = (idx: number, personId: string) => {
    if (personId && involvedRows.some((id, i) => i !== idx && id === personId)) {
      showWarning('این پرسنل قبلاً انتخاب شده است.');
      return;
    }
    setInvolvedRows(prev => prev.map((r, i) => (i === idx ? personId : r)));
  };

  const openEdit = (item: any) => {
    if (!item) return;
    setEditingId(item.id);
    setInvolvedRows(parseInvolvedIds(item.involved_persons));
    setFormData({
      type: item.type || 'INCIDENT',
      date: item.date || getShamsiDate(),
      time: item.time || getTime(),
      location: item.location || '',
      description: item.description || '',
      involved_persons: item.involved_persons || '',
      corrective_action: item.corrective_action || '',
      status: item.status || 'OPEN',
    });
    setView('NEW');
  };

  const openNew = () => {
    setEditingId(null);
    setInvolvedRows(['']);
    setFormData({
      type: 'INCIDENT',
      date: getShamsiDate(),
      time: getTime(),
      location: '',
      description: '',
      involved_persons: '',
      corrective_action: '',
      status: 'OPEN',
    });
    setView('NEW');
  };

  const handleVoiceCorrectiveAction = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showInfo('مرورگر شما از قابلیت تبدیل گفتار به نوشتار پشتیبانی نمی‌کند.');
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = 'fa-IR';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setFormData(prev => ({
        ...prev,
        corrective_action: prev.corrective_action ? `${prev.corrective_action} ${transcript}` : transcript,
      }));
    };
    recognition.start();
  };

  const filterContent = (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <label className="block text-xs font-bold text-gray-500 mb-1">نوع رویداد</label>
        <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-800" value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="ALL">همه</option>
          <option value="INCIDENT">حادثه</option>
          <option value="NEAR_MISS">شبه حادثه</option>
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

  if (view === 'NEW') {
    const requestSubmit = () => {
      if (!formData.date || !formData.description.trim()) {
        showWarning('تاریخ و شرح رویداد الزامی است.');
        return;
      }
      const selectedIds = involvedRows.map(s => s.trim()).filter(Boolean);
      if (new Set(selectedIds).size !== selectedIds.length) {
        showWarning('افراد درگیر نباید تکراری باشند.');
        return;
      }
      setSubmitConfirmOpen(true);
    };

    const submitForm = async () => {
      const involvedText = involvedPersonNames(involvedRows);
      const tracking_code = await resolveReportTrackingCode(
        editingId,
        items,
        '/hse-report',
        formData.date
      );
      const payload = {
        tracking_code,
        ...formData,
        involved_persons: involvedText || null,
      };
      if (editingId) {
        const { error } = await api.from('hse_reports').update(payload).eq('id', editingId);
        if (error) {
          showError(`خطا در بروزرسانی: ${error.message}`);
          return;
        }
        showSaveSuccess('گزارش HSE بروزرسانی شد.');
      } else {
        const { error } = await api.from('hse_reports').insert([payload]);
        if (error) {
          showError(`خطا در ثبت: ${error.message}`);
          return;
        }
        showSaveSuccess('گزارش HSE ثبت شد.');
      }
      setEditingId(null);
      setSubmitConfirmOpen(false);
      await fetchReports();
      setView('LIST');
    };

    return (
      <div className="w-full max-w-full p-6 bg-white dark:bg-gray-800 rounded-xl shadow space-y-4">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xl font-bold">{editingId ? 'ویرایش گزارش ایمنی و بهداشت' : 'ثبت گزارش ایمنی و بهداشت'}</h2>
          <button
            type="button"
            onClick={handleBackToList}
            className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">نوع رویداد</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.type} onChange={e => setFormData(prev => ({ ...prev, type: e.target.value }))}>
              <option value="INCIDENT">حادثه</option>
              <option value="NEAR_MISS">شبه حادثه</option>
            </select>
          </div>
          <ShamsiDatePicker label="تاریخ رویداد" value={formData.date} onChange={v => setFormData(prev => ({ ...prev, date: v }))} />
          <ClockTimePicker label="ساعت رویداد" value={formData.time} onChange={t => setFormData(prev => ({ ...prev, time: t }))} />
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">محل رخداد</label>
            <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" value={formData.location} onChange={e => setFormData(prev => ({ ...prev, location: e.target.value }))}>
              <option value="">انتخاب محل استقرار...</option>
              {locations.map((loc: any) => (
                <option key={loc.id} value={loc.name}>{loc.name}</option>
              ))}
            </select>
          </div>
          <textarea className="md:col-span-2 w-full p-2 border rounded-lg bg-white dark:bg-gray-700 min-h-[90px]" placeholder="شرح رویداد *" value={formData.description} onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))} />
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-gray-500">افراد درگیر</label>
              <button
                type="button"
                onClick={() => setInvolvedRows(prev => [...prev, ''])}
                className="flex items-center gap-1 text-xs bg-primary/10 text-primary px-2 py-1 rounded-lg hover:bg-primary/20"
              >
                <Plus className="w-3.5 h-3.5" /> افزودن نفر
              </button>
            </div>
            <div className="space-y-2">
              {involvedRows.map((row, idx) => {
                const takenElsewhere = new Set(involvedRows.filter((id, i) => i !== idx && id));
                return (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
                    value={row}
                    onChange={e => updateInvolvedRow(idx, e.target.value)}
                  >
                    <option value="">انتخاب پرسنل...</option>
                    {personnelList.map((p: any) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={takenElsewhere.has(p.id) && row !== p.id}
                      >
                        {p.full_name}{p.personnel_code ? ` (${p.personnel_code})` : ''}
                      </option>
                    ))}
                  </select>
                  {involvedRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setInvolvedRows(prev => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                      aria-label="حذف نفر"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
              })}
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-500 mb-1">اقدام اصلاحی</label>
            <div className="relative">
              <textarea
                className="w-full p-2 pl-11 border rounded-lg bg-white dark:bg-gray-700 min-h-[90px]"
                placeholder="اقدام اصلاحی (قابلیت تایپ صوتی)"
                value={formData.corrective_action}
                onChange={e => setFormData(prev => ({ ...prev, corrective_action: e.target.value }))}
              />
              <button
                type="button"
                onClick={handleVoiceCorrectiveAction}
                className={`absolute left-2 bottom-2 p-2 rounded-full transition ${isListening ? 'bg-red-100 text-red-600 animate-pulse' : 'text-gray-400 hover:text-primary'}`}
                aria-label="تایپ صوتی"
                title="تایپ صوتی"
              >
                <Mic className="w-5 h-5" />
              </button>
            </div>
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

  const hseListColumns = [
    { header: 'کد گزارش', accessor: (i: any) => <span className="font-mono font-bold">{i.tracking_code}</span>, sortKey: 'tracking_code' },
    { header: 'تاریخ رویداد', accessor: (i: any) => i.date, sortKey: 'date' },
    { header: 'تاریخ ثبت', accessor: (i: any) => formatRegisteredAt(i.created_at), sortKey: 'created_at' },
    { header: 'نوع', accessor: (i: any) => i.type, sortKey: 'type' },
    { header: 'شرح', accessor: (i: any) => i.description, sortKey: 'description' },
  ];

  return (
      <DataPage
        title="گزارشات ایمنی و بهداشت (HSE)"
        icon={HardHat}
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
        onPrint={(item) => openReportTemplatePreview(navigate, 'hse-report', item)}
        exportName="HSEReports"
        columnVisibilityKey="report_list:hse-report"
        columns={hseListColumns}
        defaultVisibleColumnKeys={defaultVisibleKeysFromColumns(hseListColumns)}
      />
  );
};

export default HSEReport;