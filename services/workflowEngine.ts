import { api } from '../apiClient';
import {
  CartableItem,
  User,
  UserRole,
  WorkflowAction,
  WorkflowConditionRule,
  WorkflowDefinition,
  WorkflowStep,
} from '../types';
import { generateId, getShamsiDate, getTime } from '../utils';
import { getActiveWorkflowForModuleKey, getWorkflowDefinitionById } from './workflowDefinitions';
import { getProcessModuleByKey } from './processModules';
import { clearCartableItemReads } from './cartableReads';

export interface WorkflowActionResult {
  ok: boolean;
  error?: string;
}

/** کلیدهای ذخیره‌شده در cartable_items.data برای فیلتر کارتابل */
export const WORKFLOW_RECIPIENT_PERSONNEL_KEY = 'workflow_recipient_personnel_ids';
export const WORKFLOW_CC_PERSONNEL_KEY = 'workflow_cc_personnel_ids';

export interface ResolvedRoute {
  nextStepId: string | 'FINISH';
  assigneeRole?: UserRole | 'INITIATOR';
  assigneeUserId?: string;
}

const getNestedValue = (obj: Record<string, unknown>, path: string): unknown => {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
};

export const evaluateCondition = (rule: WorkflowConditionRule, data: Record<string, unknown>): boolean => {
  const raw = getNestedValue(data, rule.field);
  const left = raw == null ? '' : String(raw).trim();
  const right = String(rule.value ?? '').trim();

  switch (rule.operator) {
    case 'eq':
      return left.toLowerCase() === right.toLowerCase();
    case 'neq':
      return left.toLowerCase() !== right.toLowerCase();
    case 'contains':
      return left.toLowerCase().includes(right.toLowerCase());
    case 'in': {
      const parts = right.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      return parts.includes(left.toLowerCase());
    }
    case 'gt':
      return Number(left) > Number(right);
    case 'lt':
      return Number(left) < Number(right);
    case 'gte':
      return Number(left) >= Number(right);
    case 'lte':
      return Number(left) <= Number(right);
    default:
      return false;
  }
};

export const resolveActionRoute = (action: WorkflowAction, data: Record<string, unknown>): ResolvedRoute => {
  const conditions = action.conditions || [];
  for (const rule of conditions) {
    if (evaluateCondition(rule, data)) {
      return {
        nextStepId: rule.nextStepId,
        assigneeRole: rule.assigneeRole,
        assigneeUserId: rule.assigneeUserId,
      };
    }
  }
  return { nextStepId: action.nextStepId };
};

const mapDbRowToCartableItem = (row: Record<string, unknown>): CartableItem => ({
  id: String(row.id),
  workflowId: String(row.workflow_id),
  trackingCode: String(row.tracking_code || ''),
  module: String(row.module),
  title: String(row.title),
  description: String(row.description || ''),
  currentStepId: String(row.current_step_id),
  initiatorId: String(row.initiator_id),
  assigneeRole: row.assignee_role as UserRole | 'INITIATOR',
  assigneeId: row.assignee_id ? String(row.assignee_id) : undefined,
  status: row.status as CartableItem['status'],
  createdAt: row.created_at ? new Date(String(row.created_at)).toLocaleDateString('fa-IR') : getShamsiDate(),
  updatedAt: row.updated_at ? new Date(String(row.updated_at)).toLocaleDateString('fa-IR') : getShamsiDate(),
  data: (row.data as Record<string, unknown>) || {},
});

const resolveAssignee = (
  step: WorkflowStep,
  user: User,
  route: ResolvedRoute
): { assigneeRole: UserRole | 'INITIATOR'; assigneeId?: string } => {
  if (route.assigneeUserId) {
    return { assigneeRole: route.assigneeRole || step.assigneeRole, assigneeId: route.assigneeUserId };
  }
  if (step.assigneeUserId) {
    return { assigneeRole: step.assigneeRole, assigneeId: step.assigneeUserId };
  }
  const role = route.assigneeRole || step.assigneeRole;
  if (role === 'INITIATOR') {
    return { assigneeRole: user.role, assigneeId: user.id };
  }
  return { assigneeRole: role as UserRole };
};

/** آیا کاربر می‌تواند این آیتم کارتابل را ببیند؟ (مسئول، ثبت‌کننده، گیرنده، رونوشت) */
export const userCanViewCartableItem = (
  user: User,
  item: CartableItem,
  userPersonnelId?: string | null
): boolean => {
  if (user.role === UserRole.ADMIN) return true;

  if (item.assigneeId && item.assigneeId === user.id) return true;
  if (item.assigneeRole === 'INITIATOR' && item.initiatorId === user.id) return true;
  if (item.assigneeRole === user.role && !item.assigneeId) return true;

  const data = (item.data || {}) as Record<string, unknown>;
  const recipients = (data[WORKFLOW_RECIPIENT_PERSONNEL_KEY] as string[]) || [];
  const cc = (data[WORKFLOW_CC_PERSONNEL_KEY] as string[]) || [];
  if (userPersonnelId && (recipients.includes(userPersonnelId) || cc.includes(userPersonnelId))) {
    return true;
  }

  return false;
};

/** آیا کاربر مجاز به انجام عملیات گردش کار روی این آیتم است؟ (فقط مسئول مرحله) */
export const userCanActOnCartableItem = (user: User, item: CartableItem): boolean => {
  if (user.role === UserRole.ADMIN) return true;
  if (item.assigneeId && item.assigneeId === user.id) return true;
  if (item.assigneeRole === 'INITIATOR' && item.initiatorId === user.id) return true;
  if (item.assigneeRole === user.role && !item.assigneeId) return true;
  return false;
};

/** آیا کاربر مجاز به اجرای این اکشن خاص است؟ (requiredRole + مجوز عمل روی آیتم) */
export const userCanPerformWorkflowAction = (
  action: WorkflowAction,
  user: User,
  item: CartableItem
): boolean => {
  if (!userCanActOnCartableItem(user, item)) return false;
  if (user.role === UserRole.ADMIN) return true;
  if (action.requiredRole && action.requiredRole !== user.role) return false;
  return true;
};

const resolveAppUserIdsFromPersonnelIds = async (personnelIds: string[]): Promise<string[]> => {
  const ids = [...new Set(personnelIds.filter(Boolean))];
  if (!ids.length) return [];
  try {
    const { data } = await api.from('app_users').select('id').in('personnel_id', ids);
    return (data || []).map(r => String(r.id)).filter(Boolean);
  } catch {
    return [];
  }
};

const sendWorkflowNotifications = async (
  appUserIds: string[],
  actor: User,
  subject: string,
  body: string
) => {
  const targets = [...new Set(appUserIds.filter(id => id && id !== actor.id))];
  if (!targets.length) return;
  const timestamp = `${getShamsiDate()} ${getTime()}`;
  const rows = targets.map(receiverId => ({
    sender_id: actor.id,
    sender_name: actor.fullName,
    receiver_id: receiverId,
    receiver_type: 'USER' as const,
    subject,
    body,
    created_at: timestamp,
    read_by: [] as string[],
    attachments: [] as unknown[],
  }));
  try {
    await api.from('messages').insert(rows);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('messages-unread-changed'));
    }
  } catch {
    // non-blocking
  }

  // 🔧 R3: ارسال اعلان از طریق Event Bus (به‌جای فراخوانی مستقیم)
  try {
    const { eventBus, EVENTS } = await import('./eventBus');
    for (const userId of targets) {
      await eventBus.publish(EVENTS.CARTABLE_ASSIGNED, {
        userId,
        title: subject,
        message: body,
        link: '/inbox',
      });
    }
  } catch {
    // non-blocking — اگر Event Bus در دسترس نباشد
  }
};

const notifyStepParticipants = async (
  step: WorkflowStep,
  item: CartableItem,
  actor: User
) => {
  const recipientIds = step.recipientUserIds || [];
  const ccIds = step.ccUserIds || [];
  if (!recipientIds.length && !ccIds.length) return;

  const [recipientAppIds, ccAppIds] = await Promise.all([
    resolveAppUserIdsFromPersonnelIds(recipientIds),
    resolveAppUserIdsFromPersonnelIds(ccIds),
  ]);

  const baseBody = `درخواست «${item.title}» (${item.trackingCode || '—'}) در مرحله «${step.title}» قرار دارد.`;

  if (recipientAppIds.length) {
    await sendWorkflowNotifications(
      recipientAppIds,
      actor,
      `[کارتابل] ${item.title}`,
      `${baseBody}\n\nشما به عنوان گیرنده این مرحله مطلع شده‌اید.`
    );
  }
  if (ccAppIds.length) {
    await sendWorkflowNotifications(
      ccAppIds,
      actor,
      `[رونوشت] ${item.title}`,
      `${baseBody}\n\nاین پیام به صورت رونوشت (CC) ارسال شده است.`
    );
  }
};

const enrichDataForStep = (data: Record<string, unknown>, step: WorkflowStep, statusCode: string) => ({
  ...data,
  status: statusCode,
  [WORKFLOW_RECIPIENT_PERSONNEL_KEY]: step.recipientUserIds || [],
  [WORKFLOW_CC_PERSONNEL_KEY]: step.ccUserIds || [],
});

const appendHistory = async (payload: {
  cartableItemId: string;
  stepId: string;
  stepTitle?: string;
  stepStatusCode?: string;
  actionId?: string;
  actionLabel?: string;
  actorId: string;
  actorName?: string;
  comment?: string;
  data?: Record<string, unknown>;
}) => {
  try {
    await api.from('workflow_history').insert([
      {
        cartable_item_id: payload.cartableItemId,
        step_id: payload.stepId,
        step_title: payload.stepTitle,
        step_status_code: payload.stepStatusCode,
        action_id: payload.actionId,
        action_label: payload.actionLabel,
        actor_id: payload.actorId,
        actor_name: payload.actorName,
        comment: payload.comment,
        payload: payload.data || {},
      },
    ]);
  } catch {
    // non-blocking
  }
};

const syncEntityStatus = async (
  entityTable: string | undefined,
  entityId: string | undefined,
  statusField: string,
  statusCode: string,
  data: Record<string, unknown>
) => {
  if (!entityTable || !entityId) return;
  try {
    await api.from(entityTable).update({ [statusField]: statusCode, ...data }).eq('id', entityId);
  } catch {
    // entity sync optional
  }
};

export const startWorkflow = async (
  moduleKey: string,
  data: Record<string, unknown>,
  user: User,
  trackingCode: string,
  title: string,
  entityId?: string
): Promise<CartableItem | null> => {
  const processModule = await getProcessModuleByKey(moduleKey);
  let workflow = await getActiveWorkflowForModuleKey(moduleKey);

  if (!workflow || !workflow.steps.length) {
    workflow = {
      id: `dummy-${moduleKey}`,
      module: moduleKey,
      title: 'فرآیند پیش‌فرض',
      isActive: true,
      steps: [{ id: 'step-start', title: 'ثبت شده', statusCode: 'REGISTERED', assigneeRole: 'INITIATOR', actions: [] }],
    };
  }

  const firstStep = workflow.steps.find(s => s.isStart) || workflow.steps[0];
  const statusCode = firstStep.statusCode || 'PENDING';
  const assignee = resolveAssignee(firstStep, user, { nextStepId: firstStep.id });

  const row = {
    id: generateId(),
    workflow_id: workflow.id,
    tracking_code: trackingCode,
    module: moduleKey,
    title,
    description: `ایجاد شده توسط ${user.fullName}`,
    current_step_id: firstStep.id,
    initiator_id: user.id,
    assignee_role: assignee.assigneeRole,
    assignee_id: assignee.assigneeId || null,
    status: 'PENDING',
    data: enrichDataForStep({ ...data, seen_by: [] }, firstStep, statusCode),
    entity_id: entityId || null,
    entity_table: processModule?.entity_table || null,
  };

  try {
    const { data: inserted, error } = await api.from('cartable_items').insert([row]).select('*').single();
    if (error) throw error;

    const cartableItem = mapDbRowToCartableItem(inserted as Record<string, unknown>);

    await appendHistory({
      cartableItemId: String(inserted.id),
      stepId: firstStep.id,
      stepTitle: firstStep.title,
      stepStatusCode: statusCode,
      actionLabel: 'شروع فرآیند',
      actorId: user.id,
      actorName: user.fullName,
      data: row.data as Record<string, unknown>,
    });

    if (processModule?.entity_table && entityId) {
      await syncEntityStatus(processModule.entity_table, entityId, processModule.entity_status_field, statusCode, {});
    }

    void notifyStepParticipants(firstStep, cartableItem, user);

    return cartableItem;
  } catch (err) {
    console.error('startWorkflow DB error:', err);
    return null;
  }
};

export const processWorkflowAction = async (
  itemId: string,
  actionId: string,
  user: User,
  comment?: string
): Promise<WorkflowActionResult> => {
  try {
    const { data: row, error } = await api.from('cartable_items').select('*').eq('id', itemId).single();
    if (error || !row) return { ok: false, error: 'آیتم کارتابل یافت نشد.' };

    const item = mapDbRowToCartableItem(row as Record<string, unknown>);
    let workflow: WorkflowDefinition | null = await getWorkflowDefinitionById(item.workflowId);
    if (!workflow) workflow = await getActiveWorkflowForModuleKey(item.module);
    if (!workflow) return { ok: false, error: 'تعریف گردش کار یافت نشد.' };

    const currentStep = workflow.steps.find(s => s.id === item.currentStepId);
    if (!currentStep) return { ok: false, error: 'مرحله فعلی یافت نشد.' };

    const action = currentStep.actions.find(a => a.id === actionId);
    if (!action) return { ok: false, error: 'عملیات انتخاب‌شده معتبر نیست.' };

    if (!userCanPerformWorkflowAction(action, user, item)) {
      return { ok: false, error: 'شما مجوز انجام این عملیات را ندارید.' };
    }

    const route = resolveActionRoute(action, item.data as Record<string, unknown>);
    const processModule = await getProcessModuleByKey(item.module);

    let updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    let nextStepForNotify: WorkflowStep | null = null;

    if (route.nextStepId === 'FINISH') {
      updates = {
        ...updates,
        status: 'DONE',
        assignee_role: UserRole.ADMIN,
        description: `پایان فرآیند توسط ${user.fullName}`,
        data: { ...item.data, status: 'FINISHED', [WORKFLOW_RECIPIENT_PERSONNEL_KEY]: [], [WORKFLOW_CC_PERSONNEL_KEY]: [] },
      };
    } else {
      const nextStep = workflow.steps.find(s => s.id === route.nextStepId);
      if (!nextStep) return { ok: false, error: 'مرحله مقصد یافت نشد.' };

      if (nextStep.isFinish) {
        updates = {
          ...updates,
          status: 'DONE',
          current_step_id: nextStep.id,
          assignee_role: UserRole.ADMIN,
          description: `پایان فرآیند در «${nextStep.title}»`,
          data: enrichDataForStep(item.data as Record<string, unknown>, nextStep, nextStep.statusCode || 'FINISHED'),
        };
      } else {
        const assignee = resolveAssignee(nextStep, user, route);
        const statusCode = nextStep.statusCode || String(item.data?.status || '');

        await clearCartableItemReads(itemId);

        updates = {
          ...updates,
          current_step_id: nextStep.id,
          assignee_role: assignee.assigneeRole,
          assignee_id: assignee.assigneeId || null,
          description: `ارجاع به «${nextStep.title}» توسط ${user.fullName}`,
          data: enrichDataForStep(item.data as Record<string, unknown>, nextStep, statusCode),
        };

        nextStepForNotify = nextStep;

        await appendHistory({
          cartableItemId: itemId,
          stepId: nextStep.id,
          stepTitle: nextStep.title,
          stepStatusCode: statusCode,
          actionId: action.id,
          actionLabel: action.label,
          actorId: user.id,
          actorName: user.fullName,
          comment,
          data: updates.data as Record<string, unknown>,
        });

        if (processModule?.entity_table && row.entity_id) {
          await syncEntityStatus(
            processModule.entity_table,
            String(row.entity_id),
            processModule.entity_status_field,
            statusCode,
            {}
          );
        }
      }
    }

    const { error: updErr } = await api.from('cartable_items').update(updates).eq('id', itemId);
    if (updErr) return { ok: false, error: 'خطا در به‌روزرسانی کارتابل.' };

    if (route.nextStepId === 'FINISH' && processModule?.entity_table && row.entity_id) {
      await syncEntityStatus(processModule.entity_table, String(row.entity_id), processModule.entity_status_field, 'FINISHED', {});
    }

    if (nextStepForNotify) {
      const updatedItem = { ...item, ...updates, data: updates.data as Record<string, unknown> } as CartableItem;
      void notifyStepParticipants(nextStepForNotify, updatedItem, user);
    }

    return { ok: true };
  } catch (err) {
    console.error('processWorkflowAction error:', err);
    return { ok: false, error: 'خطای غیرمنتظره در پردازش گردش کار.' };
  }
};

export const getWorkflowForCartableItem = async (item: CartableItem): Promise<WorkflowDefinition | null> => {
  let wf = await getWorkflowDefinitionById(item.workflowId);
  if (!wf) wf = await getActiveWorkflowForModuleKey(item.module);
  return wf;
};

export const getStepForCartableItem = async (item: CartableItem): Promise<WorkflowStep | undefined> => {
  const wf = await getWorkflowForCartableItem(item);
  return wf?.steps.find(s => s.id === item.currentStepId);
};

export const getActionsForCartableItem = async (item: CartableItem) => {
  const step = await getStepForCartableItem(item);
  return step?.actions || [];
};

/** اکشن‌هایی که کاربر فعلی مجاز به اجرای آن‌هاست (requiredRole + مسئول مرحله) */
export const getPermittedActionsForCartableItem = async (item: CartableItem, user: User) => {
  const actions = await getActionsForCartableItem(item);
  return actions.filter(a => userCanPerformWorkflowAction(a, user, item));
};

export const postCartableComment = async (
  itemId: string,
  actor: User,
  comment: string
): Promise<boolean> => {
  if (!comment.trim()) return true;
  try {
    const { data: row } = await api.from('cartable_items').select('current_step_id, data').eq('id', itemId).single();
    if (!row) return false;
    await appendHistory({
      cartableItemId: itemId,
      stepId: String(row.current_step_id),
      actionLabel: 'یادداشت / ارسال',
      actorId: actor.id,
      actorName: actor.fullName,
      comment: comment.trim(),
      data: (row.data as Record<string, unknown>) || {},
    });
    return true;
  } catch {
    return false;
  }
};

/** ارجاع به کاربر دیگر در همان مرحله */
export const referCartableItem = async (
  itemId: string,
  targetUserId: string,
  targetUserName: string,
  targetRole: UserRole,
  actor: User,
  comment?: string
): Promise<boolean> => {
  try {
    const { data: row, error } = await api.from('cartable_items').select('*').eq('id', itemId).single();
    if (error || !row) return false;

    await clearCartableItemReads(itemId);

    const note = comment?.trim()
      ? `ارجاع به ${targetUserName} — ${comment.trim()}`
      : `ارجاع به ${targetUserName} توسط ${actor.fullName}`;

    const { error: updErr } = await api
      .from('cartable_items')
      .update({
        assignee_id: targetUserId,
        assignee_role: targetRole,
        description: note,
        updated_at: new Date().toISOString(),
      })
      .eq('id', itemId);

    if (updErr) return false;

    await appendHistory({
      cartableItemId: itemId,
      stepId: String(row.current_step_id),
      actionLabel: 'ارجاع',
      actorId: actor.id,
      actorName: actor.fullName,
      comment: note,
      data: { referred_to: targetUserId, referred_to_name: targetUserName },
    });

    return true;
  } catch (err) {
    console.error('referCartableItem error:', err);
    return false;
  }
};
