
import { WorkflowDefinition, CartableItem, User } from './types';
import {
  getAllWorkflowDefinitions,
  saveWorkflowDefinition as saveWorkflowDefinitionDb,
  seedDefaultWorkflowsIfEmpty,
} from './services/workflowDefinitions';
import {
  startWorkflow as startWorkflowEngine,
  processWorkflowAction as processWorkflowActionEngine,
  getActionsForCartableItem,
  getPermittedActionsForCartableItem,
  getStepForCartableItem,
  userCanViewCartableItem,
  userCanActOnCartableItem,
  userCanPerformWorkflowAction,
} from './services/workflowEngine';

/** @deprecated import from services/masterData */
export { fetchMasterData, fetchMatrixCellQuery, fetchMatrixCellCustomSql } from './services/masterData';
/** @deprecated import from services/messaging */
export {
  fetchUserMessages,
  getUnreadMessageCount,
  sendMessageToDb,
  markMessageReadInDb,
  getMyMessages,
  getSentMessages,
  markMessageAsRead,
  MESSAGES_UNREAD_CHANGED,
  notifyMessagesUnreadChanged,
} from './services/messaging';
/** @deprecated import from services/shiftReports */
export { fetchShiftReports, saveShiftReport } from './services/shiftReports';
/** @deprecated import from services/trackingCodes */
export {
  fetchNextTrackingCode,
  fetchNextReportTrackingCode,
  resolveReportTrackingCode,
  fetchNextWorkOrderCode,
  fetchNextShiftCode,
} from './services/trackingCodes';
/** @deprecated import from services/documentsStorage */
export {
  saveDocument,
  getAllDocuments,
  deleteDocument,
  type DocumentItem,
} from './services/documentsStorage';
/** @deprecated import from services/cartableQueries */
export {
  getUnreadCartableCount,
  markCartableItemSeen,
  CARTABLE_UNREAD_CHANGED,
  notifyCartableUnreadChanged,
  fetchReadCartableIds,
  markCartableItemRead,
  clearCartableItemReads,
} from './services/cartableQueries';

// --- Local Storage Helpers (legacy offline fallback) ---
const loadWorkflows = (): WorkflowDefinition[] => {
  try {
    const saved = localStorage.getItem('workflows');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

const saveWorkflows = (workflows: WorkflowDefinition[]) => {
  localStorage.setItem('workflows', JSON.stringify(workflows));
};

const loadCartable = (): CartableItem[] => {
  try {
    const saved = localStorage.getItem('cartable');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

// --- Workflow Logic (DB-backed via services) ---

let workflowsCache: WorkflowDefinition[] = [];
let workflowsCachePromise: Promise<WorkflowDefinition[]> | null = null;

export const refreshWorkflowsCache = async (): Promise<WorkflowDefinition[]> => {
  if (!workflowsCachePromise) {
    workflowsCachePromise = (async () => {
      await seedDefaultWorkflowsIfEmpty();
      workflowsCache = await getAllWorkflowDefinitions();
      saveWorkflows(workflowsCache);
      return workflowsCache;
    })().finally(() => {
      workflowsCachePromise = null;
    });
  }
  return workflowsCachePromise;
};

if (typeof window !== 'undefined') {
  void refreshWorkflowsCache();
  window.addEventListener('workflow-definitions-changed', () => {
    void refreshWorkflowsCache();
  });
}

export const getWorkflows = (): WorkflowDefinition[] =>
  workflowsCache.length ? workflowsCache : loadWorkflows();

export const saveWorkflowDefinition = (def: WorkflowDefinition) => {
  const workflows = loadWorkflows();
  const idx = workflows.findIndex((w) => w.id === def.id);
  if (idx >= 0) workflows[idx] = def;
  else workflows.push(def);
  saveWorkflows(workflows);
  workflowsCache = workflows;
};

export { saveWorkflowDefinitionDb };
export {
  getActionsForCartableItem,
  getPermittedActionsForCartableItem,
  getStepForCartableItem,
  postCartableComment,
  referCartableItem,
  userCanViewCartableItem,
  userCanActOnCartableItem,
  userCanPerformWorkflowAction,
} from './services/workflowEngine';

export const startWorkflow = async (
  module: string,
  data: any,
  user: User,
  trackingCode: string,
  title: string,
  entityId?: string
): Promise<CartableItem | null> => {
  await refreshWorkflowsCache();
  return startWorkflowEngine(module, data, user, trackingCode, title, entityId);
};

export const processWorkflowAction = async (
  itemId: string,
  actionId: string,
  user: User,
  comment?: string
): Promise<{ ok: boolean; error?: string }> => {
  await refreshWorkflowsCache();
  return processWorkflowActionEngine(itemId, actionId, user, comment);
};

export const getMyCartable = (user: User): CartableItem[] => {
  const items = loadCartable();
  return items.filter(
    (item) =>
      item.status === 'PENDING' &&
      (item.assigneeRole === user.role ||
        ((item.assigneeRole as string) === 'INITIATOR' && item.initiatorId === user.id) ||
        item.assigneeId === user.id)
  );
};

export const getAllWorkOrders = (): CartableItem[] => {
  const items = loadCartable();
  return items.filter((item) => item.module === 'WORK_ORDER');
};

export const getItemsByModule = (module: string): CartableItem[] => {
  const items = loadCartable();
  return items.filter((item) => item.module === module);
};
