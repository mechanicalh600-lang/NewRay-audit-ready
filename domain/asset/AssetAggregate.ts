/**
 * Asset Aggregate — نمونه دوم DDD با State Machine
 *
 * این فایل اثبات می‌کند که State Machine Engine عمومی است:
 * همان پرایمیو که برای WorkOrder استفاده شد، برای Asset هم کار می‌کند.
 *
 * در آینده: PM Plan, Purchase, Inventory, Request — همه با همین الگو.
 */

import { AggregateRoot, Result, ok, err, invariantViolation, invalidTransition, createDomainEvent } from '../shared';
import { createAssetStateMachine, AssetState, AssetContext, AssetTrigger, ASSET_TRIGGERS } from './AssetStateMachine';

// Re-export برای راحتی import کنندگان
export { ASSET_TRIGGERS, ASSET_STATES } from './AssetStateMachine';
export type { AssetState, AssetTrigger } from './AssetStateMachine';

export interface AssetSnapshot {
  id: string;
  tag: string;
  name: string;
  category: string;
  location: string | null;
  status: AssetState;
  hasActiveWorkOrders: boolean;
  hasActivePermits: boolean;
  maintenanceCount: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateAssetInput {
  id: string;
  tag: string;
  name: string;
  category: string;
  location?: string | null;
}

export class AssetAggregate extends AggregateRoot {
  private _tag: string;
  private _name: string;
  private _category: string;
  private _location: string | null;
  private _status: AssetState;
  private _hasActiveWorkOrders = false;
  private _hasActivePermits = false;
  private _maintenanceCount = 0;
  private _createdAt: string;
  private _updatedAt: string;

  private stateMachine = createAssetStateMachine();

  static create(input: CreateAssetInput): Result<AssetAggregate> {
    if (!input.tag || input.tag.trim() === '') {
      return err(invariantViolation('تگ تجهیز نمی‌تواند خالی باشد.'));
    }
    if (!input.name || input.name.trim() === '') {
      return err(invariantViolation('نام تجهیز نمی‌تواند خالی باشد.'));
    }

    const now = new Date().toISOString();
    const asset = new AssetAggregate(input.id, {
      id: input.id,
      tag: input.tag,
      name: input.name,
      category: input.category,
      location: input.location || null,
      status: 'ACTIVE',
      hasActiveWorkOrders: false,
      hasActivePermits: false,
      maintenanceCount: 0,
      createdAt: now,
      updatedAt: now,
      version: 0,
    });

    asset.raise(createDomainEvent({
      eventType: 'asset.created',
      aggregateId: input.id,
      aggregateType: 'Asset',
      payload: { tag: input.tag, name: input.name },
    }));

    return ok(asset);
  }

  static fromSnapshot(snapshot: AssetSnapshot): AssetAggregate {
    const asset = new AssetAggregate(snapshot.id, snapshot);
    asset.setVersion(snapshot.version);
    return asset;
  }

  private constructor(id: string, snapshot: AssetSnapshot) {
    super(id);
    this._tag = snapshot.tag;
    this._name = snapshot.name;
    this._category = snapshot.category;
    this._location = snapshot.location;
    this._status = snapshot.status;
    this._hasActiveWorkOrders = snapshot.hasActiveWorkOrders;
    this._hasActivePermits = snapshot.hasActivePermits;
    this._maintenanceCount = snapshot.maintenanceCount;
    this._createdAt = snapshot.createdAt;
    this._updatedAt = snapshot.updatedAt;
    this.stateMachine.restoreState(this._status);
  }

  // ===== Getters =====
  get tag(): string { return this._tag; }
  get name(): string { return this._name; }
  get category(): string { return this._category; }
  get location(): string | null { return this._location; }
  get status(): AssetState { return this._status; }
  get hasActiveWorkOrders(): boolean { return this._hasActiveWorkOrders; }
  get hasActivePermits(): boolean { return this._hasActivePermits; }
  get maintenanceCount(): number { return this._maintenanceCount; }

  get isOperational(): boolean {
    return this._status === 'ACTIVE' || this._status === 'IN_MAINTENANCE';
  }

  // ===== Behaviors =====

  /** شروع نگهداری */
  startMaintenance(actorId: string): Result<void> {
    return this.applyTrigger(ASSET_TRIGGERS.START_MAINTENANCE, actorId);
  }

  /** پایان نگهداری */
  finishMaintenance(actorId: string): Result<void> {
    const result = this.applyTrigger(ASSET_TRIGGERS.FINISH_MAINTENANCE, actorId);
    if (result.ok) {
      this._maintenanceCount += 1;
    }
    return result;
  }

  /** خارج از سرویس */
  decommission(actorId: string): Result<void> {
    return this.applyTrigger(ASSET_TRIGGERS.DECOMMISSION, actorId);
  }

  /** مستهلک کردن */
  dispose(actorId: string): Result<void> {
    return this.applyTrigger(ASSET_TRIGGERS.DISPOSE, actorId);
  }

  /** تنظیم وضعیت دستور کار فعال (از سمت WorkOrder) */
  setActiveWorkOrders(has: boolean): void {
    this._hasActiveWorkOrders = has;
    this._updatedAt = new Date().toISOString();
  }

  /** تنظیم وضعیت مجوز فعال (از سمت Permit) */
  setActivePermits(has: boolean): void {
    this._hasActivePermits = has;
    this._updatedAt = new Date().toISOString();
  }

  private applyTrigger(trigger: AssetTrigger, actorId: string): Result<void> {
    const context: AssetContext = {
      hasActiveWorkOrders: this._hasActiveWorkOrders,
      hasActivePermits: this._hasActivePermits,
      maintenanceCount: this._maintenanceCount,
    };

    const result = this.stateMachine.trigger(trigger, context);
    if (!result.ok) {
      this.raise(createDomainEvent({
        eventType: 'asset.transition_rejected',
        aggregateId: this.id,
        aggregateType: 'Asset',
        actorId,
        payload: { trigger, from: this._status, reason: result.reason },
      }));
      return err(invalidTransition(this._status, trigger, { reason: result.reason }));
    }

    const previousStatus = this._status;
    this._status = result.newState!;
    this._updatedAt = new Date().toISOString();

    this.raise(createDomainEvent({
      eventType: `asset.${trigger}`,
      aggregateId: this.id,
      aggregateType: 'Asset',
      actorId,
      payload: { from: previousStatus, to: this._status, tag: this._tag },
    }));

    return ok(undefined);
  }

  availableActions(): AssetTrigger[] {
    return this.stateMachine.availableTriggers() as AssetTrigger[];
  }

  canTrigger(trigger: AssetTrigger): { ok: boolean; reason?: string } {
    const context: AssetContext = {
      hasActiveWorkOrders: this._hasActiveWorkOrders,
      hasActivePermits: this._hasActivePermits,
      maintenanceCount: this._maintenanceCount,
    };
    return this.stateMachine.canTrigger(trigger, context);
  }

  // ===== Snapshot =====
  toSnapshot(): Readonly<AssetSnapshot> {
    return Object.freeze({
      id: this.id,
      tag: this._tag,
      name: this._name,
      category: this._category,
      location: this._location,
      status: this._status,
      hasActiveWorkOrders: this._hasActiveWorkOrders,
      hasActivePermits: this._hasActivePermits,
      maintenanceCount: this._maintenanceCount,
      createdAt: this._createdAt,
      updatedAt: this._updatedAt,
      version: this.version,
    } as AssetSnapshot);
  }

  fromSnapshot(): void {
    throw new Error('Use AssetAggregate.fromSnapshot() static method instead.');
  }
}
