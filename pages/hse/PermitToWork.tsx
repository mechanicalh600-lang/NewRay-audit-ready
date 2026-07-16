
import React, { useState, useEffect } from 'react';
import { User } from '../../types';
import { ShieldCheck, Flame, FileSignature, AlertTriangle, CheckSquare, X } from 'lucide-react';
import { DataPage } from '../../components/DataPage';
import { api } from '../../apiClient';
import { fetchMasterData, fetchNextTrackingCode } from '../../workflowStore';
import { ClockTimePicker } from '../../components/ClockTimePicker';
import { appendCreatedAtColumn, defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { showSaveSuccess, showError, showInfo } from '../../utils/feedback';

export const PermitToWork: React.FC<{ user: User }> = ({ user }) => {
  const [permits, setPermits] = useState<any[]>([]);
  const [filteredPermits, setFilteredPermits] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const [newPermit, setNewPermit] = useState({
      type: 'HOT_WORK', equipmentId: '', hazards: [] as string[], precautions: [] as string[], startTime: '', endTime: ''
  });
  const HAZARDS = ['گازهای قابل اشتعال', 'خطر برق‌گرفتگی', 'سقوط از ارتفاع', 'کمبود اکسیژن', 'مواد شیمیایی'];
  const PRECAUTIONS = ['ایزولاسیون الکتریکی', 'تهویه مناسب', 'استفاده از کمربند ایمنی', 'حضور نفر کمکی', 'کپسول آتش‌نشانی'];

  const toggleItem = (arr: string[], item: string, setter: (v: string[]) => void) => {
      setter(arr.includes(item) ? arr.filter(i => i !== item) : [...arr, item]);
  };

  useEffect(() => {
      fetchPermits();
      fetchMasterData('equipment').then(setEquipmentList);
  }, []);

  useEffect(() => {
      let res = permits;
      if (filterType !== 'ALL') res = res.filter(p => p.permit_type === filterType);
      if (filterStatus !== 'ALL') res = res.filter(p => p.status === filterStatus);
      setFilteredPermits(res);
  }, [permits, filterType, filterStatus]);

  const fetchPermits = async () => {
      setLoading(true);
      const { data } = await api.from('work_permits').select('*, equipment(name)').order('created_at', { ascending: false });
      if (data) { setPermits(data); setFilteredPermits(data); }
      setLoading(false);
  };

  const handleDelete = async (ids: string[]) => {
      showInfo("حذف مجوز (شبیه‌سازی)");
      setPermits(prev => prev.filter(i => !ids.includes(i.id)));
  };

  const openEdit = (item: any) => {
    if (!item) return;
    setEditingId(item.id);
    setNewPermit({
      type: item.permit_type || 'HOT_WORK',
      equipmentId: item.equipment_id || '',
      hazards: Array.isArray(item.hazards) ? item.hazards : [],
      precautions: Array.isArray(item.precautions) ? item.precautions : [],
      startTime: item.start_time || '',
      endTime: item.end_time || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
          const payload = {
              permit_type: newPermit.type,
              equipment_id: newPermit.equipmentId,
              hazards: newPermit.hazards,
              precautions: newPermit.precautions,
              start_time: newPermit.startTime,
              end_time: newPermit.endTime,
          };
          if (editingId) {
            const { error } = await api.from('work_permits').update(payload).eq('id', editingId);
            if (error) throw error;
            showSaveSuccess('مجوز بروزرسانی شد.');
          } else {
            const code = await fetchNextTrackingCode('PTW');
            const { error } = await api.from('work_permits').insert({
              ...payload,
              tracking_code: code,
              requester_id: user.id,
              status: 'PENDING',
            });
            if (error) throw error;
            showSaveSuccess(`مجوز کار با شماره ${code} صادر شد.`);
          }
          setIsModalOpen(false);
          setEditingId(null);
          setNewPermit({ type: 'HOT_WORK', equipmentId: '', hazards: [], precautions: [], startTime: '', endTime: '' });
          fetchPermits();
      } catch (e: any) { showError('خطا: ' + (e?.message || 'خطا در صدور مجوز')); }
  };

  const getPermitLabel = (type: string) => {
      switch(type) {
          case 'HOT_WORK': return { label: 'کار گرم', color: 'text-red-600 bg-red-50 border-red-100', icon: Flame };
          case 'COLD_WORK': return { label: 'کار سرد', color: 'text-blue-600 bg-blue-50 border-blue-100', icon: FileSignature };
          case 'HEIGHT': return { label: 'کار در ارتفاع', color: 'text-orange-600 bg-orange-50 border-orange-100', icon: AlertTriangle };
          default: return { label: type, color: 'text-gray-600 bg-gray-50 border-gray-200', icon: ShieldCheck };
      }
  };

  const columns = appendCreatedAtColumn([
      { header: 'شماره مجوز', accessor: (p: any) => <span className="font-mono font-bold">{p.tracking_code}</span>, sortKey: 'tracking_code' },
      { header: 'نوع مجوز', accessor: (p: any) => { const i = getPermitLabel(p.permit_type); const Icon=i.icon; return <span className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold w-fit border ${i.color}`}><Icon className="w-3 h-3"/> {i.label}</span>; }, sortKey: 'permit_type' },
      { header: 'تجهیز', accessor: (p: any) => p.equipment?.name || '---', sortKey: 'equipment_id' },
      { header: 'زمان شروع', accessor: (p: any) => p.start_time, sortKey: 'start_time' },
      { header: 'زمان پایان', accessor: (p: any) => p.end_time, sortKey: 'end_time' },
      { header: 'وضعیت', accessor: (p: any) => p.status, sortKey: 'status' },
  ]);

  const filterContent = (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">نوع مجوز</label>
              <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-800" value={filterType} onChange={e => setFilterType(e.target.value)}>
                  <option value="ALL">همه</option>
                  <option value="HOT_WORK">کار گرم</option>
                  <option value="COLD_WORK">کار سرد</option>
              </select>
          </div>
          <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">وضعیت</label>
              <select className="w-full p-2 border rounded-lg bg-white dark:bg-gray-800" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                  <option value="ALL">همه</option>
                  <option value="PENDING">در انتظار</option>
                  <option value="APPROVED">تایید شده</option>
              </select>
          </div>
      </div>
  );

  return (
    <>
      <DataPage
        title="مجوزهای کار (PTW)"
        icon={ShieldCheck}
        data={filteredPermits}
        isLoading={loading}
        columns={columns}
        columnVisibilityKey="permits_list"
        defaultVisibleColumnKeys={defaultVisibleKeysFromColumns(columns)}
        onAdd={() => { setEditingId(null); setNewPermit({ type: 'HOT_WORK', equipmentId: '', hazards: [], precautions: [], startTime: '', endTime: '' }); setIsModalOpen(true); }}
        onReload={fetchPermits}
        onDelete={handleDelete}
        selectedIds={selectedIds}
        onSelect={setSelectedIds}
        onEdit={openEdit}
        onViewDetails={openEdit}
        filterContent={filterContent}
        exportName="Permits"
      />
      
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
               <form onSubmit={handleSave} className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl p-6 space-y-6 max-h-[90vh] overflow-y-auto animate-scaleIn">
                  <div className="flex justify-between items-center border-b dark:border-gray-700 pb-4">
                      <h3 className="font-bold text-lg flex items-center gap-2 text-gray-800 dark:text-white"><ShieldCheck className="w-6 h-6 text-green-600"/> صدور پرمیت جدید</h3>
                      <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full"><X className="w-5 h-5"/></button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                          <label className="block text-sm mb-1 font-medium text-gray-700 dark:text-gray-300">نوع مجوز</label>
                          <select className="w-full p-2.5 border rounded-xl dark:bg-gray-700 outline-none focus:ring-2 focus:ring-primary" value={newPermit.type} onChange={e => setNewPermit({...newPermit, type: e.target.value})}>
                              <option value="HOT_WORK">کار گرم (برشکاری/جوشکاری)</option>
                              <option value="COLD_WORK">کار سرد (تعمیرات عمومی)</option>
                              <option value="HEIGHT">کار در ارتفاع</option>
                              <option value="CONFINED_SPACE">فضای بسته</option>
                              <option value="ELECTRICAL">کار روی برق (ایزولاسیون)</option>
                          </select>
                      </div>
                      <div>
                          <label className="block text-sm mb-1 font-medium text-gray-700 dark:text-gray-300">تجهیز / محل کار</label>
                          <select className="w-full p-2.5 border rounded-xl dark:bg-gray-700 outline-none focus:ring-2 focus:ring-primary" value={newPermit.equipmentId} onChange={e => setNewPermit({...newPermit, equipmentId: e.target.value})}>
                              <option value="">انتخاب تجهیز...</option>
                              {equipmentList.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                          </select>
                      </div>
                      <div>
                          <ClockTimePicker label="ساعت شروع" value={newPermit.startTime} onChange={t => setNewPermit({...newPermit, startTime: t})} />
                      </div>
                      <div>
                          <ClockTimePicker label="ساعت پایان" value={newPermit.endTime} onChange={t => setNewPermit({...newPermit, endTime: t})} />
                      </div>
                  </div>

                  <div className="bg-red-50 dark:bg-red-900/10 p-4 rounded-xl border border-red-100 dark:border-red-900">
                      <h4 className="font-bold text-red-700 dark:text-red-400 mb-3 text-sm flex items-center gap-2"><Flame className="w-4 h-4"/> خطرات شناسایی شده</h4>
                      <div className="grid grid-cols-2 gap-2">
                          {HAZARDS.map(h => (
                              <label key={h} className="flex items-center gap-2 text-xs font-medium cursor-pointer hover:bg-white/50 dark:hover:bg-white/10 p-2 rounded transition">
                                  <input type="checkbox" className="accent-red-600 w-4 h-4" checked={newPermit.hazards.includes(h)} onChange={() => toggleItem(newPermit.hazards, h, (v) => setNewPermit({...newPermit, hazards: v}))} />
                                  {h}
                              </label>
                          ))}
                      </div>
                  </div>

                  <div className="bg-green-50 dark:bg-green-900/10 p-4 rounded-xl border border-green-100 dark:border-green-900">
                      <h4 className="font-bold text-green-700 dark:text-green-400 mb-3 text-sm flex items-center gap-2"><CheckSquare className="w-4 h-4"/> اقدامات احتیاطی الزامی</h4>
                      <div className="grid grid-cols-2 gap-2">
                          {PRECAUTIONS.map(p => (
                              <label key={p} className="flex items-center gap-2 text-xs font-medium cursor-pointer hover:bg-white/50 dark:hover:bg-white/10 p-2 rounded transition">
                                  <input type="checkbox" className="accent-green-600 w-4 h-4" checked={newPermit.precautions.includes(p)} onChange={() => toggleItem(newPermit.precautions, p, (v) => setNewPermit({...newPermit, precautions: v}))} />
                                  {p}
                              </label>
                          ))}
                      </div>
                  </div>

                  <div className="pt-4 border-t dark:border-gray-700 flex justify-end gap-3">
                      <button type="button" onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 border rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition">انصراف</button>
                      <button type="submit" className="px-6 py-2.5 bg-primary text-white rounded-xl shadow hover:bg-red-800 transition">صدور مجوز</button>
                  </div>
              </form>
          </div>
      )}
    </>
  );
};

export default PermitToWork;
