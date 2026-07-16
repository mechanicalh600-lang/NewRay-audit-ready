import { CartableItem, User } from '../types';
import { api } from '../apiClient';
import { fetchReadCartableIds, isItemUnread, markCartableItemRead } from './cartableReads';
import { userCanViewCartableItem } from './workflowEngine';

export const CARTABLE_UNREAD_CHANGED = 'cartable-unread-changed';

export const notifyCartableUnreadChanged = (delta?: number) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CARTABLE_UNREAD_CHANGED, { detail: { delta } }));
};

function mapCartableDbRow(row: Record<string, unknown>): CartableItem {
  return {
    id: String(row.id),
    workflowId: String(row.workflow_id),
    trackingCode: String(row.tracking_code || ''),
    module: String(row.module),
    title: String(row.title),
    description: String(row.description || ''),
    currentStepId: String(row.current_step_id),
    initiatorId: String(row.initiator_id),
    assigneeRole: row.assignee_role as CartableItem['assigneeRole'],
    assigneeId: row.assignee_id ? String(row.assignee_id) : undefined,
    status: row.status as CartableItem['status'],
    createdAt: row.created_at ? new Date(String(row.created_at)).toLocaleDateString('fa-IR') : '',
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).toLocaleDateString('fa-IR') : '',
    data: (row.data as Record<string, unknown>) || {},
  };
}

export async function getUnreadCartableCount(user: Pick<User, 'id' | 'role'>): Promise<number> {
  try {
    const [{ data: urow }, { data, error }] = await Promise.all([
      api.from('app_users').select('personnel_id').eq('id', user.id).maybeSingle(),
      api.from('cartable_items').select('*').eq('status', 'PENDING'),
    ]);

    if (error) throw error;

    const personnelId = urow?.personnel_id ? String(urow.personnel_id) : null;
    const visible = (data || [])
      .map((row: Record<string, unknown>) => mapCartableDbRow(row))
      .filter((item) => userCanViewCartableItem(user as User, item, personnelId));

    const ids = visible.map((item) => item.id);
    const readIds = await fetchReadCartableIds(user.id, ids);

    return visible.filter((item) => {
      const legacySeen = Array.isArray(item.data?.seen_by) ? (item.data.seen_by as string[]) : [];
      return isItemUnread(item.id, user.id, readIds, legacySeen);
    }).length;
  } catch (e: any) {
    const msg = (e?.message || '').toLowerCase();
    const details = (e?.details || '').toLowerCase();
    const errStr = JSON.stringify(e).toLowerCase();
    if (
      msg.includes('failed to fetch') ||
      msg.includes('network request failed') ||
      msg.includes('networkerror') ||
      details.includes('failed to fetch') ||
      errStr.includes('failed to fetch')
    ) {
      return 0;
    }
    console.error('Error counting unread cartable:', JSON.stringify(e));
    return 0;
  }
}

export async function markCartableItemSeen(itemId: string, userId: string) {
  await markCartableItemRead(itemId, userId);
}

export { fetchReadCartableIds, markCartableItemRead, clearCartableItemReads } from './cartableReads';
