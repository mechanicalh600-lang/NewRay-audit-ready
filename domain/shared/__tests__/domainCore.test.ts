/**
 * Domain Core (shared primitives) — Test Suite
 *
 * پوشش:
 * - Entity: برابری بر اساس id
 * - ValueObject: برابری ساختاری + immutability
 * - AggregateRoot: domain events collection
 * - Result: ok/err و helpers
 * - DomainEvent: immutability و idempotency
 */

import { describe, it, expect } from 'vitest';
import { Entity, ValueObject, AggregateRoot, Result, ok, err, invariantViolation, createDomainEvent } from '../index';

// ===== Test fixtures =====

class TestEntity extends Entity<string> {
  constructor(id: string, public name: string) {
    super(id);
  }
}

class Money extends ValueObject {
  constructor(private readonly amount: number, private readonly currency: string) {
    super();
    if (amount < 0) throw new Error('amount cannot be negative');
  }
  toSnapshot() {
    return Object.freeze({ amount: this.amount, currency: this.currency });
  }
  get value() { return this.amount; }
}

class TestAggregate extends AggregateRoot<string> {
  private _name: string;
  constructor(id: string, name: string) {
    super(id);
    this._name = name;
  }
  get name() { return this._name; }
  rename(newName: string) {
    this._name = newName;
    this.raise(createDomainEvent({
      eventType: 'test.renamed',
      aggregateId: this.id,
      aggregateType: 'Test',
      payload: { newName },
    }));
  }
  toSnapshot() { return Object.freeze({ id: this.id, name: this._name }); }
  fromSnapshot() { /* unused */ }
}

// ===== Tests =====

describe('Entity', () => {
  it('برابری بر اساس id', () => {
    const a = new TestEntity('1', 'foo');
    const b = new TestEntity('1', 'bar'); // اسم فرق دارد ولی id یکی
    expect(a.equals(b)).toBe(true);
  });

  it('عدم برابری با id متفاوت', () => {
    const a = new TestEntity('1', 'foo');
    const b = new TestEntity('2', 'foo');
    expect(a.equals(b)).toBe(false);
  });

  it('عدم برابری با نوع متفاوت', () => {
    const a = new TestEntity('1', 'foo');
    expect(a.equals('string')).toBe(false);
    expect(a.equals(null)).toBe(false);
    expect(a.equals({ id: '1' })).toBe(false);
  });

  it('id خالی خطا می‌اندازد', () => {
    expect(() => new TestEntity('', 'foo')).toThrow();
    expect(() => new TestEntity('  ', 'foo')).toThrow();
  });
});

describe('ValueObject', () => {
  it('برابری ساختاری', () => {
    const a = new Money(100, 'IRR');
    const b = new Money(100, 'IRR');
    expect(a.equals(b)).toBe(true);
  });

  it('عدم برابری با مقدار متفاوت', () => {
    const a = new Money(100, 'IRR');
    const b = new Money(200, 'IRR');
    expect(a.equals(b)).toBe(false);
  });

  it('عدم برابری با currency متفاوت', () => {
    const a = new Money(100, 'IRR');
    const b = new Money(100, 'USD');
    expect(a.equals(b)).toBe(false);
  });

  it('snapshot immutable', () => {
    const m = new Money(100, 'IRR');
    const snap = m.toSnapshot();
    expect(Object.isFrozen(snap)).toBe(true);
  });

  it('validation در constructor', () => {
    expect(() => new Money(-1, 'IRR')).toThrow();
  });
});

describe('AggregateRoot', () => {
  it('domain events جمع می‌شوند', () => {
    const agg = new TestAggregate('1', 'initial');
    expect(agg.domainEvents).toHaveLength(0);

    agg.rename('first');
    agg.rename('second');

    expect(agg.domainEvents).toHaveLength(2);
    expect(agg.domainEvents[0].eventType).toBe('test.renamed');
    expect(agg.domainEvents[1].payload).toEqual({ newName: 'second' });
  });

  it('clearDomainEvents', () => {
    const agg = new TestAggregate('1', 'x');
    agg.rename('y');
    expect(agg.domainEvents).toHaveLength(1);
    agg.clearDomainEvents();
    expect(agg.domainEvents).toHaveLength(0);
  });

  it('incrementVersion', () => {
    const agg = new TestAggregate('1', 'x');
    expect(agg.version).toBe(0);
    agg.incrementVersion();
    agg.incrementVersion();
    expect(agg.version).toBe(2);
  });
});

describe('Result', () => {
  it('ok با مقدار', () => {
    const r = ok(42);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe(42);
  });

  it('err با خطا', () => {
    const r = err(invariantViolation('test'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('type narrowing کار می‌کند', () => {
    const r: Result<number> = Math.random() > 0.5 ? ok(1) : err(invariantViolation('x'));
    if (r.ok) {
      expect(typeof r.value).toBe('number');
    } else {
      expect(r.error.kind).toBe('INVARIANT_VIOLATION');
    }
  });
});

describe('DomainEvent', () => {
  it('immutable است', () => {
    const e = createDomainEvent({
      eventType: 'test',
      aggregateId: '1',
      aggregateType: 'Test',
      payload: { a: 1 },
    });
    expect(Object.isFrozen(e.payload)).toBe(true);
  });

  it('eventId یکتا', () => {
    const e1 = createDomainEvent({
      eventType: 't',
      aggregateId: '1',
      aggregateType: 'T',
      payload: {},
    });
    const e2 = createDomainEvent({
      eventType: 't',
      aggregateId: '1',
      aggregateType: 'T',
      payload: {},
    });
    expect(e1.eventId).not.toBe(e2.eventId);
  });

  it('occurredAt به‌صورت پیش‌فرض اکنون', () => {
    const before = new Date().toISOString();
    const e = createDomainEvent({
      eventType: 't',
      aggregateId: '1',
      aggregateType: 'T',
      payload: {},
    });
    const after = new Date().toISOString();
    expect(e.occurredAt >= before).toBe(true);
    expect(e.occurredAt <= after).toBe(true);
  });
});
