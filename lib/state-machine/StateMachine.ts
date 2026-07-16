/**
 * State Machine Engine
 *
 * یک پرایمیو مستقل برای مدیریت وضعیت موجودیت‌ها.
 * الهام گرفته از XState ولی ساده‌تر و بدون وابستگی خارجی.
 *
 * ویژگی‌ها:
 * - تعریف declarative (states + transitions + guards + actions)
 * - Guard: precondition برای transition (مثلاً «فقط اگر laborHours > 0»)
 * - Action: side effect همزمان با transition (مثلاً محاسبه cost)
 * - Event انتشار قبل و بعد از transition (برای audit)
 * - Type-safe: state و context به‌صورت generic
 *
 * این موتور داخل AggregateRoot استفاده می‌شود، نه در service.
 * این یعنی منطق وضعیت، هویت aggregate است، نه یک قابلیت جدا.
 */

// ===== Types =====

export type StateGuard<C> = (context: C, from: string, to: string) => boolean;
export type StateAction<C> = (context: C, from: string, to: string) => C | void;
export type TransitionListener<C> = (event: TransitionEvent<C>) => void;

export interface TransitionEvent<C> {
  from: string;
  to: string;
  trigger: string;
  context: C;
  timestamp: string;
  /** آیا guard این transition رد کرد؟ */
  guardPassed: boolean;
  /** پیام رد guard (اگر رد شده) */
  guardMessage?: string;
}

export interface Transition<C> {
  from: string;
  to: string;
  /** نام trigger که این transition را فعال می‌کند */
  trigger: string;
  /** precondition — اگر false برگرداند، transition رد می‌شود */
  guard?: StateGuard<C>;
  /** پیام قابل‌فهم برای وقتی guard رد می‌کند */
  guardMessage?: string;
  /** side effect همزمان با transition */
  action?: StateAction<C>;
  /** آیا این transition نیاز به تأیید دارد؟ (مثلاً برای CLOSE) */
  requiresApproval?: boolean;
}

export interface StateMachineDefinition<S extends string, C> {
  /** وضعیت اولیه */
  initial: S;
  /** همه وضعیت‌های مجاز */
  states: S[];
  /** همه transition‌های مجاز */
  transitions: Transition<C>[];
  /** وضعیت‌های پایانی — از آن‌ها هیچ transition‌ای خارج نمی‌شود */
  finalStates?: S[];
  /** listener برای audit/logging */
  onTransition?: TransitionListener<C>;
}

// ===== Engine =====

export class StateMachine<S extends string, C> {
  private current: S;
  private readonly definition: StateMachineDefinition<S, C>;
  private readonly transitionsByFrom: Map<string, Transition<C>[]> = new Map();
  private readonly listeners: Set<TransitionListener<C>> = new Set();

  constructor(definition: StateMachineDefinition<S, C>) {
    this.definition = definition;
    this.current = definition.initial;

    // index کردن transition‌ها بر اساس from برای lookup سریع
    for (const t of definition.transitions) {
      const list = this.transitionsByFrom.get(t.from) || [];
      list.push(t);
      this.transitionsByFrom.set(t.from, list);
    }

    if (definition.onTransition) {
      this.listeners.add(definition.onTransition);
    }

    // اعتبارسنجی تعریف
    this.validateDefinition();
  }

  /** وضعیت فعلی */
  get state(): S {
    return this.current;
  }

  /** آیا در وضعیت پایانی است؟ */
  get isFinal(): boolean {
    return (this.definition.finalStates || []).includes(this.current);
  }

  /**
   * تلاش برای اجرای یک trigger.
   * @returns true اگر transition موفق بود، false اگر رد شد.
   * @throws اگر trigger نامعتبر است (bug در کد، نه خطای کاربر)
   */
  canTrigger(trigger: string, context: C): { ok: boolean; reason?: string } {
    const transitions = this.transitionsByFrom.get(this.current) || [];
    const candidates = transitions.filter((t) => t.trigger === trigger);
    if (candidates.length === 0) {
      return { ok: false, reason: `trigger «${trigger}» از وضعیت «${this.current}» تعریف نشده است.` };
    }
    for (const t of candidates) {
      if (t.guard && !t.guard(context, this.current, t.to)) {
        return { ok: false, reason: t.guardMessage || `precondition برای ${this.current} → ${t.to} برقرار نیست.` };
      }
      return { ok: true };
    }
    return { ok: false, reason: 'هیچ transition معتبری یافت نشد.' };
  }

  /**
   * اجرای یک trigger.
   * اگر guard رد کند، خطا نمی‌اندازد بلکه false برمی‌گرداند.
   * این برای UX بهتر است (مثلاً disable دکمه).
   */
  trigger(trigger: string, context: C): { ok: boolean; reason?: string; newState?: S } {
    const check = this.canTrigger(trigger, context);
    if (!check.ok) {
      this.notifyListeners({
        from: this.current,
        to: this.current,
        trigger,
        context,
        timestamp: new Date().toISOString(),
        guardPassed: false,
        guardMessage: check.reason,
      });
      return { ok: false, reason: check.reason };
    }

    const transition = (this.transitionsByFrom.get(this.current) || []).find(
      (t) => t.trigger === trigger && (!t.guard || t.guard(context, this.current, t.to))
    );
    if (!transition) {
      return { ok: false, reason: 'transition یافت نشد.' };
    }

    const from = this.current;
    const to = transition.to as S;

    // اجرای action (می‌تواند context را تغییر دهد)
    let newContext = context;
    if (transition.action) {
      const result = transition.action(context, from, to);
      if (result !== undefined) {
        newContext = result;
      }
    }

    this.current = to;

    this.notifyListeners({
      from,
      to,
      trigger,
      context: newContext,
      timestamp: new Date().toISOString(),
      guardPassed: true,
    });

    return { ok: true, newState: to };
  }

  /**
   * force-set وضعیت — فقط برای بازسازی از snapshot.
   * هیچ transition یا action‌ای اجرا نمی‌کند.
   * نباید در منطق تجاری استفاده شود.
   */
  restoreState(state: S): void {
    if (!this.definition.states.includes(state)) {
      throw new Error(`وضعیت «${state}» در تعریف state machine وجود ندارد.`);
    }
    this.current = state;
  }

  /** همه trigger‌های مجاز از وضعیت فعلی */
  availableTriggers(): string[] {
    const transitions = this.transitionsByFrom.get(this.current) || [];
    return [...new Set(transitions.map((t) => t.trigger))];
  }

  /** افزودن listener برای audit */
  addListener(listener: TransitionListener<C>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ===== Internal =====

  private notifyListeners(event: TransitionEvent<C>): void {
    for (const l of this.listeners) {
      try {
        l(event);
      } catch {
        // listener نباید flow را بشکند
      }
    }
  }

  private validateDefinition(): void {
    const { states, transitions, initial } = this.definition;
    if (!states.includes(initial)) {
      throw new Error(`وضعیت اولیه «${initial}» در لیست states نیست.`);
    }
    for (const t of transitions) {
      if (!states.includes(t.from as S)) {
        throw new Error(`transition از وضعیت ناشناخته «${t.from}».`);
      }
      if (!states.includes(t.to as S)) {
        throw new Error(`transition به وضعیت ناشناخته «${t.to}».`);
      }
    }
  }
}

// ===== Builder (فلوی روان برای تعریف) =====

export class StateMachineBuilder<S extends string, C> {
  private states: S[] = [];
  private transitions: Transition<C>[] = [];
  private initial?: S;
  private finalStates: S[] = [];
  private onTransition?: TransitionListener<C>;

  setInitial(state: S): this {
    this.initial = state;
    return this;
  }

  addStates(...states: S[]): this {
    this.states.push(...states);
    return this;
  }

  addFinalStates(...states: S[]): this {
    this.finalStates.push(...states);
    return this;
  }

  addTransition(t: Transition<C>): this {
    this.transitions.push(t);
    return this;
  }

  /** helper: transition ساده بدون guard/action */
  simple(from: S, to: S, trigger: string): this {
    this.transitions.push({ from, to, trigger });
    return this;
  }

  onTransitionList(listener: TransitionListener<C>): this {
    this.onTransition = listener;
    return this;
  }

  build(): StateMachine<S, C> {
    if (!this.initial) {
      throw new Error('initial state تنظیم نشده است.');
    }
    return new StateMachine<S, C>({
      initial: this.initial,
      states: this.states,
      transitions: this.transitions,
      finalStates: this.finalStates,
      onTransition: this.onTransition,
    });
  }
}
