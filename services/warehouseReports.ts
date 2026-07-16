import { api } from '../apiClient';
import type { ApiError } from '../lib/rayApi';

type WarehousePayload = Record<string, unknown>;

function isFkError(error: ApiError | null): boolean {
  return error?.code === '23503' || String(error?.message || '').includes('foreign key');
}

export async function saveWarehouseReport(
  payload: WarehousePayload,
  editingId: string | null,
): Promise<void> {
  if (editingId) {
    const { error } = await api.from('warehouse_reports').update(payload).eq('id', editingId);
    if (error) throw error;
    return;
  }

  let body: WarehousePayload = { ...payload };
  let { error } = await api.from('warehouse_reports').insert([body]);

  if (error && isFkError(error) && body.operator_id) {
    const { operator_id: _op, ...retry } = body;
    ({ error } = await api.from('warehouse_reports').insert([retry]));
    body = retry;
  }

  if (error && String(error.message || '').includes('report_time')) {
    const { report_time: _t, ...retry } = body;
    ({ error } = await api.from('warehouse_reports').insert([retry]));
  }

  if (error) throw error;
}

export async function fetchWarehouseReports(): Promise<any[]> {
  const withParts = await api
    .from('warehouse_reports')
    .select('*, parts(name)')
    .order('created_at', { ascending: false });

  let rows = withParts.data;
  if (withParts.error) {
    const simple = await api
      .from('warehouse_reports')
      .select('*')
      .order('created_at', { ascending: false });
    if (simple.error) throw simple.error;
    rows = simple.data;
  }

  return (rows || []).map((i: any) => ({
    ...i,
    part_name: i.parts?.name || i.part_name || '-',
  }));
}
