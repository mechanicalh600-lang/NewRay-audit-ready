import { api } from '../apiClient';

export async function fetchShiftReports() {
  try {
    const { data, error } = await api
      .from('shift_reports')
      .select('id, tracking_code, shift_date, shift_name, shift_type, supervisor_name, total_production_a, total_production_b, full_data, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    const errStr = JSON.stringify(err).toLowerCase();
    if (!msg.includes('failed to fetch') && !errStr.includes('failed to fetch')) {
      console.error('Error fetching shift reports:', err);
    }
    return [];
  }
}

export async function saveShiftReport(reportData: any) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let supId = reportData.shiftInfo.supervisor;
  if (!supId || !uuidRegex.test(supId)) supId = null;

  const payload = {
    tracking_code: reportData.code,
    shift_date: reportData.shiftInfo.date,
    shift_name: reportData.shiftInfo.name,
    shift_type: reportData.shiftInfo.type,
    shift_duration: reportData.shiftInfo.shiftDuration,
    supervisor_id: supId,
    supervisor_name: reportData.shiftInfo.supervisorName,
    total_production_a: reportData.totalA,
    total_production_b: reportData.totalB,
    full_data: reportData,
  };

  const { error } = await api.from('shift_reports').insert([payload]);
  if (error) throw error;
  return true;
}
