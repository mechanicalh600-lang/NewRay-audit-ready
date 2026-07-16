import { api } from '../apiClient';

export interface DynamicReportRecord {
  id: string;
  definition_id: string;
  tracking_code?: string | null;
  report_date?: string | null;
  payload: Record<string, any>;
  payload_version?: number;
  created_at?: string;
  updated_at?: string;
}

const localKey = (definitionId: string) => `report_records_fallback_${definitionId}`;

const safeParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const fetchDynamicReportRecords = async (definitionId: string): Promise<DynamicReportRecord[]> => {
  try {
    const { data, error } = await api
      .from('report_records')
      .select('*')
      .eq('definition_id', definitionId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []) as DynamicReportRecord[];
  } catch {
    return safeParse<DynamicReportRecord[]>(localStorage.getItem(localKey(definitionId)), []);
  }
};

export const saveDynamicReportRecord = async (
  record: Partial<DynamicReportRecord> & Pick<DynamicReportRecord, 'definition_id' | 'payload'>
) => {
  const row = {
    definition_id: record.definition_id,
    tracking_code: record.tracking_code ?? null,
    report_date: record.report_date ?? null,
    payload: record.payload ?? {},
    payload_version: record.payload_version ?? 1,
  };

  if (record.id) {
    const { data, error } = await api
      .from('report_records')
      .update(row)
      .eq('id', record.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message || 'خطا در به‌روزرسانی رکورد');
    return data as DynamicReportRecord;
  }

  // 🔧 R2: استفاده از RPC save_report_with_snapshot برای ذخیره با snapshot خودکار
  try {
    const { data: rpcResult, error: rpcErr } = await api.rpc('save_report_with_snapshot', {
      p_definition_id: record.definition_id,
      p_payload: record.payload ?? {},
      p_tracking_code: record.tracking_code ?? null,
      p_report_date: record.report_date ?? null,
      p_created_by: null,
    });
    if (rpcErr) throw rpcErr;
    if (rpcResult) {
      // دریافت رکورد کامل
      const { data: fullRow, error: fetchErr } = await api
        .from('report_records')
        .select('*')
        .eq('id', rpcResult)
        .single();
      if (!fetchErr && fullRow) return fullRow as DynamicReportRecord;
    }
  } catch {
    // fallback: insert مستقیم (بدون snapshot)
  }

  const { data, error } = await api.from('report_records').insert([row]).select('*').single();
  if (error) throw new Error(error.message || 'خطا در ذخیره رکورد');
  return data as DynamicReportRecord;
};

export const countReportRecordsByDefinitionId = async (definitionId: string): Promise<number> => {
  if (!definitionId) return 0;
  try {
    const { count, error } = await api
      .from('report_records')
      .select('id', { count: 'exact', head: true })
      .eq('definition_id', definitionId);
    if (error) throw error;
    return count ?? 0;
  } catch {
    return safeParse<DynamicReportRecord[]>(localStorage.getItem(localKey(definitionId)), []).length;
  }
};

export const deleteDynamicReportRecords = async (definitionId: string, ids: string[]) => {
  try {
    const { error } = await api.from('report_records').delete().eq('definition_id', definitionId).in('id', ids);
    if (error) throw error;
  } catch {
    const key = localKey(definitionId);
    const current = safeParse<DynamicReportRecord[]>(localStorage.getItem(key), []);
    localStorage.setItem(key, JSON.stringify(current.filter(r => !ids.includes(r.id))));
  }
};
