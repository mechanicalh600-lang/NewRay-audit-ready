/**
 * Asset State Machine
 *
 * اثبات اینکه State Machine Engine عمومی است (نه مخصوص WorkOrder).
 * همین الگو برای PM Plan, Purchase, Inventory, Request هم قابل استفاده است.
 *
 * چرخه حیات Asset:
 *
 *   ACTIVE ──start_maintenance──▶ IN_MAINTENANCE ──finish_maintenance──▶ ACTIVE
 *      │                                                                   │
 *      ├──decommission──▶ DECOMMISSIONED ──dispose──▶ DISPOSED            │
 *      │                                                                   │
 *      └──dispose──▶ DISPOSED                                              │
 *
 * قوانین:
 * - IN_MAINTENANCE نمی‌تواند مستقیم DISPOSED شود (اول DECOMMISSIONED)
 * - DISPOSED حالت پایانی است
 * - DECOMMISSIONED فقط به DISPOSED می‌رود
 */

import { StateMachineBuilder, StateMachine } from '../../lib/state-machine';

export const ASSET_STATES = [
  'ACTIVE',
  'IN_MAINTENANCE',
  'DECOMMISSIONED',
  'DISPOSED',
] as const;

export type AssetState = (typeof ASSET_STATES)[number];

export const ASSET_TRIGGERS = {
  START_MAINTENANCE: 'start_maintenance',
  FINISH_MAINTENANCE: 'finish_maintenance',
  DECOMMISSION: 'decommission',
  DISPOSE: 'dispose',
} as const;

export type AssetTrigger = (typeof ASSET_TRIGGERS)[keyof typeof ASSET_TRIGGERS];

export interface AssetContext {
  hasActiveWorkOrders: boolean;
  hasActivePermits: boolean;
  maintenanceCount: number;
}

export function createAssetStateMachine(): StateMachine<AssetState, AssetContext> {
  return new StateMachineBuilder<AssetState, AssetContext>()
    .setInitial('ACTIVE')
    .addStates(...ASSET_STATES)
    .addFinalStates('DISPOSED')
    // ACTIVE
    .addTransition({
      from: 'ACTIVE',
      to: 'IN_MAINTENANCE',
      trigger: ASSET_TRIGGERS.START_MAINTENANCE,
    })
    .addTransition({
      from: 'ACTIVE',
      to: 'DECOMMISSIONED',
      trigger: ASSET_TRIGGERS.DECOMMISSION,
      guard: (ctx) => !ctx.hasActiveWorkOrders,
      guardMessage: 'تجهیزی که دستور کار فعال دارد نمی‌تواند خارج از سرویس شود.',
    })
    .addTransition({
      from: 'ACTIVE',
      to: 'DISPOSED',
      trigger: ASSET_TRIGGERS.DISPOSE,
      guard: (ctx) => !ctx.hasActiveWorkOrders && !ctx.hasActivePermits,
      guardMessage: 'تجهیزی که دستور کار یا مجوز فعال دارد نمی‌تواند مستهلک شود.',
    })
    // IN_MAINTENANCE — فقط به ACTIVE برمی‌گردد (نه مستقیم DISPOSED!)
    .addTransition({
      from: 'IN_MAINTENANCE',
      to: 'ACTIVE',
      trigger: ASSET_TRIGGERS.FINISH_MAINTENANCE,
      guard: (ctx) => ctx.maintenanceCount > 0,
      guardMessage: 'برای پایان نگهداری، باید حداقل یک گزارش انجام شده باشد.',
    })
    // DECOMMISSIONED — فقط به DISPOSED
    .addTransition({
      from: 'DECOMMISSIONED',
      to: 'DISPOSED',
      trigger: ASSET_TRIGGERS.DISPOSE,
    })
    // DISPOSED: پایانی
    .build();
}
