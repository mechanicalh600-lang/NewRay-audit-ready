/**
 * State Machine Engine — Test Suite
 *
 * این تست‌ها رفتار اصلی State Machine را پوشش می‌دهند:
 * - transition موفق
 * - transition رد شده توسط guard
 * - trigger نامعتبر
 * - final states
 * - restore از snapshot
 * - listener‌ها
 * - builder validation
 */

import { describe, it, expect, vi } from 'vitest';
import { StateMachine, StateMachineBuilder } from '../StateMachine';

type Ctx = { value: number; logs: string[] };

function buildTestMachine() {
  return new StateMachineBuilder<string, Ctx>()
    .setInitial('IDLE')
    .addStates('IDLE', 'RUNNING', 'PAUSED', 'DONE', 'CANCELLED')
    .addFinalStates('DONE', 'CANCELLED')
    .addTransition({ from: 'IDLE', to: 'RUNNING', trigger: 'start' })
    .addTransition({
      from: 'RUNNING',
      to: 'PAUSED',
      trigger: 'pause',
    })
    .addTransition({
      from: 'PAUSED',
      to: 'RUNNING',
      trigger: 'resume',
    })
    .addTransition({
      from: 'RUNNING',
      to: 'DONE',
      trigger: 'finish',
      guard: (ctx) => ctx.value > 0,
      guardMessage: 'value باید > 0 باشد.',
      action: (ctx) => {
        ctx.logs.push('finishing');
        return ctx;
      },
    })
    .addTransition({ from: 'IDLE', to: 'CANCELLED', trigger: 'cancel' })
    .addTransition({ from: 'RUNNING', to: 'CANCELLED', trigger: 'cancel' })
    .build();
}

describe('StateMachine', () => {
  it('شروع با initial state', () => {
    const sm = buildTestMachine();
    expect(sm.state).toBe('IDLE');
    expect(sm.isFinal).toBe(false);
  });

  it('transition موفق', () => {
    const sm = buildTestMachine();
    const result = sm.trigger('start', { value: 0, logs: [] });
    expect(result.ok).toBe(true);
    expect(result.newState).toBe('RUNNING');
    expect(sm.state).toBe('RUNNING');
  });

  it('guard رد می‌کند وقتی precondition برقرار نیست', () => {
    const sm = buildTestMachine();
    sm.trigger('start', { value: 0, logs: [] });
    const result = sm.trigger('finish', { value: 0, logs: [] });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('value باید > 0');
    expect(sm.state).toBe('RUNNING'); // تغییر نکرده
  });

  it('guard قبول می‌کند وقتی precondition برقرار است', () => {
    const sm = buildTestMachine();
    sm.trigger('start', { value: 0, logs: [] });
    const result = sm.trigger('finish', { value: 5, logs: [] });
    expect(result.ok).toBe(true);
    expect(sm.state).toBe('DONE');
    expect(sm.isFinal).toBe(true);
  });

  it('action اجرا می‌شود هنگام transition', () => {
    const sm = buildTestMachine();
    const ctx = { value: 5, logs: [] as string[] };
    sm.trigger('start', ctx);
    sm.trigger('finish', ctx);
    expect(ctx.logs).toContain('finishing');
  });

  it('trigger نامعتبر از وضعیت فعلی رد می‌شود', () => {
    const sm = buildTestMachine();
    // از IDLE نمی‌توان finish زد
    const result = sm.trigger('finish', { value: 5, logs: [] });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('تعریف نشده');
  });

  it('final state هیچ transition‌ای نمی‌پذیرد', () => {
    const sm = buildTestMachine();
    sm.trigger('start', { value: 5, logs: [] });
    sm.trigger('finish', { value: 5, logs: [] });
    expect(sm.isFinal).toBe(true);
    // از DONE نمی‌توان کاری کرد
    const result = sm.trigger('cancel', { value: 0, logs: [] });
    expect(result.ok).toBe(false);
  });

  it('canTrigger بدون تغییر وضعیت بررسی می‌کند', () => {
    const sm = buildTestMachine();
    const check = sm.canTrigger('start', { value: 0, logs: [] });
    expect(check.ok).toBe(true);
    expect(sm.state).toBe('IDLE'); // تغییر نکرده
  });

  it('availableTriggers لیست درست برمی‌گرداند', () => {
    const sm = buildTestMachine();
    expect(sm.availableTriggers()).toEqual(expect.arrayContaining(['start', 'cancel']));
    sm.trigger('start', { value: 0, logs: [] });
    expect(sm.availableTriggers()).toEqual(expect.arrayContaining(['pause', 'finish', 'cancel']));
  });

  it('restoreState برای بازسازی از snapshot', () => {
    const sm = buildTestMachine();
    sm.restoreState('PAUSED');
    expect(sm.state).toBe('PAUSED');
  });

  it('restoreState با وضعیت نامعتبر خطا می‌اندازد', () => {
    const sm = buildTestMachine();
    expect(() => sm.restoreState('INVALID' as any)).toThrow();
  });

  it('listener هنگام transition موفق صدا زده می‌شود', () => {
    const listener = vi.fn();
    const sm = buildTestMachine();
    sm.addListener(listener);
    sm.trigger('start', { value: 0, logs: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'IDLE', to: 'RUNNING', guardPassed: true })
    );
  });

  it('listener هنگام رد guard هم صدا زده می‌شود (برای audit)', () => {
    const listener = vi.fn();
    const sm = buildTestMachine();
    sm.addListener(listener);
    sm.trigger('start', { value: 0, logs: [] });
    sm.trigger('finish', { value: 0, logs: [] }); // guard رد می‌کند
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ guardPassed: false, guardMessage: expect.any(String) })
    );
  });

  it('listener خطا نمی‌اندازد اگر یک listener fail شود', () => {
    const badListener = () => { throw new Error('boom'); };
    const goodListener = vi.fn();
    const sm = buildTestMachine();
    sm.addListener(badListener);
    sm.addListener(goodListener);
    expect(() => sm.trigger('start', { value: 0, logs: [] })).not.toThrow();
    expect(goodListener).toHaveBeenCalled();
  });

  it('builder با initial تنظیم‌نشده خطا می‌اندازد', () => {
    expect(() => new StateMachineBuilder<string, Ctx>().addStates('A').build()).toThrow('initial');
  });

  it('builder با transition به وضعیت ناشناخته خطا می‌اندازد', () => {
    expect(() =>
      new StateMachineBuilder<string, Ctx>()
        .setInitial('A')
        .addStates('A')
        .addTransition({ from: 'A', to: 'B', trigger: 'go' })
        .build()
    ).toThrow('ناشناخته');
  });

  it('simple helper transition بدون guard می‌سازد', () => {
    const sm = new StateMachineBuilder<string, Ctx>()
      .setInitial('A')
      .addStates('A', 'B')
      .simple('A', 'B', 'go')
      .build();
    const result = sm.trigger('go', { value: 0, logs: [] });
    expect(result.ok).toBe(true);
    expect(sm.state).toBe('B');
  });
});
