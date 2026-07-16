/**
 * Metadata Kernel — هفت مسئولیت
 *
 * طبق توصیه CTO: این باید Kernel باشد نه صرفاً Registry.
 *
 *  ┌──────────────────────────────────────────────────────────────┐
 *  │  Register    — ثبت یک Metadata Definition با نسخه              │
 *  │  Resolve     — یافتن نسخه فعال برای کلید در یک لحظه             │
 *  │  Version     — append-only versioning                         │
 *  │  Dependency  — گراف وابستگی (Form V5 → Workflow V2 → Rule V3)  │
 *  │  Validation  — schema validation هنگام register                │
 *  │  Migration   — tracking migration‌های schema                   │
 *  │  Lifecycle   — Draft → Published → Deprecated → Archived       │
 *  └──────────────────────────────────────────────────────────────┘
 *
 * و مهم‌تر از همه: Compatibility Matrix —
 * قبل از publish، بررسی سازگاری نسخه‌های وابسته.
 */

// ===== Types =====

export type MetadataComponent = 'form' | 'workflow' | 'rule' | 'report' | 'dashboard';
export type LifecycleStage = 'DRAFT' | 'PUBLISHED' | 'DEPRECATED' | 'ARCHIVED';

// Re-export SemVer types و utilities از SemVer.ts (refactored for Fitness Function)
import { SemVer, parseSemVer, semVerToString, compareSemVer, satisfies } from './SemVer';
export { parseSemVer, semVerToString, compareSemVer, satisfies } from './SemVer';
export type { SemVer } from './SemVer';

export interface MetadataDefinition {
  /** کلید یکتا، مثلاً "work_order_form" */
  key: string;
  component: MetadataComponent;
  /** نسخه semantic */
  version: SemVer;
  /** schema/تعریف واقعی (JSON) */
  schema: Record<string, unknown>;
  /** نسخه‌هایی که این نسخه به آن‌ها وابسته است */
  dependencies?: DependencyRef[];
  lifecycle: LifecycleStage;
  /** زمان انتشار (اگر PUBLISHED) */
  publishedAt?: string;
  /** کاربر انتشاردهنده */
  publishedBy?: string;
  /** توضیحات تغییرات */
  changelog?: string;
  /** زمان ثبت */
  registeredAt: string;
}

export interface DependencyRef {
  component: MetadataComponent;
  key: string;
  /** حداقل نسخه سازگار */
  minVersion: SemVer;
  /** حداکثر نسخه سازگار (اختیاری) */
  maxVersion?: SemVer;
}

export interface CompatibilityResult {
  compatible: boolean;
  conflicts: CompatibilityConflict[];
}

export interface CompatibilityConflict {
  component: MetadataComponent;
  key: string;
  required: string; // ">=1.2.0"
  found: string;    // "1.0.0"
  message: string;
}

// ===== Registry (lookup) =====

interface RegistryEntry {
  byVersion: Map<string, MetadataDefinition>;
  activeVersion?: SemVer;
}

export class MetadataRegistry {
  private definitions: Map<string, RegistryEntry> = new Map();

  register(def: MetadataDefinition): void {
    let entry = this.definitions.get(def.key);
    if (!entry) {
      entry = { byVersion: new Map() };
      this.definitions.set(def.key, entry);
    }
    const vStr = semVerToString(def.version);
    if (entry.byVersion.has(vStr)) {
      throw new Error(`نسخه ${vStr} از «${def.key}» قبلاً ثبت شده است.`);
    }
    entry.byVersion.set(vStr, def);
    // اگر PUBLISHED و جدیدترین است، active می‌شود
    if (def.lifecycle === 'PUBLISHED') {
      if (!entry.activeVersion || compareSemVer(def.version, entry.activeVersion) > 0) {
        entry.activeVersion = def.version;
      }
    }
  }

  resolve(key: string, version?: SemVer): MetadataDefinition | undefined {
    const entry = this.definitions.get(key);
    if (!entry) return undefined;
    if (version) {
      return entry.byVersion.get(semVerToString(version));
    }
    if (!entry.activeVersion) return undefined;
    return entry.byVersion.get(semVerToString(entry.activeVersion));
  }

  /** آیا کلید اصلاً ثبت شده (هر نسخه، هر lifecycle)؟ */
  isRegistered(key: string): boolean {
    const entry = this.definitions.get(key);
    return !!entry && entry.byVersion.size > 0;
  }

  /** آخرین نسخه ثبت‌شده (بدون توجه به lifecycle) — برای cycle detection */
  latestVersion(key: string): MetadataDefinition | undefined {
    const entry = this.definitions.get(key);
    if (!entry || entry.byVersion.size === 0) return undefined;
    const all = Array.from(entry.byVersion.values());
    return all.sort((a, b) => compareSemVer(b.version, a.version))[0];
  }

  listVersions(key: string): MetadataDefinition[] {
    const entry = this.definitions.get(key);
    if (!entry) return [];
    return Array.from(entry.byVersion.values()).sort((a, b) => compareSemVer(b.version, a.version));
  }

  listByComponent(component: MetadataComponent): MetadataDefinition[] {
    const result: MetadataDefinition[] = [];
    for (const entry of this.definitions.values()) {
      for (const def of entry.byVersion.values()) {
        if (def.component === component && def.lifecycle === 'PUBLISHED') {
          result.push(def);
        }
      }
    }
    return result;
  }

  // ===== Discovery (هشتمین مسئولیت — پیشنهاد CTO) =====
  //
  // Discovery: هر موتور بتواند Metadata مربوط به خودش را خودش پیدا کند.
  // مثلاً Workflow Engine بپرسد «فرم‌هایی که به من وابسته‌اند کدام‌اند؟»
  // یا Form Engine بپرسد «workflow‌های فعال برای module_key=X کدام‌اند؟»
  //
  // تفاوت Discovery با Resolve:
  //   Resolve: کلید مشخص → نسخه مشخص
  //   Discovery: معیار → لیست تطبیق‌خورده‌ها

  /** جستجوی پیشرفته با معیار — قلب Discovery */
  discover(query: DiscoveryQuery): MetadataDefinition[] {
    const results: MetadataDefinition[] = [];
    for (const entry of this.definitions.values()) {
      for (const def of entry.byVersion.values()) {
        if (this.matchesDiscoveryQuery(def, query)) {
          results.push(def);
        }
      }
    }
    // مرتب‌سازی: PUBLISHED اول، بعد نسخه نزولی
    return results.sort((a, b) => {
      const aPub = a.lifecycle === 'PUBLISHED' ? 0 : 1;
      const bPub = b.lifecycle === 'PUBLISHED' ? 0 : 1;
      if (aPub !== bPub) return aPub - bPub;
      return compareSemVer(b.version, a.version);
    });
  }

  /** یافتن همه تعاریفی که به یک کلید خاص وابسته‌اند (معکوس dependency graph) */
  discoverDependents(key: string): MetadataDefinition[] {
    const results: MetadataDefinition[] = [];
    for (const entry of this.definitions.values()) {
      for (const def of entry.byVersion.values()) {
        if (def.dependencies?.some((d) => d.key === key)) {
          results.push(def);
        }
      }
    }
    return results;
  }

  /** یافتن تعاریف بر اساس tag (برای دسته‌بندی semantic) */
  discoverByTag(tag: string): MetadataDefinition[] {
    return this.discover({ tags: [tag] });
  }

  private matchesDiscoveryQuery(def: MetadataDefinition, query: DiscoveryQuery): boolean {
    if (query.component && def.component !== query.component) return false;
    if (query.key && def.key !== query.key) return false;
    if (query.lifecycle && def.lifecycle !== query.lifecycle) return false;
    if (query.versionRange) {
      if (!satisfies(def.version, query.versionRange.min, query.versionRange.max)) return false;
    }
    if (query.dependsOn) {
      const hasDep = def.dependencies?.some((d) => d.key === query.dependsOn);
      if (!hasDep) return false;
    }
    if (query.tags && query.tags.length > 0) {
      const defTags = (def as MetadataDefinitionWithTags).tags || [];
      if (!query.tags.every((t) => defTags.includes(t))) return false;
    }
    if (query.metadataMatch) {
      const defMeta = (def as MetadataDefinitionWithMetadata).metadata || {};
      for (const [k, v] of Object.entries(query.metadataMatch)) {
        if (defMeta[k] !== v) return false;
      }
    }
    return true;
  }

  /** تغییر lifecycle یک نسخه */
  setLifecycle(key: string, version: SemVer, stage: LifecycleStage): void {
    const entry = this.definitions.get(key);
    if (!entry) throw new Error(`«${key}» ثبت نشده است.`);
    const def = entry.byVersion.get(semVerToString(version));
    if (!def) throw new Error(`نسخه ${semVerToString(version)} از «${key}» یافت نشد.`);
    def.lifecycle = stage;
    if (stage === 'PUBLISHED') {
      if (!entry.activeVersion || compareSemVer(version, entry.activeVersion) > 0) {
        entry.activeVersion = version;
      }
      def.publishedAt = new Date().toISOString();
    }
  }

  clear(): void {
    this.definitions.clear();
  }
}

// ===== Discovery Types =====

export interface DiscoveryQuery {
  /** نوع کامپوننت (form/workflow/rule/report) */
  component?: MetadataComponent;
  /** کلید دقیق */
  key?: string;
  /** وضعیت lifecycle */
  lifecycle?: LifecycleStage;
  /** محدوده نسخه */
  versionRange?: { min: SemVer; max?: SemVer };
  /** فقط تعاریفی که به این کلید وابسته‌اند */
  dependsOn?: string;
  /** tag‌های مورد نظر (همه باید حاضر باشند) */
  tags?: string[];
  /** تطبیق metadata سفارشی */
  metadataMatch?: Record<string, unknown>;
}

/** Extension: تگ‌های اختیاری روی تعاریف */
export interface MetadataDefinitionWithTags extends MetadataDefinition {
  tags?: string[];
}

/** Extension: metadata سفخاری */
export interface MetadataDefinitionWithMetadata extends MetadataDefinition {
  metadata?: Record<string, unknown>;
}

// ===== Dependency Graph =====

export class DependencyGraph {
  constructor(private registry: MetadataRegistry) {}

  /** یافتن همه وابسته‌های یک تعریف (بازگشتی) */
  resolveDependencies(def: MetadataDefinition): MetadataDefinition[] {
    const result: MetadataDefinition[] = [];
    const visited = new Set<string>();

    const walk = (d: MetadataDefinition) => {
      for (const dep of d.dependencies || []) {
        const depKey = `${dep.component}:${dep.key}`;
        if (visited.has(depKey)) continue;
        visited.add(depKey);

        // اول نسخه فعال، اگر نبود آخرین نسخه ثبت‌شده
        const resolved = this.registry.resolve(dep.key) || this.registry.latestVersion(dep.key);
        if (resolved) {
          result.push(resolved);
          walk(resolved);
        }
      }
    };

    walk(def);
    return result;
  }

  /** بررسی چرخه وابستگی — نسخه فعال یا آخرین نسخه ثبت‌شده را بررسی می‌کند */
  hasCycle(def: MetadataDefinition): boolean {
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const check = (d: MetadataDefinition): boolean => {
      const key = `${d.component}:${d.key}:${semVerToString(d.version)}`;
      if (visiting.has(key)) return true;
      if (visited.has(key)) return false;
      visiting.add(key);

      for (const dep of d.dependencies || []) {
        // اول نسخه فعال، اگر نبود آخرین نسخه ثبت‌شده (برای شناسایی چرخه حتی قبل از publish)
        const resolved = this.registry.resolve(dep.key) || this.registry.latestVersion(dep.key);
        if (resolved && check(resolved)) return true;
      }

      visiting.delete(key);
      visited.add(key);
      return false;
    };

    return check(def);
  }
}

// ===== Compatibility Matrix =====

export class CompatibilityMatrix {
  constructor(private registry: MetadataRegistry) {}

  /**
   * بررسی سازگاری یک نسخه جدید با نسخه‌های فعال وابسته‌ها.
   * قبل از publish صدا زده می‌شود.
   */
  check(def: MetadataDefinition): CompatibilityResult {
    const conflicts: CompatibilityConflict[] = [];

    for (const dep of def.dependencies || []) {
      // تمایز کلیدی:
      //   - کلید اصلاً ثبت نشده → conflict (نصب‌نشده)
      //   - ثبت شده ولی هنوز publish نشده → نه conflict (اولین publish مجاز است)
      //   - publish شده ولی نسخه ناسازگار → conflict
      if (!this.registry.isRegistered(dep.key)) {
        conflicts.push({
          component: dep.component,
          key: dep.key,
          required: `>= ${semVerToString(dep.minVersion)}`,
          found: 'نصب‌نشده',
          message: `وابستگی «${dep.key}» هنوز ثبت نشده است.`,
        });
        continue;
      }

      const active = this.registry.resolve(dep.key);
      if (!active) {
        // ثبت شده ولی هنوز publish نشده — اولین publish مجاز است
        continue;
      }

      if (!satisfies(active.version, dep.minVersion, dep.maxVersion)) {
        const range = dep.maxVersion
          ? `>= ${semVerToString(dep.minVersion)} و <= ${semVerToString(dep.maxVersion)}`
          : `>= ${semVerToString(dep.minVersion)}`;
        conflicts.push({
          component: dep.component,
          key: dep.key,
          required: range,
          found: semVerToString(active.version),
          message: `نسخه فعال «${dep.key}» (${semVerToString(active.version)}) با محدوده مورد نیاز (${range}) سازگار نیست.`,
        });
      }
    }

    // بررسی معکوس: چه چیزهایی به این تعریف وابسته‌اند؟
    const dependents = this.findDependents(def.component, def.key);
    for (const dep of dependents) {
      const myDepOnThis = dep.dependencies?.find((d) => d.key === def.key);
      if (!myDepOnThis) continue;
      if (!satisfies(def.version, myDepOnThis.minVersion, myDepOnThis.maxVersion)) {
        conflicts.push({
          component: dep.component,
          key: dep.key,
          required: `نسخه‌ای که ${semVerToString(myDepOnThis.minVersion)}+ را پشتیبانی کند`,
          found: semVerToString(def.version),
          message: `«${dep.key}» نسخه ${semVerToString(dep.version)} به «${def.key}» >= ${semVerToString(myDepOnThis.minVersion)} وابسته است ولی شما در حال انتشار نسخه ${semVerToString(def.version)} هستید که ممکن است breaking باشد.`,
        });
      }
    }

    return { compatible: conflicts.length === 0, conflicts };
  }

  /** یافتن تعاریفی که به (component, key) وابسته‌اند */
  private findDependents(component: MetadataComponent, key: string): MetadataDefinition[] {
    const result: MetadataDefinition[] = [];
    for (const def of this.registry.listByComponent('form')) {
      if (def.dependencies?.some((d) => d.key === key)) result.push(def);
    }
    for (const def of this.registry.listByComponent('workflow')) {
      if (def.dependencies?.some((d) => d.key === key)) result.push(def);
    }
    for (const def of this.registry.listByComponent('report')) {
      if (def.dependencies?.some((d) => d.key === key)) result.push(def);
    }
    return result;
  }
}

// ===== Validation =====

export interface SchemaValidator {
  validate(schema: Record<string, unknown>): { valid: boolean; errors: string[] };
}

/** validator پایه — بررسی ساختار کلی schema */
export class BaseSchemaValidator implements SchemaValidator {
  validate(schema: Record<string, unknown>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!schema || typeof schema !== 'object') {
      errors.push('schema باید یک object باشد.');
      return { valid: false, errors };
    }
    if (Array.isArray(schema)) {
      errors.push('schema نباید array باشد.');
    }
    return { valid: errors.length === 0, errors };
  }
}

// ===== Migration Tracking =====

export interface MigrationRecord {
  name: string;
  appliedAt: string;
  checksum: string;
}

export class MigrationTracker {
  private applied: Map<string, MigrationRecord> = new Map();

  record(migration: MigrationRecord): void {
    this.applied.set(migration.name, migration);
  }

  isApplied(name: string): boolean {
    return this.applied.has(name);
  }

  list(): MigrationRecord[] {
    return Array.from(this.applied.values()).sort((a, b) => a.appliedAt.localeCompare(b.appliedAt));
  }
}

// ===== Kernel (ترکیب همه) =====

export interface PublishOptions {
  publishedBy: string;
  changelog?: string;
  /** اگر true، در صورت ناسازگاری خطا می‌اندازد */
  strict?: boolean;
}

export interface PublishResult {
  ok: boolean;
  version: SemVer;
  conflicts?: CompatibilityConflict[];
  error?: string;
}

export class MetadataKernel {
  readonly registry: MetadataRegistry;
  readonly dependencyGraph: DependencyGraph;
  readonly compatibilityMatrix: CompatibilityMatrix;
  readonly validator: SchemaValidator;
  readonly migrations: MigrationTracker;

  constructor(validator?: SchemaValidator) {
    this.registry = new MetadataRegistry();
    this.dependencyGraph = new DependencyGraph(this.registry);
    this.compatibilityMatrix = new CompatibilityMatrix(this.registry);
    this.validator = validator || new BaseSchemaValidator();
    this.migrations = new MigrationTracker();
  }

  /**
   * ثبت یک تعریف جدید (در وضعیت DRAFT).
   * validate می‌کند ولی سازگاری را چک نمی‌کند (آن هنگام publish است).
   */
  register(def: Omit<MetadataDefinition, 'lifecycle' | 'registeredAt'>): Result<MetadataDefinition> {
    const validation = this.validator.validate(def.schema);
    if (!validation.valid) {
      return err(domainError('VALIDATION', `schema نامعتبر: ${validation.errors.join('؛ ')}`));
    }

    const full: MetadataDefinition = {
      ...def,
      lifecycle: 'DRAFT',
      registeredAt: new Date().toISOString(),
    };

    // بررسی چرخه وابستگی
    if (this.dependencyGraph.hasCycle(full)) {
      return err(domainError('CONFLICT', `چرخه وابستگی شناسایی شد برای «${def.key}».`));
    }

    try {
      this.registry.register(full);
    } catch (e) {
      return err(domainError('CONFLICT', (e as Error).message));
    }
    return ok(full);
  }

  /**
   * انتشار یک نسخه DRAFT به PUBLISHED.
   * قبل از انتشار، سازگاری با نسخه‌های فعال بررسی می‌شود.
   */
  publish(key: string, version: SemVer, options: PublishOptions): PublishResult {
    const def = this.registry.resolve(key, version);
    if (!def) {
      return { ok: false, version, error: `نسخه ${semVerToString(version)} از «${key}» یافت نشد.` };
    }
    if (def.lifecycle === 'PUBLISHED') {
      return { ok: false, version, error: `این نسخه قبلاً منتشر شده است.` };
    }
    if (def.lifecycle === 'ARCHIVED') {
      return { ok: false, version, error: `نسخه آرشیوشده قابل انتشار نیست.` };
    }

    const compat = this.compatibilityMatrix.check(def);
    if (!compat.compatible && options.strict !== false) {
      return { ok: false, version, conflicts: compat.conflicts, error: 'ناسازگاری شناسایی شد.' };
    }

    this.registry.setLifecycle(key, version, 'PUBLISHED');
    def.publishedBy = options.publishedBy;
    def.changelog = options.changelog;

    return { ok: true, version };
  }

  /** منسوخ کردن یک نسخه */
  deprecate(key: string, version: SemVer): Result<void> {
    const def = this.registry.resolve(key, version);
    if (!def) return err(domainError('NOT_FOUND', `«${key}» نسخه ${semVerToString(version)} یافت نشد.`));
    this.registry.setLifecycle(key, version, 'DEPRECATED');
    return ok(undefined);
  }

  /** آرشیو کردن */
  archive(key: string, version: SemVer): Result<void> {
    const def = this.registry.resolve(key, version);
    if (!def) return err(domainError('NOT_FOUND', `«${key}» نسخه ${semVerToString(version)} یافت نشد.`));
    this.registry.setLifecycle(key, version, 'ARCHIVED');
    return ok(undefined);
  }

  /** resolve نسخه فعال */
  resolve(key: string): MetadataDefinition | undefined {
    return this.registry.resolve(key);
  }

  /** resolve نسخه خاص */
  resolveVersion(key: string, version: SemVer): MetadataDefinition | undefined {
    return this.registry.resolve(key, version);
  }
}

// ===== Re-imports (برای یک فایل بودن) =====
import { Result, ok, err, domainError } from '../../domain/shared';
