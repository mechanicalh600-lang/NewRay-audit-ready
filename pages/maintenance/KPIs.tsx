
import React, { useState, useEffect } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Activity, Clock, Wrench, AlertTriangle, TrendingUp, DollarSign } from 'lucide-react';
import { api } from '../../apiClient';

interface KPIData {
  mttr_minutes: number;
  mttr_hours: number;
  mtbf_hours: number;
  mtbf_days: number;
  availability: number;
  total_downtime_hours: number;
  total_repair_hours: number;
  total_breakdowns: number;
  total_cost: number;
  period_days: number;
  start_date: string;
  end_date: string;
}

export const KPIs: React.FC = () => {
  const [stats, setStats] = useState<KPIData | null>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [costByEquipment, setCostByEquipment] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
      fetchKPIs();
  }, []);

  const fetchKPIs = async () => {
      setLoading(true);
      try {
          // 🔧 فاز ۳B: استفاده از RPC برای محاسبه واقعی KPI
          const { data: kpiData, error: kpiErr } = await api.rpc('get_maintenance_kpis', {});
          if (kpiErr) throw kpiErr;
          setStats(kpiData as KPIData);

          // روند ماهانه
          const { data: trendData, error: trendErr } = await api.rpc('get_monthly_kpi_trend', { p_months: 12 });
          if (trendErr) throw trendErr;
          setChartData(trendData || []);

          // هزینه به تفکیک تجهیز
          const { data: equipData, error: equipErr } = await api.rpc('get_cost_by_equipment', { p_limit: 10 });
          if (equipErr) throw equipErr;
          setCostByEquipment(equipData || []);
      } catch (e) {
          console.error('KPI fetch error:', e);
          // fallback به محاسبه سمت کلاینت
          await fetchKPIsFallback();
      } finally {
          setLoading(false);
      }
  };

  // Fallback: محاسبه سمت کلاینت (اگر RPC در دسترس نباشد)
  const fetchKPIsFallback = async () => {
      try {
          const { data: workOrders } = await api
              .from('work_orders')
              .select('request_date, created_at, downtime, repair_time, total_cost, status')
              .order('request_date', { ascending: true });

          if (!workOrders || workOrders.length === 0) return;

          const totalBreakdowns = workOrders.length;
          const totalDowntimeMins = workOrders.reduce((acc, curr) => acc + (curr.downtime || 0), 0);
          const totalRepairMins = workOrders.reduce((acc, curr) => acc + (curr.repair_time || 0), 0);
          const totalCost = workOrders.reduce((acc, curr) => acc + (curr.total_cost || 0), 0);

          const startDate = new Date(workOrders[0].created_at || workOrders[0].request_date || Date.now());
          const endDate = new Date();
          const totalDays = Math.max(1, (endDate.getTime() - startDate.getTime()) / (1000 * 3600 * 24));
          const totalAvailableMins = totalDays * 24 * 60;
          const operatingMins = totalAvailableMins - totalDowntimeMins;

          setStats({
              mttr_minutes: totalBreakdowns > 0 ? Math.round(totalRepairMins / totalBreakdowns) : 0,
              mttr_hours: totalBreakdowns > 0 ? Math.round(totalRepairMins / totalBreakdowns / 60 * 100) / 100 : 0,
              mtbf_hours: totalBreakdowns > 0 ? Math.round(operatingMins / totalBreakdowns / 60) : 0,
              mtbf_days: totalBreakdowns > 0 ? Math.round(operatingMins / totalBreakdowns / 60 / 24 * 100) / 100 : 0,
              availability: parseFloat(((operatingMins / totalAvailableMins) * 100).toFixed(2)),
              total_downtime_hours: Math.round(totalDowntimeMins / 60),
              total_repair_hours: Math.round(totalRepairMins / 60),
              total_breakdowns: totalBreakdowns,
              total_cost: Math.round(totalCost),
              period_days: Math.round(totalDays),
              start_date: '',
              end_date: '',
          });

          // روند ماهانه
          const monthlyData: Record<string, { downtime: number; repair: number; count: number; cost: number }> = {};
          for (const wo of workOrders) {
              const dateStr = wo.request_date || wo.created_at || '';
              const monthKey = dateStr.length >= 7 ? dateStr.slice(0, 7) : 'نامشخص';
              if (!monthlyData[monthKey]) monthlyData[monthKey] = { downtime: 0, repair: 0, count: 0, cost: 0 };
              monthlyData[monthKey].downtime += (wo.downtime || 0);
              monthlyData[monthKey].repair += (wo.repair_time || 0);
              monthlyData[monthKey].count += 1;
              monthlyData[monthKey].cost += (wo.total_cost || 0);
          }
          const trend = Object.entries(monthlyData)
              .map(([month, d]) => ({
                  name: month,
                  downtime: Math.round(d.downtime / 60),
                  repair: Math.round(d.repair / 60),
                  breakdowns: d.count,
                  cost: Math.round(d.cost),
              }))
              .sort((a, b) => a.name.localeCompare(b.name))
              .slice(-12);
          setChartData(trend);
      } catch (e) {
          console.error(e);
      }
  };

  const formatCurrency = (n: number) => {
      if (n >= 1000000) return `${(n / 1000000).toFixed(1)} م`;
      if (n >= 1000) return `${(n / 1000).toFixed(0)} ه`;
      return String(n);
  };

  const KPICard = ({ title, value, unit, icon: Icon, colorClass, desc }: any) => (
      <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-start justify-between">
          <div>
              <p className="text-gray-500 text-sm font-medium mb-1">{title}</p>
              <h3 className={`text-3xl font-black ${colorClass}`}>{value} <span className="text-sm text-gray-400 font-normal">{unit}</span></h3>
              {desc && <p className="text-xs text-gray-400 mt-2">{desc}</p>}
          </div>
          <div className={`p-3 rounded-xl ${colorClass.replace('text-', 'bg-').replace('600', '50')} opacity-80`}>
              <Icon className={`w-6 h-6 ${colorClass}`} />
          </div>
      </div>
  );

  return (
    <div className="w-full max-w-full pb-20 space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="text-primary"/> شاخص‌های کلیدی عملکرد (KPIs)
        </h1>

        {loading && (
            <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        )}

        {!loading && stats && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <KPICard
                    title="MTTR (میانگین زمان تعمیر)"
                    value={stats.mttr_hours || stats.mttr_minutes}
                    unit={stats.mttr_hours ? "ساعت" : "دقیقه"}
                    icon={Wrench}
                    colorClass="text-orange-600"
                    desc="زمان متوسط برای رفع یک خرابی"
                />
                <KPICard
                    title="MTBF (فاصله بین خرابی‌ها)"
                    value={stats.mtbf_days || stats.mtbf_hours}
                    unit={stats.mtbf_days ? "روز" : "ساعت"}
                    icon={Clock}
                    colorClass="text-emerald-600"
                    desc="زمان متوسط کارکرد بدون وقفه"
                />
                <KPICard
                    title="دسترس‌پذیری تجهیزات"
                    value={stats.availability}
                    unit="%"
                    icon={TrendingUp}
                    colorClass="text-blue-600"
                    desc="درصد زمان آماده به کار"
                />
                <KPICard
                    title="هزینه کل نگهداری"
                    value={formatCurrency(stats.total_cost)}
                    unit="ریال"
                    icon={DollarSign}
                    colorClass="text-red-600"
                    desc={`در ${stats.period_days || 90} روز گذشته`}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <KPICard
                    title="تعداد خرابی‌ها"
                    value={stats.total_breakdowns}
                    unit="مورد"
                    icon={AlertTriangle}
                    colorClass="text-amber-600"
                />
                <KPICard
                    title="زمان توقف کل"
                    value={stats.total_downtime_hours}
                    unit="ساعت"
                    icon={Clock}
                    colorClass="text-red-600"
                />
                <KPICard
                    title="زمان تعمیر کل"
                    value={stats.total_repair_hours}
                    unit="ساعت"
                    icon={Wrench}
                    colorClass="text-orange-600"
                />
            </div>

            {/* نمودار روند ماهانه */}
            {chartData.length > 0 && (
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                    <h3 className="text-lg font-bold mb-4 text-gray-800 dark:text-white">روند ماهانه</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                            <XAxis dataKey="name" stroke="#9ca3af" />
                            <YAxis stroke="#9ca3af" />
                            <Tooltip />
                            <Legend />
                            <Line type="monotone" dataKey="breakdowns" name="تعداد خرابی" stroke="#f59e0b" strokeWidth={2} />
                            <Line type="monotone" dataKey="downtime_hours" name="توقف (ساعت)" stroke="#ef4444" strokeWidth={2} />
                            <Line type="monotone" dataKey="repair_hours" name="تعمیر (ساعت)" stroke="#f97316" strokeWidth={2} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}

            {/* هزینه به تفکیک تجهیز */}
            {costByEquipment.length > 0 && (
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                    <h3 className="text-lg font-bold mb-4 text-gray-800 dark:text-white">هزینه نگهداری به تفکیک تجهیز (۱۰ تجهیز پرهزینه)</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={costByEquipment} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                            <XAxis type="number" stroke="#9ca3af" tickFormatter={formatCurrency} />
                            <YAxis type="category" dataKey="equipment_name" stroke="#9ca3af" width={150} />
                            <Tooltip formatter={(v: number) => formatCurrency(v)} />
                            <Bar dataKey="total_cost" name="هزینه کل" fill="#800020" radius={[0, 4, 4, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
          </>
        )}

        {!loading && !stats && (
            <div className="bg-white dark:bg-gray-800 p-12 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 text-center">
                <Activity className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">داده‌ای برای نمایش KPI وجود ندارد.</p>
            </div>
        )}
    </div>
  );
};

export default KPIs;
