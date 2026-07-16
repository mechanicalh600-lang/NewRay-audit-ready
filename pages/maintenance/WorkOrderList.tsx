
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { CartableItem, UserRole } from '../../types';
import { Wrench, Printer, X, Loader2 } from 'lucide-react';
import { WorkOrders, normalizeWorkOrderInitialData } from './WorkOrders';
import { useNavigate, useLocation } from 'react-router-dom';
import { api } from '../../apiClient';
import { DataPage } from '../../components/DataPage';
import { ShamsiDatePicker } from '../../components/ShamsiDatePicker';
import { useServerTable, ServerFilter } from '../../hooks/useServerTable';
import { appendCreatedAtColumn, defaultVisibleKeysFromColumns } from '../../utils/columnVisibility';
import { showInfo } from '../../utils/feedback';

const WORK_ORDER_SELECT =
  'id,tracking_code,equipment_name,local_name,equipment_code,failure_description,requester_id,requester_name,request_date,request_time,work_category,status,created_at';

const WORK_ORDER_DEFAULT_SORT = { key: 'created_at', direction: 'desc' as const };

// نگاشت ردیف DB به CartableItem (برای جدول و مودال جزئیات)
function mapRow(row: any): CartableItem & { created_at?: string } {
  return {
    id: row.id,
    trackingCode: row.tracking_code,
    title: `درخواست کار ${row.equipment_name || row.local_name || ''}`,
    description: row.failure_description,
    status: row.status === 'FINISHED' ? 'DONE' : 'PENDING',
    createdAt: row.request_date || '',
    created_at: row.created_at,
    updatedAt: row.request_date,
    module: 'WORK_ORDER',
    workflowId: 'legacy-db',
    currentStepId: 'legacy-step',
    initiatorId: row.requester_id,
    assigneeRole: UserRole.ADMIN,
    data: {
      ...normalizeWorkOrderInitialData(row),
      status: row.status,
    },
  } as CartableItem;
}

export const WorkOrderList: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedItem, setSelectedItem] = useState<CartableItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Handle URL Params
  useEffect(() => {
      const params = new URLSearchParams(location.search);
      const statusParam = params.get('status');
      
      if (statusParam === 'OPEN') {
          setStatusFilter('OPEN'); 
      } else if (statusParam === 'FINISHED') {
          setStatusFilter('FINISHED');
      } else if (statusParam) {
          setStatusFilter(statusParam);
      }
  }, [location.search]);

  // فیلترهای ثابت سمت‌سرور (وضعیت + بازهٔ تاریخ روی request_date)
  const baseFilters = useMemo<ServerFilter[]>(() => {
    const f: ServerFilter[] = [];
    if (statusFilter === 'OPEN') f.push({ column: 'status', op: 'neq', value: 'FINISHED' });
    else if (statusFilter !== 'ALL') f.push({ column: 'status', op: 'eq', value: statusFilter });
    if (dateFrom) f.push({ column: 'request_date', op: 'gte', value: dateFrom });
    if (dateTo) f.push({ column: 'request_date', op: 'lte', value: dateTo });
    return f;
  }, [statusFilter, dateFrom, dateTo]);

  const tableState = useServerTable<any>({
    table: 'work_orders',
    select: WORK_ORDER_SELECT,
    searchColumns: ['tracking_code', 'equipment_name', 'local_name', 'equipment_code', 'failure_description', 'requester_name', 'work_category'],
    initialSort: WORK_ORDER_DEFAULT_SORT,
    initialPageSize: 10,
    baseFilters,
  });

  const filteredItems = useMemo(() => tableState.rows.map(mapRow), [tableState.rows]);
  const loading = tableState.loading;

  const handleDelete = async (ids: string[]) => {
      await api.from('work_orders').delete().in('id', ids);
      setSelectedIds([]);
      tableState.reload();
  };

  const getStatusLabel = (item: CartableItem) => {
    const dbStatus = item.data?.status || (item as any).status;
    if (dbStatus === 'REQUEST') return 'درخواست جدید';
    if (dbStatus === 'IN_PROGRESS') return 'در حال انجام';
    if (dbStatus === 'VERIFICATION') return 'منتظر تایید';
    if (dbStatus === 'FINISHED') return 'پایان یافته';
    return 'نامشخص';
  };

  const getCategoryLabel = (cat: string) => {
      switch(cat) {
          case 'MECHANICAL': return 'مکانیک';
          case 'ELECTRICAL': return 'برق';
          case 'INSTRUMENTATION': return 'ابزار دقیق';
          case 'FACILITIES': return 'تأسیسات';
          default: return cat || '-';
      }
  }

  const getStatusBadge = (item: CartableItem) => {
    const label = getStatusLabel(item);
    let colorClass = 'bg-gray-100 text-gray-600';
    if (label.includes('درخواست')) colorClass = 'bg-blue-100 text-blue-700';
    else if (label.includes('انجام')) colorClass = 'bg-orange-100 text-orange-700';
    else if (label.includes('تایید')) colorClass = 'bg-purple-100 text-purple-700';
    else if (label.includes('پایان')) colorClass = 'bg-green-100 text-green-700';
    return <span className={`px-2 py-1 rounded-full text-xs font-bold ${colorClass}`}>{label}</span>;
  };

  const filterContent = (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">وضعیت</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full p-2.5 border rounded-lg bg-white dark:bg-gray-800">
                  <option value="ALL">همه وضعیت‌ها</option>
                  <option value="OPEN">باز (جاری)</option>
                  <option value="REQUEST">درخواست جدید</option>
                  <option value="IN_PROGRESS">در حال انجام</option>
                  <option value="VERIFICATION">منتظر تایید</option>
                  <option value="FINISHED">پایان یافته</option>
              </select>
          </div>
          <div>
              <ShamsiDatePicker label="از تاریخ" value={dateFrom} onChange={setDateFrom} />
          </div>
           <div>
              <ShamsiDatePicker label="تا تاریخ" value={dateTo} onChange={setDateTo} />
          </div>
      </div>
  );

  const columns = appendCreatedAtColumn([
      { header: 'کد پیگیری', accessor: (i: any) => <span className="font-mono font-bold">{i.trackingCode}</span>, sortKey: 'tracking_code' },
      { header: 'کد تجهیز', accessor: (i: any) => <span className="font-mono text-sm">{i.data?.equipCode || '-'}</span>, sortKey: 'equipment_code' },
      { header: 'نام تجهیز', accessor: (i: any) => i.data?.equipLocalName || '-', sortKey: 'local_name' },
      { header: 'شرح', accessor: (i: any) => <span className="truncate max-w-[200px] block">{i.data?.failureDesc || i.title}</span>, sortKey: 'failure_description' },
      { header: 'دیسیپلین', accessor: (i: any) => getCategoryLabel(i.data?.workCategory), sortKey: 'work_category' },
      { header: 'درخواست کننده', accessor: (i: any) => i.data?.requester || 'ناشناس', sortKey: 'requester_name' },
      { header: 'تاریخ درخواست', accessor: (i: any) => <span className="font-mono text-xs">{i.data?.reportDate || i.createdAt || '-'}</span>, sortKey: 'request_date' },
      { header: 'وضعیت', accessor: (i: any) => getStatusBadge(i), sortKey: 'status' },
  ]);
  const defaultVisibleColumnKeys = defaultVisibleKeysFromColumns(columns);

  const openWorkOrderDetail = useCallback(async (item: CartableItem) => {
    setSelectedItem(item);
    setDetailLoading(true);
    try {
      const { data, error } = await api.from('work_orders').select('*').eq('id', item.id).single();
      if (error) throw error;
      if (data) {
        const formData = normalizeWorkOrderInitialData(data);
        setSelectedItem({
          ...item,
          trackingCode: data.tracking_code || item.trackingCode,
          title: `درخواست کار ${data.equipment_name || data.local_name || ''}`,
          data: {
            ...formData,
            status: data.status,
            labor: data.labor_details || [],
            labor_details: data.labor_details || [],
            parts: data.used_parts || [],
            used_parts: data.used_parts || [],
            docs: data.attachments || [],
            attachments: data.attachments || [],
          },
        });
      }
    } catch (err) {
      console.error('Failed to load work order detail:', err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  return (
    <>
      <DataPage
        title="مدیریت دستور کارها"
        icon={Wrench}
        data={filteredItems}
        isLoading={loading}
        columns={columns}
        columnVisibilityKey="work_orders_list"
        defaultVisibleColumnKeys={defaultVisibleColumnKeys}
        onAdd={() => navigate('/work-orders/new')}
        onReload={tableState.reload}
        onDelete={handleDelete}
        selectedIds={selectedIds}
        onSelect={setSelectedIds}
        filterContent={filterContent}
        onViewDetails={openWorkOrderDetail}
        onEdit={openWorkOrderDetail}
        exportName="WorkOrders"
        serverError={tableState.error}
        extraActions={selectedIds.length === 1 && (
            <button onClick={() => showInfo('مشاهده PDF')} className="p-2.5 bg-purple-50 text-purple-600 rounded-xl hover:bg-purple-100 transition" title="چاپ">
                <Printer className="w-5 h-5" />
            </button>
        )}
      />

      {selectedItem && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[100] flex items-stretch sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-sm md:left-0 md:right-[var(--app-sidebar-width,16rem)]">
              <div className="bg-white dark:bg-gray-900 w-full sm:max-w-5xl h-full sm:h-[min(92vh,900px)] flex flex-col overflow-hidden sm:rounded-2xl shadow-2xl animate-fadeIn">
                  <div className="shrink-0 flex justify-between items-center gap-3 p-4 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                      <div className="min-w-0 text-right">
                          <span className="font-bold text-lg truncate block">{selectedItem.title}</span>
                          <span className="bg-gray-200 dark:bg-gray-700 px-2 py-0.5 rounded text-xs font-mono">{selectedItem.trackingCode}</span>
                      </div>
                      <button type="button" onClick={() => setSelectedItem(null)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full shrink-0" title="بستن">
                          <X className="w-6 h-6" />
                      </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-gray-100 dark:bg-black/20">
                      {detailLoading ? (
                        <div className="flex flex-col items-center justify-center gap-3 p-12 text-gray-500">
                          <Loader2 className="w-8 h-8 animate-spin text-primary" />
                          <span className="text-sm">در حال بارگذاری جزئیات...</span>
                        </div>
                      ) : (
                        <WorkOrders
                          key={selectedItem.id}
                          initialData={selectedItem.data}
                          isViewOnly
                          embeddedInCartable
                          onClose={() => setSelectedItem(null)}
                        />
                      )}
                  </div>
              </div>
          </div>,
          document.body
      )}
    </>
  );
};

export default WorkOrderList;
