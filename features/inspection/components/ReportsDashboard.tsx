import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ChevronRight, RefreshCw, Trash2, AlertCircle, CheckCircle2, Search, Eye, Calendar, Filter, BarChart3, Printer, Activity as ActivityIcon, AlertOctagon, HeartPulse, Stethoscope, FileSpreadsheet, Send, CheckCircle, TrendingUp, User, Award, Zap, PieChart, Target, AlertTriangle, Database, ChevronsLeft, ChevronsRight, ChevronLeft, Sigma, ArrowUp, ArrowDown, ArrowUpDown, XCircle, FilterX, FileDown } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
    deleteRows,
    getFullReport,
    getInspectionsOverview,
    updateInspectionStatus,
    getMasterAssets,
} from '@inspection/services/supabaseClient';
import ExcelJS from 'exceljs';
import { PersianDatePicker } from './PersianDatePicker';
import { getStartOfCurrentShamsiMonth, toShamsi } from '@inspection/utils';

interface ReportsDashboardProps {
    onBack: () => void;
    onViewReport: (report: any) => void;
    userRole?: string;
}

const SCHEMA: any = {
    REPORTS: {
        label: 'گزارشات بازرسی',
        table: 'inspections',
        idField: 'id',
        columns: [
            { key: 'equipmentName', label: 'تجهیز' },
            { key: 'inspectorName', label: 'بازرس' },
            { key: 'activityName', label: 'فعالیت' },
            { key: 'trackingCode', label: 'کد رهگیری' },
            { key: 'status', label: 'وضعیت', type: 'status' },
            { key: 'timestamp', label: 'تاریخ', type: 'datetime' },
        ],
        allowDelete: true, 
    },
    EQUIPMENT_HEALTH: {
        label: 'وضعیت تجهیزات',
        table: 'inspections',
        idField: 'id',
        columns: [],
        allowDelete: false,
    },
    ACTIVITY: {
        label: 'عملکرد کاربران',
        table: 'inspections',
        idField: 'id',
        columns: [],
        allowDelete: false,
    },
};

export const ReportsDashboard: React.FC<ReportsDashboardProps> = ({ onBack, onViewReport, userRole = '' }) => {
    const [activeTab, setActiveTab] = useState('REPORTS');
    const [loading, setLoading] = useState(false);
    const [dataList, setDataList] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<any>>(new Set());
    const [chartHover, setChartHover] = useState<{ day: number, count: number, x: number, y: number } | null>(null);
    
    // Sort & Filter State
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);
    const [columnFilters, setColumnFilters] = useState<{ [key: string]: string }>({});
    
    // Multi-Select Filter State
    const [valueFilters, setValueFilters] = useState<Record<string, string[]>>({});
    const [activeFilterCol, setActiveFilterCol] = useState<string | null>(null);

    // Health Category Filter State (ALL, HEALTHY, WARNING, CRITICAL)
    const [healthFilter, setHealthFilter] = useState<'ALL' | 'HEALTHY' | 'WARNING' | 'CRITICAL'>('ALL');

    // Date Range Filter
    const [reportDateRange, setReportDateRange] = useState({
        start: getStartOfCurrentShamsiMonth(),
        end: new Date().toISOString().split('T')[0]
    });
    const reportDateRangeRef = useRef(reportDateRange);

    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    const [confirmationModal, setConfirmationModal] = useState<{
        show: boolean;
        id: string | null;
        status: string | null;
        title: string;
        message: string;
    }>({ show: false, id: null, status: null, title: '', message: '' });

    const currentSchema = SCHEMA[activeTab];

    useEffect(() => {
        reportDateRangeRef.current = reportDateRange;
    }, [reportDateRange]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, sortConfig, columnFilters, valueFilters, healthFilter]);

    // Click outside to close filters
    useEffect(() => {
        const closeFilters = () => setActiveFilterCol(null);
        if (activeFilterCol) window.addEventListener('click', closeFilters);
        return () => window.removeEventListener('click', closeFilters);
    }, [activeFilterCol]);

    // Check if any filters are active
    const hasActiveFilters = useMemo(() => {
        const hasTextFilters = Object.values(columnFilters).some(val => !!val);
        const hasMultiFilters = Object.values(valueFilters).some((val: any) => val.length > 0);
        const hasHealthFilter = activeTab === 'EQUIPMENT_HEALTH' && healthFilter !== 'ALL';
        return hasTextFilters || hasMultiFilters || hasHealthFilter;
    }, [columnFilters, valueFilters, healthFilter, activeTab]);

    const clearAllFilters = () => {
        setColumnFilters({});
        setValueFilters({});
        setHealthFilter('ALL');
        setCurrentPage(1);
    };

    const handleStartDateChange = (date: string) => {
        setReportDateRange(prev => {
            const newState = { ...prev, start: date };
            if (new Date(date) > new Date(prev.end)) newState.end = date;
            return newState;
        });
    };

    const handleEndDateChange = (date: string) => {
        setReportDateRange(prev => {
            const newState = { ...prev, end: date };
            if (new Date(date) < new Date(prev.start)) newState.start = date;
            return newState;
        });
    };

    const loadData = useCallback(async (tab: string, dateRange: { start: string; end: string }) => {
        setLoading(true);
        setStatusMessage(null);
        try {
            let data: any[] | null = null;
            
            let start: string | undefined = undefined;
            if (dateRange.start) {
                const d = new Date(dateRange.start);
                if (!isNaN(d.getTime())) start = d.toISOString();
            }

            let end: string | undefined = undefined;
            if (dateRange.end) {
                const d = new Date(dateRange.end + 'T23:59:59');
                if (!isNaN(d.getTime())) end = d.toISOString();
            }

            if (tab === 'REPORTS') {
                data = await getFullReport(start, end);
            } else {
                data = await getInspectionsOverview(undefined, start, end);
            }
            if (data && data.length > 0) {
                const assets = await getMasterAssets();
                const assetMap = new Map<string, string>((assets || []).map((a: any) => [String(a.code || a.asset_number || ''), a.description || a.name || '']));
                data = (data as any[]).map((insp: any) => ({
                    ...insp,
                    equipmentLocalName: insp.equipmentId ? (assetMap.get(String(insp.equipmentId)) || '') : '',
                }));
            }
            setDataList((data as any[]) || []);
        } catch (error: any) {
            console.error("Load error", error);
            setStatusMessage({ type: 'error', text: `خطا در بارگذاری داده‌ها: ${error.message}` });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { 
        setDataList([]); 
        void loadData(activeTab, reportDateRangeRef.current); 
        setSelectedIds(new Set());
        setCurrentPage(1);
        setSearchTerm(''); 
        setSortConfig(null);
        setColumnFilters({});
        setValueFilters({});
        setActiveFilterCol(null);
        setHealthFilter('ALL'); // Reset health filter on tab change
    }, [activeTab, loadData]);

    const handleDelete = async (ids: any[]) => {
        if (!confirm('آیا از حذف موارد انتخاب شده اطمینان دارید؟')) return;
        setLoading(true);
        try {
            await deleteRows(currentSchema.table, ids, currentSchema.idField);
            setStatusMessage({ type: 'success', text: 'حذف با موفقیت انجام شد' });
            setSelectedIds(new Set());
            void loadData(activeTab, reportDateRange);
        } catch (e: any) {
            setStatusMessage({ type: 'error', text: `خطا در حذف: ${e.message}` });
        } finally {
            setLoading(false);
        }
    };

    const openStatusModal = (id: string | null, newStatus: string) => {
        setConfirmationModal({
            show: true,
            id,
            status: newStatus,
            title: newStatus === 'اتمام یافته' ? 'تایید اتمام کار' : 'ارسال به کارتابل CMMS',
            message: newStatus === 'اتمام یافته' 
                ? `آیا از تغییر وضعیت ${id ? 'این گزارش' : `${selectedIds.size} گزارش انتخاب شده`} به "اتمام یافته" اطمینان دارید؟` 
                : `آیا از ارسال ${id ? 'این گزارش' : `${selectedIds.size} گزارش انتخاب شده`} به "کارتابل CMMS" اطمینان دارید؟`
        });
    };

    const performStatusChange = async () => {
        const targets = confirmationModal.id ? [confirmationModal.id] : Array.from(selectedIds);
        if (targets.length === 0 || !confirmationModal.status) return;

        setLoading(true);
        try {
            await Promise.all(targets.map(id => updateInspectionStatus(String(id), confirmationModal.status!)));
            setStatusMessage({ type: 'success', text: `وضعیت ${targets.length} مورد با موفقیت به ${confirmationModal.status} تغییر یافت.` });
            void loadData(activeTab, reportDateRange);
            setSelectedIds(new Set());
        } catch (e: any) {
            setStatusMessage({ type: 'error', text: `خطا در تغییر وضعیت: ${e.message}` });
        } finally {
            setLoading(false);
            setConfirmationModal({ ...confirmationModal, show: false });
        }
    };

    // --- SORTING & FILTERING HELPERS ---
    const handleSort = (key: string) => {
        setSortConfig(current => {
            if (current?.key === key && current.direction === 'asc') {
                return { key, direction: 'desc' };
            }
            return { key, direction: 'asc' };
        });
    };

    const handleFilterChange = (key: string, value: string) => {
        setColumnFilters(prev => ({ ...prev, [key]: value }));
    };

    const processData = useCallback((rawData: any[]) => {
        let processed = [...rawData];

        // 1. Column Text Filtering
        if (Object.keys(columnFilters).length > 0) {
            processed = processed.filter(item => {
                return Object.entries(columnFilters).every(([key, value]) => {
                    const filterVal = value as string;
                    if (!filterVal) return true;
                    // Handle dates specially if needed
                    let itemValue = item[key];
                    if (key.includes('timestamp') || key.includes('date')) {
                         itemValue = new Date(itemValue).toLocaleDateString('fa-IR');
                    } else {
                         itemValue = String(itemValue || '');
                    }
                    return (itemValue as string).toLowerCase().includes(filterVal.toLowerCase());
                });
            });
        }

        // 2. Multi-Select Value Filtering
        if (Object.keys(valueFilters).length > 0) {
            processed = processed.filter(item => {
                return Object.entries(valueFilters).every(([key, selectedValues]) => {
                    const vals = selectedValues as string[];
                    if (vals.length === 0) return true;
                    let itemValue = item[key];
                    if (key.includes('timestamp') || key.includes('date')) {
                         itemValue = new Date(itemValue).toLocaleDateString('fa-IR');
                    } else {
                         itemValue = String(itemValue || '');
                    }
                    return vals.includes(itemValue);
                });
            });
        }

        // 3. Sorting
        if (sortConfig) {
            processed.sort((a, b) => {
                const aValue = a[sortConfig.key];
                const bValue = b[sortConfig.key];

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        
        // 4. Global Search (kept as optional/backup)
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            processed = processed.filter(item => Object.values(item).some(val => String(val).toLowerCase().includes(term)));
        }

        return processed;
    }, [columnFilters, valueFilters, sortConfig, searchTerm]);

    // Helper for Unique Values
    const getUniqueValues = (key: string) => {
        return Array.from(new Set(dataList.map(item => {
            if (key.includes('timestamp') || key.includes('date')) {
                return new Date(item[key]).toLocaleDateString('fa-IR');
            }
            return String(item[key] || '');
        }))).sort();
    };

    // --- ANALYTICS CALCULATIONS ---
    const calculateActivityMatrix = () => {
        const startShamsi = toShamsi(reportDateRange.start);
        const month = startShamsi ? parseInt(startShamsi.split('/')[1], 10) : 1;
        const daysCount = month <= 6 ? 31 : (month === 12 ? 29 : 30);

        const matrix: Record<string, { name: string, days: Record<number, number>, total: number }> = {};
        const dailyTotals: Record<number, number> = {};

        dataList.forEach(insp => {
            const shamsiDate = toShamsi(new Date(insp.timestamp || insp.login_timestamp || Date.now()).toISOString());
            const dayPart = shamsiDate ? parseInt(shamsiDate.split('/')[2], 10) : 0;
            const userCode = insp.inspectorCode || insp.user_code || 'Unknown';
            const userName = insp.inspectorName || insp.user_name || 'نامشخص';

            if (!matrix[userCode]) matrix[userCode] = { name: userName, days: {}, total: 0 };
            
            if (dayPart > 0 && dayPart <= daysCount) {
                matrix[userCode].days[dayPart] = (matrix[userCode].days[dayPart] || 0) + 1;
                matrix[userCode].total += 1;
                dailyTotals[dayPart] = (dailyTotals[dayPart] || 0) + 1;
            }
        });

        const sortedUsers = Object.values(matrix).sort((a, b) => b.total - a.total);
        return { sortedUsers, dailyTotals, daysCount };
    };

    const calculateEquipmentHealth = () => {
        const stats: Record<string, { name: string, id: string, totalInspections: number, totalItems: number, totalFails: number, lastInspection: string, healthScore: number }> = {};

        dataList.forEach(insp => {
            if (!insp.equipmentId && !insp.items) return;

            const eqId = insp.equipmentId || 'Unknown';
            if (!stats[eqId]) {
                const displayName = (insp.equipmentLocalName || '').trim() || insp.equipmentName || 'نامشخص';
                stats[eqId] = {
                    name: displayName,
                    id: eqId,
                    totalInspections: 0,
                    totalItems: 0,
                    totalFails: 0,
                    lastInspection: insp.timestamp,
                    healthScore: 100
                };
            }
            const record = stats[eqId];
            record.totalInspections += 1;
            if (insp.timestamp && new Date(insp.timestamp) > new Date(record.lastInspection)) {
                record.lastInspection = insp.timestamp;
            }

            const hasSummaryCounts =
                typeof insp.checklistTotal === 'number' || typeof insp.failCount === 'number';

            if (hasSummaryCounts) {
                record.totalItems += Number(insp.checklistTotal || 0);
                record.totalFails += Number(insp.failCount || 0);
            } else if (Array.isArray(insp.items)) {
                insp.items.forEach((item: any) => {
                    record.totalItems += 1;
                    if (item.status === 'FAIL') record.totalFails += 1;
                });
            }
        });

        const items = Object.values(stats).map(item => ({
            ...item,
            healthScore: item.totalItems > 0 ? Math.round(((item.totalItems - item.totalFails) / item.totalItems) * 100) : 100
        })).sort((a, b) => a.healthScore - b.healthScore);

        const totalEquipments = items.length;
        const criticalEquipments = items.filter(i => i.healthScore < 70).length;
        const warningEquipments = items.filter(i => i.healthScore >= 70 && i.healthScore < 90).length;
        const healthyEquipments = items.filter(i => i.healthScore >= 90).length;
        const avgScore = totalEquipments > 0 ? Math.round(items.reduce((sum, i) => sum + i.healthScore, 0) / totalEquipments) : 0;

        return { items, summary: { totalEquipments, criticalEquipments, warningEquipments, healthyEquipments, avgScore } };
    };

    // --- RENDERERS ---
    const renderActivityReport = () => {
        const { sortedUsers, dailyTotals, daysCount } = calculateActivityMatrix();
        
        // Apply Sort/Filter manually
        const processedUsers = processData(sortedUsers);

        const dailyTrend = Array.from({length: daysCount}, (_, i) => ({
            day: i + 1,
            count: dailyTotals[i + 1] || 0
        }));
        
        const maxDaily = Math.max(...dailyTrend.map(d => d.count), 5);
        const maxUserTotal = Math.max(...sortedUsers.map(u => u.total), 1);
        const denom = daysCount > 1 ? daysCount - 1 : 1;

        const svgPoints = dailyTrend.map((d, index) => {
             const x = 100 - ((index / denom) * 100);
             const y = 100 - ((d.count / maxDaily) * 85);
             return `${x},${y}`;
        }).join(" ");

        return (
            <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 no-print">
                    <div className="bg-gradient-to-br from-white to-slate-50 dark:from-slate-800 dark:to-slate-900 p-6 rounded-[2rem] shadow-lg border border-slate-100 dark:border-slate-700 relative overflow-hidden">
                        {/* ... (Charts remain same) ... */}
                        <div className="absolute top-0 left-0 w-32 h-32 bg-amber-500/5 rounded-full blur-3xl -ml-16 -mt-16 pointer-events-none"></div>
                        <div className="flex items-center gap-3 mb-6 relative z-10">
                            <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 rounded-2xl text-amber-600 dark:text-amber-400 shadow-sm">
                                <Award size={20} strokeWidth={2.5} />
                            </div>
                            <div>
                                <h3 className="font-black text-slate-800 dark:text-white text-base">رتبه‌بندی بازرسین</h3>
                                <p className="text-[10px] text-slate-500 font-bold mt-0.5 opacity-70">نفرات برتر در ثبت گزارشات</p>
                            </div>
                        </div>
                        <div className="space-y-4 max-h-52 overflow-y-auto pr-2 custom-scrollbar relative z-10">
                            {sortedUsers.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-8 text-slate-300">
                                    <User size={40} strokeWidth={1.5} className="mb-2 opacity-50"/>
                                    <p className="text-xs">داده‌ای ثبت نشده است</p>
                                </div>
                            ) : (
                                sortedUsers.slice(0, 10).map((user, idx) => (
                                    <div key={idx} className="flex items-center gap-3 group">
                                        <div className={`w-8 h-8 flex items-center justify-center rounded-full font-black text-xs shadow-sm shrink-0 ${idx === 0 ? 'bg-yellow-400 text-yellow-900 ring-2 ring-yellow-200' : idx === 1 ? 'bg-slate-300 text-slate-800 ring-2 ring-slate-100' : idx === 2 ? 'bg-orange-300 text-orange-900 ring-2 ring-orange-100' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}`}>{idx + 1}</div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between text-xs mb-1.5">
                                                <span className="font-bold text-slate-700 dark:text-white truncate pl-2">{user.name}</span>
                                                <span className="font-mono font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 rounded text-[10px]">{user.total}</span>
                                            </div>
                                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                                <div className={`h-full rounded-full transition-all duration-1000 ease-out group-hover:brightness-110 ${idx === 0 ? 'bg-gradient-to-r from-yellow-400 to-amber-500' : idx === 1 ? 'bg-gradient-to-r from-slate-400 to-slate-500' : idx === 2 ? 'bg-gradient-to-r from-orange-400 to-red-400' : 'bg-blue-500'}`} style={{ width: `${(user.total / maxUserTotal) * 100}%` }}></div>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                    {/* ... (Trend Chart) ... */}
                    <div className="bg-gradient-to-br from-white to-slate-50 dark:from-slate-800 dark:to-slate-900 p-6 rounded-[2rem] shadow-lg border border-slate-100 dark:border-slate-700 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
                        <div className="flex items-center justify-between mb-8 relative z-10">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-red-100 dark:bg-red-900/30 rounded-2xl text-red-600 dark:text-red-400 shadow-sm"><TrendingUp size={20} strokeWidth={2.5} /></div>
                                <div><h3 className="font-black text-slate-800 dark:text-white text-base">روند بازرسی‌های روزانه</h3><p className="text-[10px] text-slate-500 font-bold mt-0.5 opacity-70">آمار بازدیدهای ماه جاری</p></div>
                            </div>
                            <div className="bg-red-50 text-red-600 dark:bg-slate-700 dark:text-red-300 px-3 py-1 rounded-full text-xs font-bold">{Object.values(dailyTotals).reduce((a, b) => a + b, 0)} بازرسی کل</div>
                        </div>
                        <div className="h-48 relative w-full z-10 px-2 pb-6">
                            <svg viewBox="0 -5 100 110" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                                <defs><linearGradient id="redGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ef4444" stopOpacity="0.3" /><stop offset="100%" stopColor="#ef4444" stopOpacity="0" /></linearGradient></defs>
                                {[0, 25, 50, 75, 100].map((percent) => <g key={percent}><line x1="0" y1={100 - (percent * 0.85)} x2="100" y2={100 - (percent * 0.85)} stroke="currentColor" strokeOpacity="0.1" strokeWidth="0.5" strokeDasharray="2 2" className="text-slate-400" /></g>)}
                                <path d={`M100,100 ${svgPoints} L0,100 Z`} fill="url(#redGradient)" />
                                <polyline points={svgPoints} fill="none" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
                                {dailyTrend.map((d, index) => <g key={index} className="group/point" onMouseEnter={() => setChartHover({ day: d.day, count: d.count, x: 100 - ((index / denom) * 100), y: (100 - ((d.count / maxDaily) * 85)) / 110 * 100 })} onMouseLeave={() => setChartHover(null)}><rect x={(100 - ((index / denom) * 100)) - 2} y="0" width="4" height="100" fill="transparent" className="cursor-pointer"/>{d.count > 0 && <circle cx={100 - ((index / denom) * 100)} cy={100 - ((d.count / maxDaily) * 85)} r="1.5" fill="#ef4444" stroke="white" strokeWidth="0.5" vectorEffect="non-scaling-stroke" className="transition-all duration-200 group-hover/point:r-[3]"/>}</g>)}
                            </svg>
                            {chartHover && <div className="absolute z-50 pointer-events-none transition-all duration-150 ease-out" style={{ left: `${chartHover.x}%`, top: `${chartHover.y}%` }}><div className="transform -translate-x-1/2 -translate-y-full -mt-3"><div className="bg-slate-900 text-white text-[11px] font-bold py-1.5 px-3 rounded-lg shadow-xl whitespace-nowrap border border-slate-700/50 flex items-center gap-1.5"><span>{chartHover.day}م :</span><span className="text-blue-300">{chartHover.count} بازرسی</span></div><div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1 w-2 h-2 bg-slate-900 rotate-45 border-r border-b border-slate-700/50"></div></div></div>}
                            <div className="absolute bottom-0 left-0 w-full h-4">{dailyTrend.map((d, i) => <div key={i} className={`absolute bottom-0 text-[9px] text-slate-400 font-medium font-mono transform -translate-x-1/2 ${(d.day % 2 !== 0 || i === daysCount - 1) ? 'opacity-100' : 'opacity-0'}`} style={{ left: `${100 - ((i / denom) * 100)}%` }}>{d.day}</div>)}</div>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-visible flex-1 flex flex-col no-print">
                    <div className="overflow-x-auto flex-1">
                        <table className="w-full text-sm text-center border-collapse">
                            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10">
                                <tr>
                                    <th className="p-3 border border-slate-100 dark:border-slate-700 w-12 min-w-[3rem] sticky right-0 bg-slate-50 dark:bg-slate-800 z-30 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]">#</th>
                                    
                                    {/* Sortable/Filterable Name Column */}
                                    <th className="p-2 border border-slate-100 dark:border-slate-700 min-w-[150px] sticky right-12 bg-slate-50 dark:bg-slate-800 z-30 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]">
                                        <div className="flex flex-col gap-2" onClick={e => e.stopPropagation()}>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1 cursor-pointer hover:text-blue-600" onClick={() => handleSort('name')}>
                                                    <span>نام بازرس</span>
                                                    {sortConfig?.key === 'name' ? (sortConfig.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />) : <ArrowUpDown size={14} className="opacity-30" />}
                                                </div>
                                                <div className="relative">
                                                    <div 
                                                        className={`w-1.5 h-1.5 rounded-full border cursor-pointer ${valueFilters['name']?.length ? 'animate-police-strobe border-none' : 'border-slate-400 hover:border-blue-400'}`}
                                                        onClick={(e) => { e.stopPropagation(); setActiveFilterCol(activeFilterCol === 'name' ? null : 'name'); }}
                                                    ></div>
                                                    {activeFilterCol === 'name' && (
                                                        <div className="absolute top-5 left-0 w-48 bg-white dark:bg-slate-800 shadow-xl rounded-lg border border-slate-100 dark:border-slate-700 p-2 z-50 max-h-60 overflow-y-auto" onClick={e => e.stopPropagation()}>
                                                            {/* Select All Option */}
                                                            <div 
                                                                className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer border-b border-slate-100 dark:border-slate-700 mb-1" 
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const uniqueValues = getUniqueValues('name');
                                                                    const isAllSelected = (valueFilters['name']?.length || 0) === uniqueValues.length;
                                                                    setValueFilters(prev => ({
                                                                        ...prev,
                                                                        ['name']: isAllSelected ? [] : uniqueValues as string[]
                                                                    }));
                                                                }}
                                                            >
                                                                <input 
                                                                    type="checkbox"
                                                                    checked={(valueFilters['name']?.length || 0) === getUniqueValues('name').length}
                                                                    readOnly
                                                                    className="rounded text-blue-600 focus:ring-0 pointer-events-none"
                                                                />
                                                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-full text-right">انتخاب همه</span>
                                                            </div>

                                                            {getUniqueValues('name').map(val => (
                                                                <div key={val as string} className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer" onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setValueFilters(prev => {
                                                                        const current = prev['name'] || [];
                                                                        const next = current.includes(val as string) ? current.filter(v => v !== val) : [...current, val as string];
                                                                        return { ...prev, ['name']: next };
                                                                    });
                                                                }}>
                                                                    <input type="checkbox" checked={valueFilters['name']?.includes(val as string)} readOnly className="rounded text-blue-600 focus:ring-0 pointer-events-none" />
                                                                    <span className="text-xs truncate text-slate-700 dark:text-slate-300 w-full text-right">{val as string || '(خالی)'}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="relative w-full">
                                                <input 
                                                    type="text" 
                                                    value={columnFilters['name'] || ''}
                                                    onChange={(e) => handleFilterChange('name', e.target.value)}
                                                    className="w-full text-xs py-1.5 pr-2 pl-7 border border-slate-200 dark:border-slate-600 rounded bg-white dark:bg-slate-800 font-normal outline-none focus:border-blue-500 transition-colors placeholder-transparent"
                                                />
                                                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                                            </div>
                                        </div>
                                    </th>
                                    
                                    {Array.from({ length: daysCount }).map((_, i) => (
                                        <th key={i} className="p-2 border border-slate-100 dark:border-slate-700 w-10 text-[10px]">{i + 1}</th>
                                    ))}
                                    
                                    {/* Sortable/Filterable Total Column */}
                                    <th className="p-2 border border-slate-100 dark:border-slate-700 min-w-[80px]">
                                        <div className="flex flex-col gap-2" onClick={e => e.stopPropagation()}>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1 justify-center cursor-pointer hover:text-blue-600" onClick={() => handleSort('total')}>
                                                    <span>مجموع</span>
                                                    {sortConfig?.key === 'total' ? (sortConfig.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />) : <ArrowUpDown size={14} className="opacity-30" />}
                                                </div>
                                            </div>
                                            <div className="relative w-full">
                                                <input 
                                                    type="text" 
                                                    value={columnFilters['total'] || ''}
                                                    onChange={(e) => handleFilterChange('total', e.target.value)}
                                                    className="w-full text-xs py-1.5 pr-2 pl-7 border border-slate-200 dark:border-slate-600 rounded bg-white dark:bg-slate-800 font-normal outline-none focus:border-blue-500 transition-colors placeholder-transparent"
                                                />
                                                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                                            </div>
                                        </div>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                                {processedUsers.length === 0 ? (
                                    <tr><td colSpan={daysCount + 3} className="p-10 text-slate-400">داده‌ای یافت نشد</td></tr>
                                ) : (
                                    <>
                                        {processedUsers.map((user, idx) => (
                                            <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                                                <td className="p-2 border border-slate-100 dark:border-slate-700 sticky right-0 bg-white dark:bg-slate-800 z-20 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]">
                                                    <div className={`w-7 h-7 flex items-center justify-center rounded-full font-black text-[10px] mx-auto ${idx === 0 ? 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-300' : idx === 1 ? 'bg-slate-200 text-slate-700 ring-1 ring-slate-400' : idx === 2 ? 'bg-orange-100 text-orange-800 ring-1 ring-orange-300' : 'bg-slate-50 text-slate-400 border border-slate-100'}`}>{idx + 1}</div>
                                                </td>
                                                <td className="p-3 border border-slate-100 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 sticky right-12 bg-white dark:bg-slate-800 z-20 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)] text-right">{user.name}</td>
                                                {Array.from({ length: daysCount }).map((_, i) => {
                                                    const day = i + 1;
                                                    const count = user.days[day] || 0;
                                                    return (
                                                        <td key={i} className={`p-1 border border-slate-100 dark:border-slate-700 text-xs ${count > 0 ? 'bg-green-50 text-green-700 font-bold dark:bg-green-900/20 dark:text-green-400' : 'text-slate-300'}`}>{count || '-'}</td>
                                                    );
                                                })}
                                                <td className="p-3 border border-slate-100 dark:border-slate-700 font-black text-blue-600 dark:text-blue-400">{user.total}</td>
                                            </tr>
                                        ))}
                                        <tr className="bg-blue-50 dark:bg-blue-900/10 font-black text-blue-600 dark:text-blue-400 border-t-2 border-blue-100 dark:border-blue-900/30">
                                            <td className="p-2 border border-blue-100 dark:border-blue-900/30 sticky right-0 bg-blue-50 dark:bg-slate-900 z-20 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]"><div className="w-7 h-7 flex items-center justify-center mx-auto opacity-50"><Sigma size={16} /></div></td>
                                            <td className="p-3 border border-blue-100 dark:border-blue-900/30 sticky right-12 bg-blue-50 dark:bg-slate-900 z-20 shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)] text-right">مجموع کل</td>
                                            {Array.from({ length: daysCount }).map((_, i) => (<td key={i} className="p-1 border border-blue-100 dark:border-blue-900/30 text-xs">{dailyTotals[i + 1] || 0}</td>))}
                                            <td className="p-3 border border-blue-100 dark:border-blue-900/30 text-lg">{Object.values(dailyTotals).reduce((a, b) => a + b, 0)}</td>
                                        </tr>
                                    </>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    };

    const renderEquipmentHealth = () => {
        const { items, summary } = calculateEquipmentHealth();
        
        // Filter Based on Widget Selection
        let filteredByWidget = items;
        if (healthFilter === 'HEALTHY') filteredByWidget = items.filter(i => i.healthScore >= 90);
        else if (healthFilter === 'WARNING') filteredByWidget = items.filter(i => i.healthScore >= 70 && i.healthScore < 90);
        else if (healthFilter === 'CRITICAL') filteredByWidget = items.filter(i => i.healthScore < 70);

        // Filter & Sort Logic for this specific view (on top of widget filter)
        const processedItems = processData(filteredByWidget);

        return (
            <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 no-print">
                    {/* Total Equipment */}
                    <div 
                        onClick={() => setHealthFilter('ALL')}
                        className={`relative overflow-hidden bg-gradient-to-br from-blue-600 to-indigo-700 p-6 rounded-2xl shadow-xl shadow-blue-500/20 group min-h-[160px] flex flex-col justify-between cursor-pointer transition-all ${healthFilter === 'ALL' ? 'ring-4 ring-blue-300 ring-offset-2 dark:ring-offset-slate-900' : 'hover:scale-[1.02]'}`}
                    >
                        <div className="absolute -left-2 -bottom-2 text-white opacity-10 transform rotate-12 group-hover:scale-110 transition-transform duration-500">
                            <Database size={100} strokeWidth={1.5} />
                        </div>
                        <div className="relative z-10 flex justify-between items-center">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shadow-inner border border-white/20">
                                <Database size={24} className="text-white" />
                            </div>
                            <div>
                                <p className="text-blue-100 text-lg font-bold mb-2 opacity-90">تعداد تجهیزات</p>
                            </div>
                        </div>
                        <div className="relative z-10 flex items-end gap-3">
                            <div className="text-4xl font-black text-white">{summary.totalEquipments}</div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 backdrop-blur-sm text-[10px] text-white font-bold mb-1.5">کل موجودی</div>
                        </div>
                    </div>

                    {/* Healthy Equipment */}
                    <div 
                        onClick={() => setHealthFilter('HEALTHY')}
                        className={`relative overflow-hidden bg-gradient-to-br from-emerald-500 to-teal-600 p-6 rounded-2xl shadow-xl shadow-emerald-500/20 group min-h-[160px] flex flex-col justify-between cursor-pointer transition-all ${healthFilter === 'HEALTHY' ? 'ring-4 ring-emerald-300 ring-offset-2 dark:ring-offset-slate-900' : 'hover:scale-[1.02]'}`}
                    >
                        <div className="absolute -left-2 -bottom-2 text-white opacity-10 transform rotate-12 group-hover:scale-110 transition-transform duration-500">
                            <CheckCircle2 size={100} strokeWidth={1.5} />
                        </div>
                        <div className="relative z-10 flex justify-between items-center">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shadow-inner border border-white/20">
                                <CheckCircle2 size={24} className="text-white" />
                            </div>
                            <div>
                                <p className="text-emerald-100 text-lg font-bold mb-2 opacity-90">تجهیزات سالم</p>
                            </div>
                        </div>
                        <div className="relative z-10 flex items-end gap-3">
                            <div className="text-4xl font-black text-white">{summary.healthyEquipments}</div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 backdrop-blur-sm text-[10px] text-white font-bold mb-1.5">امتیاز سلامت &ge; ۹۰</div>
                        </div>
                    </div>

                    {/* Defective Equipment (Formerly Warning) */}
                    <div 
                        onClick={() => setHealthFilter('WARNING')}
                        className={`relative overflow-hidden bg-gradient-to-br from-amber-500 to-orange-600 p-6 rounded-2xl shadow-xl shadow-amber-500/20 group min-h-[160px] flex flex-col justify-between cursor-pointer transition-all ${healthFilter === 'WARNING' ? 'ring-4 ring-amber-300 ring-offset-2 dark:ring-offset-slate-900' : 'hover:scale-[1.02]'}`}
                    >
                        <div className="absolute -left-2 -bottom-2 text-white opacity-10 transform rotate-12 group-hover:scale-110 transition-transform duration-500">
                            <AlertOctagon size={100} strokeWidth={1.5} />
                        </div>
                        <div className="relative z-10 flex justify-between items-center">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shadow-inner border border-white/20">
                                <AlertOctagon size={24} className="text-white" />
                            </div>
                            <div>
                                <p className="text-amber-100 text-lg font-bold mb-2 opacity-90">تجهیزات معیوب</p>
                            </div>
                        </div>
                        <div className="relative z-10 flex items-end gap-3">
                            <div className="text-4xl font-black text-white">{summary.warningEquipments}</div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 backdrop-blur-sm text-[10px] text-white font-bold mb-1.5">امتیاز سلامت ۷۰ تا ۹۰</div>
                        </div>
                    </div>

                    {/* Critical Equipment */}
                    <div 
                        onClick={() => setHealthFilter('CRITICAL')}
                        className={`relative overflow-hidden bg-gradient-to-br from-red-500 to-rose-600 p-6 rounded-2xl shadow-xl shadow-red-500/20 group min-h-[160px] flex flex-col justify-between cursor-pointer transition-all ${healthFilter === 'CRITICAL' ? 'ring-4 ring-red-300 ring-offset-2 dark:ring-offset-slate-900' : 'hover:scale-[1.02]'}`}
                    >
                        <div className="absolute -left-2 -bottom-2 text-white opacity-10 transform rotate-12 group-hover:scale-110 transition-transform duration-500">
                            <AlertTriangle size={100} strokeWidth={1.5} />
                        </div>
                        <div className="relative z-10 flex justify-between items-center">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shadow-inner border border-white/20">
                                <AlertTriangle size={24} className="text-white" />
                            </div>
                            <div>
                                <p className="text-red-100 text-lg font-bold mb-2 opacity-90">تجهیزات بحرانی</p>
                            </div>
                        </div>
                        <div className="relative z-10 flex items-end gap-3">
                            <div className="text-4xl font-black text-white">{summary.criticalEquipments}</div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 backdrop-blur-sm text-[10px] text-white font-bold mb-1.5">امتیاز سلامت &lt; ۷۰</div>
                        </div>
                    </div>

                    {/* Health Score - Non-clickable / Static Stats */}
                    <div className="relative overflow-hidden bg-gradient-to-br from-violet-600 to-purple-700 p-6 rounded-2xl shadow-xl shadow-violet-500/20 group min-h-[160px] flex flex-col justify-between cursor-default">
                        <div className="absolute -left-2 -bottom-2 text-white opacity-10 transform rotate-12 group-hover:scale-110 transition-transform duration-500">
                            <HeartPulse size={100} strokeWidth={1.5} />
                        </div>
                        <div className="relative z-10 flex justify-between items-center">
                            <div className="bg-white/20 backdrop-blur-md p-3 rounded-2xl shadow-inner border border-white/20">
                                <HeartPulse size={24} className="text-white" />
                            </div>
                            <div>
                                <p className="text-violet-100 text-lg font-bold mb-2 opacity-90">میانگین سلامت</p>
                            </div>
                        </div>
                        <div className="relative z-10 flex items-end gap-3">
                            <div className="text-4xl font-black text-white">{summary.avgScore}%</div>
                            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 backdrop-blur-sm text-[10px] text-white font-bold mb-1.5">میانگین کل</div>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-visible no-print">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-right">
                            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                                <tr>
                                    {['name', 'totalInspections', 'totalFails', 'healthScore', 'status'].map(key => {
                                        const label = key === 'name' ? 'تجهیز' : key === 'totalInspections' ? 'تعداد بازرسی' : key === 'totalFails' ? 'خرابی ثبت شده' : key === 'healthScore' ? 'امتیاز سلامت' : 'وضعیت';
                                        return (
                                            <th key={key} className="p-2 whitespace-nowrap align-top">
                                                <div className="flex flex-col gap-2" onClick={e => e.stopPropagation()}>
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-1 cursor-pointer hover:text-blue-600" onClick={() => handleSort(key)}>
                                                            <span>{label}</span>
                                                            {sortConfig?.key === key ? (
                                                                sortConfig.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />
                                                            ) : <ArrowUpDown size={14} className="opacity-30" />}
                                                        </div>
                                                        
                                                        {key !== 'status' && ( // No multi-select for status currently (simplified)
                                                            <div className="relative">
                                                                <div 
                                                                    className={`w-1.5 h-1.5 rounded-full border cursor-pointer ${valueFilters[key]?.length ? 'animate-police-strobe border-none' : 'border-slate-400 hover:border-blue-400'}`}
                                                                    onClick={(e) => { e.stopPropagation(); setActiveFilterCol(activeFilterCol === key ? null : key); }}
                                                                ></div>
                                                                {activeFilterCol === key && (
                                                                    <div className="absolute top-5 left-0 w-48 bg-white dark:bg-slate-800 shadow-xl rounded-lg border border-slate-100 dark:border-slate-700 p-2 z-50 max-h-60 overflow-y-auto" onClick={e => e.stopPropagation()}>
                                                                        <div 
                                                                            className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer border-b border-slate-100 dark:border-slate-700 mb-1" 
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                const uniqueValues = Array.from(new Set(items.map((i: any) => String(i[key])))).sort();
                                                                                const isAllSelected = (valueFilters[key]?.length || 0) === uniqueValues.length;
                                                                                setValueFilters(prev => ({ ...prev, [key]: isAllSelected ? [] : uniqueValues }));
                                                                            }}
                                                                        >
                                                                            <input type="checkbox" checked={(valueFilters[key]?.length || 0) === Array.from(new Set(items.map((i: any) => String(i[key])))).length} readOnly className="rounded text-blue-600 focus:ring-0 pointer-events-none"/>
                                                                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-full text-right">انتخاب همه</span>
                                                                        </div>
                                                                        {Array.from(new Set(items.map((i: any) => String(i[key])))).sort().map(val => (
                                                                            <div key={val} className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer" onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setValueFilters(prev => {
                                                                                    const current = prev[key] || [];
                                                                                    const next = current.includes(val) ? current.filter(v => v !== val) : [...current, val];
                                                                                    return { ...prev, [key]: next };
                                                                                });
                                                                            }}>
                                                                                <input type="checkbox" checked={valueFilters[key]?.includes(val)} readOnly className="rounded text-blue-600 focus:ring-0 pointer-events-none" />
                                                                                <span className="text-xs truncate text-slate-700 dark:text-slate-300 w-full text-right">{val}</span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="relative w-full">
                                                        <input 
                                                            type="text" 
                                                            value={columnFilters[key] || ''}
                                                            onChange={(e) => handleFilterChange(key, e.target.value)}
                                                            className="w-full text-xs py-1.5 pr-2 pl-7 border border-slate-200 dark:border-slate-600 rounded bg-white dark:bg-slate-800 font-normal outline-none focus:border-blue-500 transition-colors placeholder-transparent"
                                                        />
                                                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                                                    </div>
                                                </div>
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                                {processedItems.map((item, idx) => (
                                    <tr key={idx} 
                                        className={`transition-colors border-b border-slate-100 dark:border-slate-700/50
                                            ${idx % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-slate-50 dark:bg-slate-800/50'}
                                            hover:bg-blue-50 dark:hover:bg-slate-700/50
                                        `}
                                    >
                                        <td className="p-4">
                                            <div className="font-bold text-slate-700 dark:text-white">{item.name}</div>
                                            <div className="text-xs text-slate-400 font-mono mt-0.5">{item.id}</div>
                                        </td>
                                        <td className="p-4 text-center font-bold text-slate-600 dark:text-slate-300">{item.totalInspections}</td>
                                        <td className="p-4 text-center font-bold text-red-500">{item.totalFails}</td>
                                        <td className="p-4 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                <div className="w-16 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                                    <div className={`h-full rounded-full ${item.healthScore >= 90 ? 'bg-green-500' : item.healthScore >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`} style={{ width: `${item.healthScore}%` }}></div>
                                                </div>
                                                <span className={`text-xs font-bold ${item.healthScore >= 90 ? 'text-green-500' : item.healthScore >= 70 ? 'text-yellow-500' : 'text-red-500'}`}>{item.healthScore}%</span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-center">
                                            {item.healthScore >= 90 ? (
                                                <span className="px-2 py-1 bg-green-100 text-green-700 rounded-lg text-xs font-bold">سالم</span>
                                            ) : item.healthScore >= 70 ? (
                                                <span className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-bold">هشدار</span>
                                            ) : (
                                                <span className="px-2 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-bold">بحرانی</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    };

    // Filtered data for table views (Generic)
    const filteredData = useMemo(() => {
        return processData(dataList);
    }, [dataList, processData]);

    // ... (Remainder of component: paginatedData, totalPages, handles, toggleSelect, selectAll, return JSX) ...
    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredData.slice(start, start + itemsPerPage);
    }, [filteredData, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredData.length / itemsPerPage);

    const handlePrintPDF = () => {
        const escapeHtml = (value: string) =>
            String(value ?? '')
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('"', '&quot;')
                .replaceAll("'", '&#39;');

        const nameMap: Record<string, string> = {
            REPORTS: 'گزارشات بازرسی',
            LOGS: 'لاگ ورود کاربران',
            EQUIPMENT_HEALTH: 'وضعیت تجهیزات',
            ACTIVITY: 'عملکرد کاربران',
        };

        const now = new Date();
        const reportTitle = nameMap[activeTab] || 'گزارش';
        const printDateStr = now.toLocaleString('fa-IR', { dateStyle: 'long', timeStyle: 'short' });
        const dateRangeShamsiPrint = `${toShamsi(reportDateRange.start)} تا ${toShamsi(reportDateRange.end)}`;
        const baseStyles = `
            @font-face { font-family: 'Vazirmatn'; src: url('/fonts/Vazirmatn-wght.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }
            * { box-sizing: border-box; }
            body { font-family: 'Vazirmatn', Tahoma, sans-serif; margin: 0; padding: 0; color: #0f172a; background: #fff; min-height: 100vh; display: flex; flex-direction: column; }
            .report-page { padding: 28px 32px 80px; }
            @media print {
                body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .report-page { padding: 20px 24px 100px; }
                .report-footer { position: fixed; bottom: 0; left: 0; right: 0; padding: 10px 24px; font-size: 0.68rem; color: #64748b; border-top: 1px solid #cbd5e1; background: #f8fafc !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; display: flex; justify-content: space-between; align-items: center; }
                table { page-break-inside: auto; }
                tr { page-break-inside: avoid; page-break-after: auto; }
                thead { display: table-header-group; }
                .stat-card { break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .report-header { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-shadow: none; }
            }
            .report-header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%); color: #fff; padding: 28px 32px; margin: 0 -32px 24px -32px; border-radius: 0 0 20px 20px; box-shadow: 0 4px 14px rgba(15,23,42,0.25); }
            .report-header h1 { margin: 0 0 6px; font-size: 1.65rem; font-weight: 900; letter-spacing: -0.02em; }
            .report-header .subtitle { font-size: 0.8rem; opacity: 0.85; margin-bottom: 12px; }
            .report-header .meta { font-size: 0.75rem; opacity: 0.9; display: flex; flex-wrap: wrap; gap: 6px 20px; }
            .report-header .meta span { display: inline-flex; align-items: center; gap: 6px; }
            .report-header .meta span::before { content: '•'; opacity: 0.6; }
            .report-header .meta span:first-child::before { display: none; }
            .report-body { margin-top: 24px; flex: 1; }
            .info-box { background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; margin-bottom: 20px; display: flex; flex-wrap: wrap; gap: 12px 24px; }
            .info-box .item { display: flex; align-items: center; gap: 8px; }
            .info-box .item .label { font-size: 0.7rem; color: #64748b; }
            .info-box .item .value { font-size: 0.95rem; font-weight: 800; color: #0f172a; }
            .table-wrap { overflow-x: auto; border-radius: 14px; border: 1px solid #e2e8f0; box-shadow: 0 2px 8px rgba(0,0,0,0.04); overflow: hidden; }
            table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
            th, td { padding: 12px 14px; text-align: center; vertical-align: middle; border: 1px solid #e2e8f0; }
            th { background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%); color: #475569; font-weight: 800; font-size: 0.75rem; }
            tr:nth-child(even) td { background: #fafafa; }
            tr:nth-child(odd) td { background: #fff; }
            .badge { display: inline-block; padding: 5px 12px; border-radius: 10px; font-size: 0.72rem; font-weight: 800; }
            .badge-green { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
            .badge-blue { background: #dbeafe; color: #1e40af; border: 1px solid #93c5fd; }
            .badge-yellow { background: #fef9c3; color: #854d0e; border: 1px solid #fde047; }
            .badge-health-ok { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
            .badge-health-warn { background: #fef9c3; color: #854d0e; border: 1px solid #fde047; }
            .badge-health-critical { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
            .summary-row td { background: #eff6ff !important; font-weight: 800; color: #1e40af; border-top: 2px solid #93c5fd; }
            .stat-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; margin-bottom: 28px; }
            @media (max-width: 900px) { .stat-cards { grid-template-columns: repeat(2, 1fr); } }
            .stat-card { padding: 20px 16px; border-radius: 14px; text-align: center; color: #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.12); }
            .stat-card .num { font-size: 1.9rem; font-weight: 900; line-height: 1.2; }
            .stat-card .label { font-size: 0.72rem; opacity: 0.95; margin-top: 6px; line-height: 1.4; }
            .dir-ltr { direction: ltr; }
            .report-footer { padding: 12px 24px; font-size: 0.7rem; color: #64748b; border-top: 1px solid #e2e8f0; background: #fafafa; margin: 24px -32px 0 -32px; display: flex; justify-content: space-between; align-items: center; }
            @media print { .report-footer .page-info::after { content: ' | صفحه ' counter(page) ' از ' counter(pages); } }
            @page { margin: 18mm; }
            .top-performers { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1px solid #fde68a; border-radius: 12px; padding: 16px 20px; margin-bottom: 20px; display: flex; flex-wrap: wrap; gap: 16px 24px; }
            .top-performers .title { font-size: 0.8rem; font-weight: 800; color: #92400e; margin-bottom: 8px; width: 100%; }
            .top-performers .item { display: flex; align-items: center; gap: 10px; background: #fff; padding: 8px 14px; border-radius: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
            .top-performers .item .rank { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 0.75rem; }
            .top-performers .item .rank.gold { background: linear-gradient(135deg, #fbbf24, #f59e0b); color: #fff; }
            .top-performers .item .rank.silver { background: linear-gradient(135deg, #94a3b8, #64748b); color: #fff; }
            .top-performers .item .rank.bronze { background: linear-gradient(135deg, #fdba74, #ea580c); color: #fff; }
            .section-title { font-size: 0.9rem; font-weight: 800; color: #334155; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
        `;

        let html = '';

        if (activeTab === 'REPORTS' || activeTab === 'LOGS') {
            const dataToPrint = filteredData;
            const columns = currentSchema.columns;
            if (!dataToPrint.length || !columns.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }

            const formatPrintValue = (item: any, column: { key: string; type?: string }) => {
                const rawValue = item[column.key];
                if (rawValue === null || rawValue === undefined || rawValue === '') return '---';
                if (column.type === 'date') {
                    const date = new Date(rawValue);
                    return isNaN(date.getTime()) ? '---' : date.toLocaleDateString('fa-IR');
                }
                if (column.type === 'datetime') {
                    const date = new Date(rawValue);
                    return isNaN(date.getTime()) ? '---' : date.toLocaleString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
                }
                return String(rawValue);
            };

            const headerCells = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
            const bodyRows = dataToPrint.map((item, idx) => {
                const cells = columns.map((col) => {
                    if (col.type === 'status') {
                        const v = item[col.key] || 'بازبینی';
                        const cls = v === 'اتمام یافته' ? 'badge-green' : v === 'ارسال به cmms' ? 'badge-blue' : 'badge-yellow';
                        return `<td><span class="badge ${cls}">${escapeHtml(v)}</span></td>`;
                    }
                    return `<td class="${col.type === 'datetime' ? 'dir-ltr' : ''}">${escapeHtml(formatPrintValue(item, col))}</td>`;
                }).join('');
                return `<tr><td>${idx + 1}</td>${cells}</tr>`;
            }).join('');

            const statusCounts = activeTab === 'REPORTS' ? {
                done: dataToPrint.filter((r: any) => r.status === 'اتمام یافته').length,
                cmms: dataToPrint.filter((r: any) => r.status === 'ارسال به cmms').length,
                review: dataToPrint.filter((r: any) => !r.status || r.status === 'بازبینی').length,
            } : null;
            const uniqueUsers = activeTab === 'LOGS' ? new Set(dataToPrint.map((r: any) => r.user_code || r.user_name)).size : 0;
            const infoBox = activeTab === 'REPORTS' && statusCounts
                ? `<div class="info-box"><div class="item"><span class="label">اتمام یافته</span><span class="value">${statusCounts.done}</span></div><div class="item"><span class="label">ارسال به CMMS</span><span class="value">${statusCounts.cmms}</span></div><div class="item"><span class="label">در حال بازبینی</span><span class="value">${statusCounts.review}</span></div></div>`
                : activeTab === 'LOGS'
                ? `<div class="info-box"><div class="item"><span class="label">تعداد ورود</span><span class="value">${dataToPrint.length}</span></div><div class="item"><span class="label">کاربران منحصر به فرد</span><span class="value">${uniqueUsers}</span></div></div>`
                : '';

            html = `
            <!doctype html>
            <html lang="fa" dir="rtl">
            <head><meta charset="utf-8" /><title>${escapeHtml(reportTitle)}</title><style>${baseStyles}</style></head>
            <body>
                <div class="report-page">
                    <div class="report-header">
                        <h1>${escapeHtml(reportTitle)}</h1>
                        <div class="subtitle">گزارش تولید شده توسط سیستم چک‌لیست هوشمند</div>
                        <div class="meta">
                            <span>تاریخ چاپ: ${escapeHtml(printDateStr)}</span>
                            <span>بازه گزارش: ${escapeHtml(dateRangeShamsiPrint)}</span>
                            <span>تعداد کل: ${dataToPrint.length} رکورد</span>
                            ${activeTab === 'LOGS' ? `<span>کاربران منحصر به فرد: ${uniqueUsers}</span>` : statusCounts ? `<span>اتمام: ${statusCounts.done} | CMMS: ${statusCounts.cmms} | بازبینی: ${statusCounts.review}</span>` : ''}
                        </div>
                    </div>
                    <div class="report-body">
                        ${infoBox}
                        <div class="section-title">جدول داده‌ها</div>
                        <div class="table-wrap"><table><thead><tr><th>#</th>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>
                    </div>
                </div>
                <div class="report-footer"><span>${escapeHtml(reportTitle)}</span><span class="page-info">${escapeHtml(printDateStr)}</span></div>
            </body></html>`;
        } else if (activeTab === 'EQUIPMENT_HEALTH') {
            const { items, summary } = calculateEquipmentHealth();
            let filteredByWidget = items;
            if (healthFilter === 'HEALTHY') filteredByWidget = items.filter((i: any) => i.healthScore >= 90);
            else if (healthFilter === 'WARNING') filteredByWidget = items.filter((i: any) => i.healthScore >= 70 && i.healthScore < 90);
            else if (healthFilter === 'CRITICAL') filteredByWidget = items.filter((i: any) => i.healthScore < 70);
            const dataToPrint = processData(filteredByWidget);
            if (!dataToPrint.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }

            const statCards = `
                <div class="stat-card" style="background: linear-gradient(135deg,#3b82f6,#6366f1);"><div class="num">${summary.totalEquipments}</div><div class="label">تعداد تجهیزات</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#22c55e,#16a34a);"><div class="num">${summary.healthyEquipments}</div><div class="label">سالم (≥۹۰٪)</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#f59e0b,#d97706);"><div class="num">${summary.warningEquipments}</div><div class="label">هشدار (۷۰–۹۰٪)</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#ef4444,#dc2626);"><div class="num">${summary.criticalEquipments}</div><div class="label">بحرانی (&lt;۷۰٪)</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#8b5cf6,#7c3aed);"><div class="num">${summary.avgScore}%</div><div class="label">میانگین سلامت</div></div>
            `;

            const bodyRows = dataToPrint.map((item, idx) => {
                const badgeClass = item.healthScore >= 90 ? 'badge-health-ok' : item.healthScore >= 70 ? 'badge-health-warn' : 'badge-health-critical';
                return `<tr>
                    <td>${idx + 1}</td>
                    <td style="text-align:right;font-weight:700">${escapeHtml(item.name)}</td>
                    <td class="dir-ltr">${escapeHtml(item.id)}</td>
                    <td>${item.totalInspections}</td>
                    <td style="color:#dc2626;font-weight:700">${item.totalFails}</td>
                    <td><span class="badge ${badgeClass}">${item.healthScore}%</span></td>
                </tr>`;
            }).join('');

            html = `
            <!doctype html>
            <html lang="fa" dir="rtl">
            <head><meta charset="utf-8" /><title>${escapeHtml(reportTitle)}</title><style>${baseStyles}</style></head>
            <body>
                <div class="report-page">
                    <div class="report-header">
                        <h1>${escapeHtml(reportTitle)}</h1>
                        <div class="subtitle">تحلیل سلامت تجهیزات بر اساس بازرسی‌های ثبت شده</div>
                        <div class="meta">
                            <span>تاریخ چاپ: ${escapeHtml(printDateStr)}</span>
                            <span>بازه گزارش: ${escapeHtml(dateRangeShamsiPrint)}</span>
                            <span>تعداد تجهیزات: ${dataToPrint.length}</span>
                            <span>میانگین سلامت کل: ${summary.avgScore}%</span>
                        </div>
                    </div>
                    <div class="report-body">
                        <div class="section-title">خلاصه وضعیت</div>
                        <div class="stat-cards">${statCards}</div>
                        <div class="section-title">جدول جزئیات تجهیزات</div>
                        <div class="table-wrap"><table>
                            <thead><tr><th>#</th><th>نام تجهیز</th><th>کد تجهیز</th><th>تعداد بازرسی</th><th>خرابی</th><th>امتیاز سلامت</th></tr></thead>
                            <tbody>${bodyRows}</tbody>
                        </table></div>
                    </div>
                </div>
                <div class="report-footer"><span>${escapeHtml(reportTitle)}</span><span class="page-info">${escapeHtml(printDateStr)}</span></div>
            </body></html>`;
        } else if (activeTab === 'ACTIVITY') {
            const { sortedUsers, dailyTotals, daysCount } = calculateActivityMatrix();
            const dataToPrint = processData(sortedUsers);
            if (!dataToPrint.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }

            const dayHeaders = Array.from({ length: daysCount }, (_, i) => `<th style="min-width:28px">${i + 1}</th>`).join('');
            const totalRow = Array.from({ length: daysCount }, (_, i) => `<td class="summary-row">${dailyTotals[i + 1] || 0}</td>`).join('');
            const grandTotal = Object.values(dailyTotals).reduce((a, b) => a + b, 0);
            const dailyTrendPrint = Array.from({ length: daysCount }, (_, i) => ({ day: i + 1, count: dailyTotals[i + 1] || 0 }));
            const maxDailyPrint = Math.max(...dailyTrendPrint.map(d => d.count), 5);
            const denomPrint = daysCount > 1 ? daysCount - 1 : 1;
            const svgPointsPrint = dailyTrendPrint.map((d, index) => {
                const x = 100 - ((index / denomPrint) * 100);
                const y = 100 - ((d.count / maxDailyPrint) * 85);
                return `${x},${y}`;
            }).join(' ');
            const xLabelsPrint = dailyTrendPrint.filter((_, i) => (i + 1) % 2 === 1 || i === daysCount - 1).map(d => { const idx = d.day - 1; const x = 100 - ((idx / denomPrint) * 100); return `<text x="${x}" y="108" font-size="7" fill="#64748b" text-anchor="middle" font-family="Vazirmatn,Tahoma,sans-serif">${d.day}</text>`; }).join('');
            const trendChartPrint = `<div class="section-title">روند بازرسی‌های روزانه</div><div class="table-wrap" style="margin-bottom:16px;background:#f8fafc;padding:12px;border-radius:12px;"><svg viewBox="0 -5 100 110" preserveAspectRatio="xMidYMid meet" style="width:100%;height:160px;"><defs><linearGradient id="printRedGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ef4444" stop-opacity="0.3"/><stop offset="100%" stop-color="#ef4444" stop-opacity="0"/></linearGradient></defs><path d="M100,100 ${svgPointsPrint} L0,100 Z" fill="url(#printRedGrad)"/><polyline points="${svgPointsPrint}" fill="none" stroke="#ef4444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>${xLabelsPrint}</svg></div>`;

            const bodyRows = dataToPrint.map((user, idx) => {
                const dayCells = Array.from({ length: daysCount }, (_, i) => {
                    const count = user.days?.[i + 1] || 0;
                    return `<td style="${count > 0 ? 'background:#dcfce7;color:#166534;font-weight:700' : ''}">${count || '-'}</td>`;
                }).join('');
                const rankBadge = idx < 3 ? ` style="background:${idx === 0 ? '#fef08a' : idx === 1 ? '#e2e8f0' : '#fed7aa'};padding:2px 8px;border-radius:8px;font-weight:800"` : '';
                return `<tr>
                    <td${rankBadge}>${idx + 1}</td>
                    <td style="text-align:right;font-weight:700">${escapeHtml(user.name)}</td>
                    ${dayCells}
                    <td class="summary-row">${user.total}</td>
                </tr>`;
            }).join('');

            html = `
            <!doctype html>
            <html lang="fa" dir="rtl">
            <head><meta charset="utf-8" /><title>${escapeHtml(reportTitle)}</title><style>${baseStyles} .activity-table th { font-size: 0.7rem; } @page { size: landscape; margin: 18mm; } .activity-table-wrap { overflow-x: visible !important; } .activity-table-wrap table { width: max-content; min-width: 100%; }</style></head>
            <body>
                <div class="report-page">
                    <div class="report-header">
                        <h1>${escapeHtml(reportTitle)}</h1>
                        <div class="subtitle">عملکرد روزانه بازرسین در بازه گزارش</div>
                        <div class="meta">
                            <span>تاریخ چاپ: ${escapeHtml(printDateStr)}</span>
                            <span>بازه گزارش: ${escapeHtml(dateRangeShamsiPrint)}</span>
                            <span>مجموع بازرسی‌ها: ${grandTotal}</span>
                            <span>تعداد بازرس: ${dataToPrint.length}</span>
                        </div>
                    </div>
                    <div class="report-body">
                        ${trendChartPrint}
                        <div class="section-title">ماتریس عملکرد روزانه (ستون‌ها: روزهای ماه)</div>
                        <div class="table-wrap activity-table-wrap"><table class="activity-table">
                            <thead><tr><th>#</th><th>نام بازرس</th>${dayHeaders}<th>مجموع</th></tr></thead>
                            <tbody>${bodyRows}
                            <tr><td></td><td class="summary-row" style="text-align:right">مجموع کل</td>${totalRow}<td class="summary-row">${grandTotal}</td></tr>
                            </tbody>
                        </table></div>
                    </div>
                </div>
                <div class="report-footer"><span>${escapeHtml(reportTitle)}</span><span class="page-info">${escapeHtml(printDateStr)}</span></div>
            </body></html>`;
        } else {
            setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
            return;
        }

        const printWindow = window.open('', '_blank', 'width=1200,height=900');
        if (!printWindow) {
            setStatusMessage({ type: 'error', text: 'امکان باز کردن پنجره چاپ وجود ندارد.' });
            return;
        }
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 350);
    };

    const handleDownloadPDF = () => {
        const escapeHtml = (value: string) =>
            String(value ?? '')
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('"', '&quot;')
                .replaceAll("'", '&#39;');

        const nameMap: Record<string, string> = {
            REPORTS: 'گزارشات بازرسی',
            LOGS: 'لاگ ورود کاربران',
            EQUIPMENT_HEALTH: 'وضعیت تجهیزات',
            ACTIVITY: 'عملکرد کاربران',
        };

        const now = new Date();
        const reportTitle = nameMap[activeTab] || 'گزارش';
        const printDateStr = now.toLocaleString('fa-IR', { dateStyle: 'long', timeStyle: 'short' });
        const dateRangeShamsi = `${toShamsi(reportDateRange.start)} تا ${toShamsi(reportDateRange.end)}`;

        // استایل‌های حرفه‌ای و رنگی برای ارائه به مدیران
        const pdfStyles = `
            @font-face { font-family: 'Vazirmatn'; src: url('${window.location.origin}/fonts/Vazirmatn-wght.woff2') format('woff2'); font-weight: 100 900; }
            * { box-sizing: border-box; }
            body { font-family: 'Vazirmatn', Tahoma, sans-serif; margin: 0; padding: 0; color: #1e293b; background: #fff; }
            .pdf-root { padding: 24px 28px; width: 210mm; min-height: 297mm; }
            .pdf-cover { background: linear-gradient(135deg, #7f1d1d 0%, #b91c1c 50%, #dc2626 100%); color: #fff; padding: 32px 36px; border-radius: 16px; margin-bottom: 28px; box-shadow: 0 10px 40px rgba(127,29,29,0.3); }
            .pdf-cover h1 { margin: 0 0 8px; font-size: 1.9rem; font-weight: 900; }
            .pdf-cover .sub { font-size: 0.9rem; opacity: 0.95; margin-bottom: 16px; }
            .pdf-cover .meta { font-size: 0.8rem; display: flex; flex-wrap: wrap; gap: 8px 20px; }
            .pdf-cover .meta span { background: rgba(255,255,255,0.2); padding: 6px 12px; border-radius: 8px; }
            .pdf-cover .line { height: 3px; background: rgba(255,255,255,0.4); margin: 16px 0; border-radius: 2px; }
            .pdf-section { margin-bottom: 24px; }
            .pdf-section-title { font-size: 1rem; font-weight: 900; color: #0f172a; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 3px solid #7f1d1d; }
            .pdf-info-cards { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
            .pdf-info-card { background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%); border: 2px solid #fecaca; border-radius: 12px; padding: 14px 20px; flex: 1; min-width: 120px; }
            .pdf-info-card .l { font-size: 0.68rem; color: #991b1b; font-weight: 700; }
            .pdf-info-card .v { font-size: 1.1rem; font-weight: 900; color: #7f1d1d; }
            .pdf-table-wrap { border-radius: 12px; overflow: hidden; border: 2px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
            table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
            th, td { padding: 12px 14px; text-align: center; vertical-align: middle; border: 1px solid #e2e8f0; }
            th { background: linear-gradient(180deg, #7f1d1d 0%, #991b1b 100%); color: #fff; font-weight: 800; font-size: 0.78rem; }
            tr:nth-child(even) td { background: #fafafa; }
            .badge { display: inline-block; padding: 6px 14px; border-radius: 10px; font-size: 0.75rem; font-weight: 800; }
            .badge-green { background: #22c55e; color: #fff; }
            .badge-blue { background: #3b82f6; color: #fff; }
            .badge-yellow { background: #eab308; color: #1e293b; }
            .badge-health-ok { background: #22c55e; color: #fff; }
            .badge-health-warn { background: #f59e0b; color: #fff; }
            .badge-health-critical { background: #ef4444; color: #fff; }
            .summary-row td { background: #fef2f2 !important; font-weight: 800; color: #7f1d1d; border-top: 3px solid #fecaca; }
            .stat-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 24px; }
            .stat-card { padding: 20px 14px; border-radius: 14px; text-align: center; color: #fff; box-shadow: 0 6px 20px rgba(0,0,0,0.15); }
            .stat-card .num { font-size: 2rem; font-weight: 900; }
            .stat-card .label { font-size: 0.7rem; opacity: 0.95; margin-top: 6px; }
            .dir-ltr { direction: ltr; }
            .pdf-footer { margin-top: 24px; padding: 14px 20px; background: #f8fafc; border-radius: 10px; font-size: 0.75rem; color: #64748b; border: 1px solid #e2e8f0; }
            .top-performers { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 2px solid #fcd34d; border-radius: 14px; padding: 20px; margin-bottom: 20px; }
            .top-performers .title { font-size: 0.9rem; font-weight: 900; color: #92400e; margin-bottom: 12px; }
            .top-performers .item { display: inline-flex; align-items: center; gap: 10px; background: #fff; padding: 10px 16px; border-radius: 12px; margin: 6px 6px 6px 0; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
            .top-performers .item .rank { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 0.85rem; }
            .top-performers .item .rank.gold { background: linear-gradient(135deg, #fbbf24, #f59e0b); color: #fff; }
            .top-performers .item .rank.silver { background: linear-gradient(135deg, #94a3b8, #64748b); color: #fff; }
            .top-performers .item .rank.bronze { background: linear-gradient(135deg, #fdba74, #ea580c); color: #fff; }
            .pdf-trend-chart { margin-bottom: 16px; }
            .pdf-trend-chart .chart-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 12px 20px 12px; overflow: visible; }
            .pdf-trend-chart .trend-svg { width: 100%; height: 160px; overflow: visible; }
            .pdf-root-landscape { width: 297mm !important; min-height: 210mm !important; }
            .pdf-root-landscape .pdf-table-wrap { overflow: visible !important; }
            .pdf-root-landscape .pdf-table-wrap table { width: max-content; min-width: 100%; table-layout: auto; }
            .pdf-root-landscape .pdf-table-wrap th, .pdf-root-landscape .pdf-table-wrap td { padding: 6px 4px; font-size: 0.7rem; }
        `;

        let bodyContent = '';

        if (activeTab === 'REPORTS' || activeTab === 'LOGS') {
            const dataToPrint = filteredData;
            const columns = currentSchema.columns;
            if (!dataToPrint.length || !columns.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }
            const formatPrintValue = (item: any, column: { key: string; type?: string }) => {
                const rawValue = item[column.key];
                if (rawValue === null || rawValue === undefined || rawValue === '') return '---';
                if (column.type === 'date') {
                    const date = new Date(rawValue);
                    return isNaN(date.getTime()) ? '---' : date.toLocaleDateString('fa-IR');
                }
                if (column.type === 'datetime') {
                    const date = new Date(rawValue);
                    return isNaN(date.getTime()) ? '---' : date.toLocaleString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
                }
                return String(rawValue);
            };
            const headerCells = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('');
            const bodyRows = dataToPrint.map((item, idx) => {
                const cells = columns.map((col) => {
                    if (col.type === 'status') {
                        const v = item[col.key] || 'بازبینی';
                        const cls = v === 'اتمام یافته' ? 'badge-green' : v === 'ارسال به cmms' ? 'badge-blue' : 'badge-yellow';
                        return `<td><span class="badge ${cls}">${escapeHtml(v)}</span></td>`;
                    }
                    return `<td class="${col.type === 'datetime' ? 'dir-ltr' : ''}">${escapeHtml(formatPrintValue(item, col))}</td>`;
                }).join('');
                return `<tr><td>${idx + 1}</td>${cells}</tr>`;
            }).join('');
            const statusCounts = activeTab === 'REPORTS' ? { done: dataToPrint.filter((r: any) => r.status === 'اتمام یافته').length, cmms: dataToPrint.filter((r: any) => r.status === 'ارسال به cmms').length, review: dataToPrint.filter((r: any) => !r.status || r.status === 'بازبینی').length } : null;
            const uniqueUsers = activeTab === 'LOGS' ? new Set(dataToPrint.map((r: any) => r.user_code || r.user_name)).size : 0;
            const infoCards = activeTab === 'REPORTS' && statusCounts
                ? `<div class="pdf-info-cards"><div class="pdf-info-card"><div class="l">اتمام یافته</div><div class="v">${statusCounts.done}</div></div><div class="pdf-info-card"><div class="l">ارسال به CMMS</div><div class="v">${statusCounts.cmms}</div></div><div class="pdf-info-card"><div class="l">در حال بازبینی</div><div class="v">${statusCounts.review}</div></div></div>`
                : activeTab === 'LOGS' ? `<div class="pdf-info-cards"><div class="pdf-info-card"><div class="l">تعداد ورود</div><div class="v">${dataToPrint.length}</div></div><div class="pdf-info-card"><div class="l">کاربران منحصر به فرد</div><div class="v">${uniqueUsers}</div></div></div>` : '';
            bodyContent = `<div class="pdf-root" dir="rtl">
                <div class="pdf-cover"><h1>${escapeHtml(reportTitle)}</h1><div class="sub">گزارش مدیریتی | سیستم چک‌لیست هوشمند</div><div class="line"></div><div class="meta"><span>تاریخ تهیه: ${escapeHtml(printDateStr)}</span><span>بازه: ${escapeHtml(dateRangeShamsi)}</span><span>تعداد: ${dataToPrint.length} رکورد</span></div></div>
                <div class="pdf-section">${infoCards}<div class="pdf-section-title">جدول داده‌ها</div><div class="pdf-table-wrap"><table><thead><tr><th>#</th>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div></div>
                <div class="pdf-footer">${escapeHtml(reportTitle)} • ${escapeHtml(printDateStr)}</div></div>`;
        } else if (activeTab === 'EQUIPMENT_HEALTH') {
            const { items, summary } = calculateEquipmentHealth();
            let filteredByWidget = items;
            if (healthFilter === 'HEALTHY') filteredByWidget = items.filter((i: any) => i.healthScore >= 90);
            else if (healthFilter === 'WARNING') filteredByWidget = items.filter((i: any) => i.healthScore >= 70 && i.healthScore < 90);
            else if (healthFilter === 'CRITICAL') filteredByWidget = items.filter((i: any) => i.healthScore < 70);
            const dataToPrint = processData(filteredByWidget);
            if (!dataToPrint.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }
            const statCards = `<div class="stat-card" style="background: linear-gradient(135deg,#3b82f6,#6366f1);"><div class="num">${summary.totalEquipments}</div><div class="label">تعداد تجهیزات</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#22c55e,#16a34a);"><div class="num">${summary.healthyEquipments}</div><div class="label">سالم ≥۹۰٪</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#f59e0b,#d97706);"><div class="num">${summary.warningEquipments}</div><div class="label">هشدار ۷۰–۹۰٪</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#ef4444,#dc2626);"><div class="num">${summary.criticalEquipments}</div><div class="label">بحرانی &lt;۷۰٪</div></div>
                <div class="stat-card" style="background: linear-gradient(135deg,#8b5cf6,#7c3aed);"><div class="num">${summary.avgScore}%</div><div class="label">میانگین سلامت</div></div>`;
            const bodyRows = dataToPrint.map((item, idx) => {
                const badgeClass = item.healthScore >= 90 ? 'badge-health-ok' : item.healthScore >= 70 ? 'badge-health-warn' : 'badge-health-critical';
                return `<tr><td>${idx + 1}</td><td style="text-align:right;font-weight:700">${escapeHtml(item.name)}</td><td class="dir-ltr">${escapeHtml(item.id)}</td><td>${item.totalInspections}</td><td style="color:#dc2626;font-weight:700">${item.totalFails}</td><td><span class="badge ${badgeClass}">${item.healthScore}%</span></td></tr>`;
            }).join('');
            bodyContent = `<div class="pdf-root" dir="rtl">
                <div class="pdf-cover"><h1>${escapeHtml(reportTitle)}</h1><div class="sub">تحلیل سلامت تجهیزات | گزارش مدیریتی</div><div class="line"></div><div class="meta"><span>تاریخ: ${escapeHtml(printDateStr)}</span><span>بازه: ${escapeHtml(dateRangeShamsi)}</span><span>میانگین سلامت: ${summary.avgScore}%</span></div></div>
                <div class="pdf-section"><div class="pdf-section-title">خلاصه وضعیت</div><div class="stat-cards">${statCards}</div></div>
                <div class="pdf-section"><div class="pdf-section-title">جدول جزئیات تجهیزات</div><div class="pdf-table-wrap"><table><thead><tr><th>#</th><th>نام تجهیز</th><th>کد</th><th>بازرسی</th><th>خرابی</th><th>سلامت</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div>
                <div class="pdf-footer">${escapeHtml(reportTitle)} • ${escapeHtml(printDateStr)}</div></div>`;
        } else if (activeTab === 'ACTIVITY') {
            const { sortedUsers, dailyTotals, daysCount } = calculateActivityMatrix();
            const dataToPrint = processData(sortedUsers);
            if (!dataToPrint.length) {
                setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
                return;
            }
            const dayHeaders = Array.from({ length: daysCount }, (_, i) => `<th style="min-width:20px;font-size:0.65rem">${i + 1}</th>`).join('');
            const totalRow = Array.from({ length: daysCount }, (_, i) => `<td class="summary-row">${dailyTotals[i + 1] || 0}</td>`).join('');
            const grandTotal = Object.values(dailyTotals).reduce((a, b) => a + b, 0);
            const dailyTrend = Array.from({ length: daysCount }, (_, i) => ({ day: i + 1, count: dailyTotals[i + 1] || 0 }));
            const maxDaily = Math.max(...dailyTrend.map(d => d.count), 5);
            const denom = daysCount > 1 ? daysCount - 1 : 1;
            const svgPoints = dailyTrend.map((d, index) => {
                const x = 100 - ((index / denom) * 100);
                const y = 100 - ((d.count / maxDaily) * 85);
                return `${x},${y}`;
            }).join(' ');
            const xLabels = dailyTrend.filter((_, i) => (i + 1) % 2 === 1 || i === daysCount - 1).map(d => { const idx = d.day - 1; const x = 100 - ((idx / denom) * 100); return `<text x="${x}" y="108" font-size="7" fill="#64748b" text-anchor="middle" font-family="Vazirmatn,Tahoma,sans-serif">${d.day}</text>`; }).join('');
            const trendChartSvg = `<div class="pdf-trend-chart"><div class="pdf-section-title">روند بازرسی‌های روزانه</div><div class="chart-box"><svg viewBox="0 -5 100 110" preserveAspectRatio="xMidYMid meet" class="trend-svg"><defs><linearGradient id="pdfRedGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ef4444" stop-opacity="0.3"/><stop offset="100%" stop-color="#ef4444" stop-opacity="0"/></linearGradient></defs><path d="M100,100 ${svgPoints} L0,100 Z" fill="url(#pdfRedGrad)"/><polyline points="${svgPoints}" fill="none" stroke="#ef4444" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>${xLabels}</svg></div></div>`;
            const bodyRows = dataToPrint.map((user, idx) => {
                const dayCells = Array.from({ length: daysCount }, (_, i) => {
                    const count = user.days?.[i + 1] || 0;
                    return `<td style="${count > 0 ? 'background:#dcfce7;color:#166534;font-weight:700' : ''}">${count || '-'}</td>`;
                }).join('');
                const rankBadge = idx < 3 ? ` style="background:${idx === 0 ? '#fef08a' : idx === 1 ? '#e2e8f0' : '#fed7aa'};padding:2px 8px;border-radius:8px;font-weight:800"` : '';
                return `<tr><td${rankBadge}>${idx + 1}</td><td style="text-align:right;font-weight:700">${escapeHtml(user.name)}</td>${dayCells}<td class="summary-row">${user.total}</td></tr>`;
            }).join('');
            bodyContent = `<div class="pdf-root pdf-root-landscape" dir="rtl">
                <div class="pdf-cover"><h1>${escapeHtml(reportTitle)}</h1><div class="sub">عملکرد روزانه بازرسین | گزارش مدیریتی</div><div class="line"></div><div class="meta"><span>تاریخ: ${escapeHtml(printDateStr)}</span><span>بازه: ${escapeHtml(dateRangeShamsi)}</span><span>مجموع بازرسی: ${grandTotal}</span><span>تعداد بازرس: ${dataToPrint.length}</span></div></div>
                <div class="pdf-section">${trendChartSvg}<div class="pdf-section-title">ماتریس عملکرد روزانه</div><div class="pdf-table-wrap"><table><thead><tr><th>#</th><th>نام بازرس</th>${dayHeaders}<th>مجموع</th></tr></thead><tbody>${bodyRows}<tr><td></td><td class="summary-row" style="text-align:right">مجموع کل</td>${totalRow}<td class="summary-row">${grandTotal}</td></tr></tbody></table></div></div>
                <div class="pdf-footer">${escapeHtml(reportTitle)} • ${escapeHtml(printDateStr)}</div></div>`;
        } else {
            setStatusMessage({ type: 'error', text: 'داده‌ای برای چاپ وجود ندارد.' });
            return;
        }

        if (activeTab === 'REPORTS' || activeTab === 'LOGS' || activeTab === 'ACTIVITY') {
            const printStyles = activeTab === 'ACTIVITY' ? pdfStyles + '\n@page { size: landscape; margin: 18mm; }' : pdfStyles;
            const fullHtml = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(reportTitle)}</title><style>${printStyles}</style></head><body>${bodyContent}</body></html>`;
            const printWindow = window.open('', '_blank', activeTab === 'ACTIVITY' ? 'width=1400,height=900' : 'width=900,height=800');
            if (!printWindow) {
                setStatusMessage({ type: 'error', text: 'امکان باز کردن پنجره وجود ندارد. لطفاً pop-up را مجاز کنید.' });
                return;
            }
            printWindow.document.open();
            printWindow.document.write(fullHtml);
            printWindow.document.close();
            printWindow.focus();
            setStatusMessage({ type: 'success', text: 'برای ذخیره PDF، در پنجره چاپ گزینه «ذخیره به عنوان PDF» را انتخاب کنید.' });
            setTimeout(() => {
                printWindow.print();
                setTimeout(() => printWindow.close(), 500);
            }, 400);
            return;
        }

        const isLandscape = false;
        const wrapper = document.createElement('div');
        wrapper.setAttribute('dir', 'rtl');
        wrapper.style.cssText = isLandscape
            ? 'position:fixed;top:0;left:0;width:1123px;min-height:794px;background:#fff !important;z-index:9999;overflow:auto;box-sizing:border-box;color:#1e293b !important;'
            : 'position:fixed;top:0;left:0;width:794px;min-height:1123px;background:#fff !important;z-index:9999;overflow:auto;box-sizing:border-box;color:#1e293b !important;';
        wrapper.innerHTML = `<style>${pdfStyles}</style>${bodyContent}`;
        document.body.appendChild(wrapper);

        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.75);display:flex;align-items:center;justify-content:center;z-index:10000;color:#fff;font-family:Vazirmatn,Tahoma,sans-serif;font-size:1.1rem;font-weight:700;';
        overlay.innerHTML = '<div style="text-align:center"><div style="width:48px;height:48px;border:3px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;animation:pdfSpin 0.8s linear infinite;margin:0 auto 12px"></div>در حال ایجاد PDF...</div>';
        const styleEl = document.createElement('style');
        styleEl.textContent = '@keyframes pdfSpin { to { transform: rotate(360deg); } }';
        document.head.appendChild(styleEl);
        document.body.appendChild(overlay);

        const filename = `${reportTitle.replace(/\s/g, '_')}_${now.toISOString().slice(0, 10)}.pdf`;

        const cleanup = () => {
            if (wrapper.parentNode) document.body.removeChild(wrapper);
            if (overlay.parentNode) document.body.removeChild(overlay);
            if (styleEl.parentNode) document.head.removeChild(styleEl);
        };

        setTimeout(() => {
            const darkBefore = document.documentElement.classList.contains('dark');
            if (darkBefore) document.documentElement.classList.remove('dark');
            html2canvas(wrapper, {
                scale: 2,
                useCORS: true,
                allowTaint: true,
                logging: false,
                backgroundColor: '#ffffff',
                onclone: (clonedDoc, clonedEl) => {
                    clonedDoc.body.style.backgroundColor = '#ffffff';
                    clonedDoc.documentElement.style.backgroundColor = '#ffffff';
                    clonedEl.style.backgroundColor = '#ffffff';
                    clonedEl.style.color = '#1e293b';
                },
            })
                .then((canvas) => {
                    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: isLandscape ? 'landscape' : 'portrait' });
                    const pdfW = pdf.internal.pageSize.getWidth();
                    const pdfH = pdf.internal.pageSize.getHeight();
                    const margin = 8;
                    const contentW = pdfW - margin * 2;
                    const contentH = (canvas.height * contentW) / canvas.width;
                    const pageHeight = pdfH - margin * 2;

                    if (contentH <= pageHeight) {
                        pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', margin, margin, contentW, contentH);
                    } else {
                        const pxPageHeight = (canvas.width * pageHeight) / contentW;
                        let drawn = 0;
                        while (drawn < canvas.height) {
                            const sourceH = Math.min(pxPageHeight, canvas.height - drawn);
                            const pageCanvas = document.createElement('canvas');
                            pageCanvas.width = canvas.width;
                            pageCanvas.height = sourceH;
                            const ctx = pageCanvas.getContext('2d')!;
                            ctx.drawImage(canvas, 0, drawn, canvas.width, sourceH, 0, 0, canvas.width, sourceH);
                            const imgH = (sourceH * contentW) / canvas.width;
                            if (drawn > 0) pdf.addPage();
                            pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', margin, margin, contentW, imgH);
                            drawn += sourceH;
                        }
                    }

                    pdf.save(filename);
                    if (darkBefore) document.documentElement.classList.add('dark');
                    cleanup();
                    setStatusMessage({ type: 'success', text: 'فایل PDF با موفقیت دانلود شد.' });
                })
                .catch((err: Error) => {
                    if (darkBefore) document.documentElement.classList.add('dark');
                    cleanup();
                    setStatusMessage({ type: 'error', text: `خطا در ایجاد PDF: ${err.message}` });
                });
        }, 800);
    };

    // ... (handleExportExcel, toggleSelect, selectAll) ...
    const handleExportExcel = async () => {
        // ... same code ...
        let dataToExport: any[] = [];
        let columns: any[] = [];

        if (activeTab === 'REPORTS' || activeTab === 'LOGS') {
            dataToExport = filteredData;
            columns = currentSchema.columns;
        } else if (activeTab === 'EQUIPMENT_HEALTH') {
            const { items } = calculateEquipmentHealth();
            dataToExport = items;
            columns = [
                { key: 'name', label: 'نام تجهیز' },
                { key: 'id', label: 'کد تجهیز' },
                { key: 'totalInspections', label: 'تعداد بازرسی' },
                { key: 'totalFails', label: 'خرابی ثبت شده' },
                { key: 'healthScore', label: 'امتیاز سلامت (%)' },
            ];
        } else if (activeTab === 'ACTIVITY') {
            const { sortedUsers } = calculateActivityMatrix();
            dataToExport = sortedUsers;
            columns = [
                { key: 'name', label: 'نام بازرس' },
                { key: 'total', label: 'مجموع گزارشات' },
            ];
        }

        if (!dataToExport || dataToExport.length === 0) {
            setStatusMessage({ type: 'error', text: 'داده‌ای برای خروجی وجود ندارد.' });
            return;
        }

        const excelRows = dataToExport.map(item => {
            const row: any = {};
            columns.forEach(col => {
                let val = item[col.key];
                if (col.type === 'date' && val) {
                    val = new Date(val).toLocaleDateString('fa-IR');
                } else if (col.type === 'datetime' && val) {
                    val = new Date(val).toLocaleString('fa-IR', { 
                        year: 'numeric', month: '2-digit', day: '2-digit', 
                        hour: '2-digit', minute: '2-digit' 
                    });
                } else if (col.type === 'status' && !val) {
                    val = 'بازبینی';
                }
                row[col.label] = val;
            });
            return row;
        });

        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('گزارش', { views: [{ rightToLeft: true }] });

        // Header row
        const headerLabels = columns.map(col => col.label);
        ws.addRow(headerLabels);
        // Body rows
        excelRows.forEach((row) => {
            ws.addRow(headerLabels.map(label => row[label] ?? ''));
        });

        // Column widths (auto-fit with cap)
        columns.forEach((col, idx) => {
            const maxContentLength = Math.max(
                col.label.length,
                ...excelRows.map((row: any) => String(row[col.label] || '').length)
            );
            ws.getColumn(idx + 1).width = Math.min(maxContentLength + 10, 60);
        });

        const thinBorder = {
            top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
        };

        // Style header row (row 1)
        const headerRow = ws.getRow(1);
        headerRow.font = { name: 'Vazirmatn', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
        headerRow.height = 24;
        headerRow.border = thinBorder;

        // Style body rows — font, alignment, borders, alternating fills.
        // Original 0-indexed: R%2==0 (R=2,4,...) gets alt fill. ExcelJS is 1-indexed:
        // r=3,5,7,... correspond to those rows.
        for (let r = 2; r <= excelRows.length + 1; r += 1) {
            const row = ws.getRow(r);
            row.font = { name: 'Vazirmatn', size: 10 };
            row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            row.border = thinBorder;
            if (r % 2 === 1) {
                row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        }

        const now = new Date();
        const dateStr = now.toLocaleDateString('fa-IR-u-nu-latn').replace(/\//g, '-');
        const timeStr = now.toLocaleTimeString('fa-IR-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(/:/g, '-');
        
        const nameMap: any = {
            'REPORTS': 'Inspection_Reports',
            'EQUIPMENT_HEALTH': 'Equipment_Health',
            'ACTIVITY': 'User_Activity_Performance',
            'LOGS': 'User_Login_Logs'
        };
        
        const baseName = nameMap[activeTab] || `Report_${activeTab}`;
        const fileName = `${baseName}_${dateStr}_${timeStr}.xlsx`;

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const toggleSelect = (id: any) => {
        const newSet = new Set(selectedIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedIds(newSet);
    };

    const selectAll = () => {
        if (selectedIds.size === filteredData.length) setSelectedIds(new Set());
        else setSelectedIds(new Set(filteredData.map(d => d[currentSchema.idField])));
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col font-sans">
            {/* Header */}
            <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 p-4 sticky top-0 z-50 shadow-sm flex items-center justify-between no-print">
                <div className="flex items-center gap-3">
                    <button onClick={onBack} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-full hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                        <ChevronRight className="rtl:rotate-180 dark:text-white" />
                    </button>
                    <div>
                        <h1 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <BarChart3 className="text-blue-600" />
                            گزارشات و داشبوردها
                        </h1>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="bg-white dark:bg-slate-800 px-4 pt-2 border-b border-slate-200 dark:border-slate-700 overflow-x-auto hide-scrollbar no-print">
                <div className="flex gap-6 min-w-max">
                    {Object.keys(SCHEMA).map(tabKey => (
                        <button
                            key={tabKey}
                            onClick={() => setActiveTab(tabKey)}
                            className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === tabKey ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                        >
                            {SCHEMA[tabKey].label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Filters + Toolbar: یک بلوک یکپارچه sticky تا هنگام اسکرول زیر هدر نرود (همه تب‌ها) */}
            <div className="sticky top-[73px] z-30 bg-slate-50 dark:bg-slate-900 -mx-4 px-4 pt-4 pb-2 no-print shadow-sm">
                <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm">
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <div className="flex-1 w-full space-y-2 relative">
                            <label className="text-[11px] font-black text-slate-400 mr-2 flex items-center gap-1.5 uppercase"><Calendar size={12} className="text-blue-500" /> از تاریخ</label>
                            <PersianDatePicker value={reportDateRange.start} onChange={handleStartDateChange} />
                        </div>
                        <div className="flex-1 w-full space-y-2 relative">
                            <label className="text-[11px] font-black text-slate-400 mr-2 flex items-center gap-1.5 uppercase"><Calendar size={12} className="text-blue-500" /> تا تاریخ</label>
                            <PersianDatePicker value={reportDateRange.end} onChange={handleEndDateChange} />
                        </div>
                        <div className="w-full md:w-auto z-10">
                            <button onClick={() => void loadData(activeTab, reportDateRange)} disabled={loading} className="bg-blue-700 hover:bg-blue-800 text-white font-bold py-3 px-8 rounded-2xl text-sm flex items-center justify-center gap-2 h-[48px] w-full md:w-auto transition-all active:scale-95 disabled:opacity-50">
                                {loading ? <RefreshCw className="animate-spin" size={18} /> : <Filter size={18} />}
                                <span>بروزرسانی</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Toolbar */}
                <div className="p-4 flex flex-col sm:flex-row gap-4 items-center justify-between bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 mt-2 shadow-sm">
                <div className="relative w-full sm:w-72">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input type="text" placeholder="جستجو در کل..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 pr-10 pl-4 text-sm outline-none focus:border-blue-500 dark:text-white transition-all shadow-sm" />
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                    {hasActiveFilters && (
                        <button onClick={clearAllFilters} className="flex-1 sm:flex-none bg-red-50 hover:bg-red-100 text-red-600 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-95 border border-red-200 shadow-sm">
                            <FilterX size={18} />
                            <span className="hidden sm:inline">لغو فیلتر</span>
                        </button>
                    )}
                    {activeTab === 'REPORTS' && selectedIds.size > 0 && (
                        <>
                            {selectedIds.size === 1 && (
                                <button onClick={() => {
                                    const item = filteredData.find(i => i.id === Array.from(selectedIds)[0]);
                                    if(item) onViewReport(item);
                                }} className="flex-1 sm:flex-none bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 active:scale-95"><Eye size={18} /><span className="hidden sm:inline">مشاهده</span></button>
                            )}
                            <button onClick={() => openStatusModal(null, 'اتمام یافته')} className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95"><CheckCircle size={18} /><span className="hidden sm:inline">اتمام</span></button>
                            <button onClick={() => openStatusModal(null, 'ارسال به cmms')} className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 active:scale-95"><Send size={18} /><span className="hidden sm:inline">CMMS</span></button>
                        </>
                    )}
                    <button onClick={handlePrintPDF} className="bg-slate-700 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-slate-500/20 active:scale-95"><Printer size={18} /><span>چاپ</span></button>
                    <button onClick={handleDownloadPDF} className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-red-500/20 active:scale-95"><FileDown size={18} /><span>PDF</span></button>
                    <button onClick={handleExportExcel} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-green-500/20 active:scale-95"><FileSpreadsheet size={18} /><span>اکسل</span></button>
                    {selectedIds.size > 0 && currentSchema.allowDelete && userRole === 'super_admin' && (
                        <button onClick={() => handleDelete(Array.from(selectedIds))} className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 active:scale-95"><Trash2 size={18} /><span>حذف ({selectedIds.size})</span></button>
                    )}
                </div>
            </div>
            </div>

            {statusMessage && (
                <div className={`mx-4 mb-4 p-4 rounded-xl flex items-center gap-3 text-sm font-bold no-print ${statusMessage.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    {statusMessage.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                    {statusMessage.text}
                </div>
            )}

            <div className="flex-1 px-4 pb-4 overflow-hidden flex flex-col">
                {activeTab === 'ACTIVITY' ? renderActivityReport() : activeTab === 'EQUIPMENT_HEALTH' ? renderEquipmentHealth() : (
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-visible flex-1 flex flex-col no-print">
                        <div className="overflow-x-auto flex-1">
                            <table className="w-full text-sm text-right">
                                <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                                    <tr>
                                        {currentSchema.allowDelete && (
                                            <th className="p-4 w-10"><button onClick={selectAll} className="text-slate-400 hover:text-blue-500">{selectedIds.size === filteredData.length && filteredData.length > 0 ? <CheckCircle size={20} /> : <div className="w-5 h-5 border-2 border-slate-300 rounded"></div>}</button></th>
                                        )}
                                        {currentSchema.columns.map((col: any) => (
                                            <th key={col.key} className="p-2 whitespace-nowrap align-top">
                                                <div className="flex flex-col gap-2" onClick={e => e.stopPropagation()}>
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-1 cursor-pointer hover:text-blue-600" onClick={() => handleSort(col.key)}>
                                                            <span>{col.label}</span>
                                                            {sortConfig?.key === col.key ? (
                                                                sortConfig?.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />
                                                            ) : <ArrowUpDown size={14} className="opacity-30" />}
                                                        </div>
                                                        <div className="relative">
                                                            <div 
                                                                className={`w-1.5 h-1.5 rounded-full border cursor-pointer ${valueFilters[col.key]?.length ? 'animate-police-strobe border-none' : 'border-slate-400 hover:border-blue-400'}`}
                                                                onClick={(e) => { e.stopPropagation(); setActiveFilterCol(activeFilterCol === col.key ? null : col.key); }}
                                                            ></div>
                                                            {activeFilterCol === col.key && (
                                                                <div className="absolute top-5 left-0 w-48 bg-white dark:bg-slate-800 shadow-xl rounded-lg border border-slate-100 dark:border-slate-700 p-2 z-50 max-h-60 overflow-y-auto" onClick={e => e.stopPropagation()}>
                                                                    {/* Select All Option */}
                                                                    <div 
                                                                        className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer border-b border-slate-100 dark:border-slate-700 mb-1" 
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            const uniqueValues = getUniqueValues(col.key);
                                                                            const isAllSelected = (valueFilters[col.key]?.length || 0) === uniqueValues.length;
                                                                            setValueFilters(prev => ({
                                                                                ...prev,
                                                                                [col.key]: isAllSelected ? [] : uniqueValues as string[]
                                                                            }));
                                                                        }}
                                                                    >
                                                                        <input 
                                                                            type="checkbox"
                                                                            checked={(valueFilters[col.key]?.length || 0) === getUniqueValues(col.key).length}
                                                                            readOnly
                                                                            className="rounded text-blue-600 focus:ring-0 pointer-events-none"
                                                                        />
                                                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 w-full text-right">انتخاب همه</span>
                                                                    </div>

                                                                    {getUniqueValues(col.key).map(val => (
                                                                        <div key={val as string} className="flex items-center gap-2 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer" onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setValueFilters(prev => {
                                                                                const current = prev[col.key] || [];
                                                                                const next = current.includes(val as string) ? current.filter(v => v !== val) : [...current, val as string];
                                                                                return { ...prev, [col.key]: next };
                                                                            });
                                                                        }}>
                                                                            <input type="checkbox" checked={valueFilters[col.key]?.includes(val as string)} readOnly className="rounded text-blue-600 focus:ring-0 pointer-events-none" />
                                                                            <span className="text-xs truncate text-slate-700 dark:text-slate-300 w-full text-right">{val as string || '(خالی)'}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="relative w-full">
                                                        <input 
                                                            type="text" 
                                                            value={columnFilters[col.key] || ''}
                                                            onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                                            className="w-full text-xs py-1.5 pr-2 pl-7 border border-slate-200 dark:border-slate-600 rounded bg-white dark:bg-slate-800 font-normal outline-none focus:border-blue-500 transition-colors placeholder-transparent"
                                                        />
                                                        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                                                    </div>
                                                </div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                                    {paginatedData.map((item, idx) => (
                                        <tr key={idx} 
                                            onClick={() => toggleSelect(item[currentSchema.idField])}
                                            className={`transition-colors cursor-pointer group border-b border-slate-100 dark:border-slate-700/50
                                                ${idx % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-slate-50 dark:bg-slate-800/50'}
                                                ${selectedIds.has(item[currentSchema.idField]) ? '!bg-blue-100 dark:!bg-blue-900/30 border-blue-200' : 'hover:bg-blue-50 dark:hover:bg-slate-700/50'}
                                            `}
                                        >
                                            {currentSchema.allowDelete && (
                                                <td className="p-4"><button onClick={(e) => { e.stopPropagation(); toggleSelect(item[currentSchema.idField]); }} className={`transition-colors ${selectedIds.has(item[currentSchema.idField]) ? 'text-blue-600' : 'text-slate-300 group-hover:text-slate-400'}`}>{selectedIds.has(item[currentSchema.idField]) ? <CheckCircle size={20} /> : <div className="w-5 h-5 border-2 border-slate-300 rounded"></div>}</button></td>
                                            )}
                                            {currentSchema.columns.map((col: any) => (
                                                <td key={col.key} className="p-4 text-slate-700 dark:text-slate-300">
                                                    {col.type === 'status' ? (
                                                        <span className={`px-2 py-1 rounded text-xs font-bold ${item[col.key] === 'اتمام یافته' ? 'bg-green-100 text-green-700' : item[col.key] === 'ارسال به cmms' ? 'bg-blue-100 text-blue-700' : 'bg-yellow-100 text-yellow-700'}`}>{item[col.key] || '---'}</span>
                                                    ) : col.type === 'date' || col.type === 'datetime' ? (
                                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 dir-ltr">
                                                            {(() => {
                                                                try {
                                                                    const date = new Date(item[col.key]);
                                                                    if (isNaN(date.getTime())) return '---';
                                                                    
                                                                    if (col.type === 'datetime') {
                                                                         const d = date.toLocaleDateString('fa-IR');
                                                                         const t = date.toLocaleTimeString('fa-IR', {hour: '2-digit', minute: '2-digit', second: '2-digit'});
                                                                         return `${t} | ${d}`;
                                                                    }
                                                                    
                                                                    return date.toLocaleDateString('fa-IR');
                                                                } catch (e) {
                                                                    return '---';
                                                                }
                                                            })()}
                                                        </span>
                                                    ) : (
                                                        <span className="truncate max-w-[200px] block" title={item[col.key]}>{item[col.key]}</span>
                                                    )}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {/* Pagination Footer */}
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50 dark:bg-slate-800/50 p-3 border-t border-slate-200 dark:border-slate-700">
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">نمایش</span>
                                <select value={itemsPerPage} onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-white text-xs rounded-lg px-2 py-1 outline-none">
                                    <option value={10}>10</option><option value={50}>50</option><option value={100}>100</option><option value={200}>200</option>
                                </select>
                                <span className="text-xs text-slate-400 dark:text-slate-500 mx-2">|</span>
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">مجموع: {filteredData.length} رکورد</span>
                            </div>
                            <div className="flex items-center gap-1">
                                <button disabled={currentPage === 1} onClick={() => setCurrentPage(1)} className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 transition text-slate-600 dark:text-slate-300" title="صفحه اول"><ChevronsRight className="w-4 h-4 rtl:rotate-180" /></button>
                                <button disabled={currentPage === 1} onClick={() => setCurrentPage(p => p - 1)} className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 transition text-slate-600 dark:text-slate-300" title="صفحه قبل"><ChevronRight className="w-4 h-4 rtl:rotate-180" /></button>
                                <div className="flex items-center gap-2 px-2"><span className="text-sm text-slate-600 dark:text-slate-300">صفحه</span><input type="number" min={1} max={totalPages} value={currentPage} onChange={(e) => { const val = parseInt(e.target.value); if (!isNaN(val) && val >= 1 && val <= totalPages) { setCurrentPage(val); } }} className="w-12 text-center p-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 text-slate-700 dark:text-white" /><span className="text-sm text-slate-600 dark:text-slate-300">از {totalPages}</span></div>
                                <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)} className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 transition text-slate-600 dark:text-slate-300" title="صفحه بعد"><ChevronLeft className="w-4 h-4 rtl:rotate-180" /></button>
                                <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(totalPages)} className="p-2 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 transition text-slate-600 dark:text-slate-300" title="صفحه آخر"><ChevronsLeft className="w-4 h-4 rtl:rotate-180" /></button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {confirmationModal.show && (
                <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={(e) => { if(e.target === e.currentTarget) setConfirmationModal({...confirmationModal, show: false}) }}>
                    <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl shadow-2xl p-6 text-center animate-in zoom-in-95 border border-slate-200 dark:border-slate-700">
                        <div className="w-16 h-16 bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 rounded-full flex items-center justify-center mx-auto mb-4"><AlertOctagon size={32} /></div>
                        <h3 className="font-bold text-lg text-slate-800 dark:text-white mb-2">{confirmationModal.title}</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">{confirmationModal.message}</p>
                        <div className="flex gap-3">
                            <button onClick={performStatusChange} disabled={loading} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-colors active:scale-95 flex items-center justify-center gap-2">{loading ? <RefreshCw className="animate-spin" size={18}/> : <CheckCircle size={18} />}<span>بله، تایید می‌کنم</span></button>
                            <button onClick={() => setConfirmationModal({...confirmationModal, show: false})} disabled={loading} className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold py-3 rounded-xl transition-colors active:scale-95">انصراف</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};