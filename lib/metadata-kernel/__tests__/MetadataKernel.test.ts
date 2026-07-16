/**
 * Metadata Kernel — Test Suite
 *
 * پوشش هفت مسئولیت Kernel:
 * - Register / Resolve / Version
 * - Dependency graph
 * - Compatibility Matrix (نکته ۶ CTO)
 * - Validation
 * - Lifecycle (Draft → Published → Deprecated → Archived)
 * - Migration tracking
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { MetadataKernel, parseSemVer, semVerToString, compareSemVer, satisfies } from '../MetadataKernel';

describe('SemVer utilities', () => {
  it('parseSemVer نسخه کامل', () => {
    const v = parseSemVer('1.2.3');
    expect(v).toEqual({ major: 1, minor: 2, patch: 3 });
  });

  it('parseSemVer با prerelease', () => {
    const v = parseSemVer('1.0.0-beta.1');
    expect(v.prerelease).toBe('beta.1');
  });

  it('parseSemVer نسخه نامعتبر خطا می‌اندازد', () => {
    expect(() => parseSemVer('1.2')).toThrow();
    expect(() => parseSemVer('abc')).toThrow();
  });

  it('compareSemVer: major بالاتر برنده', () => {
    expect(compareSemVer(parseSemVer('2.0.0'), parseSemVer('1.9.9'))).toBeGreaterThan(0);
  });

  it('compareSemVer: prerelease پایین‌تر از release', () => {
    expect(compareSemVer(parseSemVer('1.0.0-beta'), parseSemVer('1.0.0'))).toBeLessThan(0);
  });

  it('satisfies در محدوده', () => {
    expect(satisfies(parseSemVer('1.5.0'), parseSemVer('1.0.0'))).toBe(true);
    expect(satisfies(parseSemVer('0.9.0'), parseSemVer('1.0.0'))).toBe(false);
    expect(satisfies(parseSemVer('1.5.0'), parseSemVer('1.0.0'), parseSemVer('2.0.0'))).toBe(true);
    expect(satisfies(parseSemVer('2.5.0'), parseSemVer('1.0.0'), parseSemVer('2.0.0'))).toBe(false);
  });
});

describe('MetadataKernel — Register & Resolve', () => {
  let kernel: MetadataKernel;

  beforeEach(() => {
    kernel = new MetadataKernel();
  });

  it('register یک تعریف در وضعیت DRAFT', () => {
    const result = kernel.register({
      key: 'work_order_form',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: { fields: [] },
    });
    expect(result.ok).toBe(true);
    expect(result.value.lifecycle).toBe('DRAFT');
  });

  it('register دو نسخه از یک کلید', () => {
    kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.1.0'),
      schema: {},
    });
    const versions = kernel.registry.listVersions('form1');
    expect(versions).toHaveLength(2);
  });

  it('register نسخه تکراری خطا می‌اندازد', () => {
    kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    const result = kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    expect(result.ok).toBe(false);
  });

  it('resolve نسخه فعال قبل از publish برمی‌گرداند undefined', () => {
    kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    expect(kernel.resolve('form1')).toBeUndefined();
  });

  it('resolve نسخه فعال بعد از publish', () => {
    kernel.register({
      key: 'form1',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    kernel.publish('form1', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    const active = kernel.resolve('form1');
    expect(active).toBeDefined();
    expect(active!.version).toEqual(parseSemVer('1.0.0'));
    expect(active!.lifecycle).toBe('PUBLISHED');
  });

  it('resolve آخرین نسخه فعال وقتی چند نسخه منتشر شده', () => {
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('2.0.0'), schema: {} });
    kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.publish('f', parseSemVer('2.0.0'), { publishedBy: 'admin' });
    const active = kernel.resolve('f');
    expect(semVerToString(active!.version)).toBe('2.0.0');
  });
});

describe('MetadataKernel — Lifecycle', () => {
  let kernel: MetadataKernel;

  beforeEach(() => {
    kernel = new MetadataKernel();
  });

  it('DRAFT → PUBLISHED', () => {
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    const result = kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    expect(result.ok).toBe(true);
    expect(kernel.resolve('f')!.lifecycle).toBe('PUBLISHED');
  });

  it('PUBLISHED → DEPRECATED', () => {
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.deprecate('f', parseSemVer('1.0.0'));
    // هنوز active است چون active فقط در publish set می‌شود
    const def = kernel.resolveVersion('f', parseSemVer('1.0.0'));
    expect(def!.lifecycle).toBe('DEPRECATED');
  });

  it('PUBLISHED → ARCHIVED', () => {
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.archive('f', parseSemVer('1.0.0'));
    const def = kernel.resolveVersion('f', parseSemVer('1.0.0'));
    expect(def!.lifecycle).toBe('ARCHIVED');
  });

  it('publish نسخه ARCHIVED رد می‌شود', () => {
    kernel.register({ key: 'f', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.archive('f', parseSemVer('1.0.0'));
    const result = kernel.publish('f', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('آرشیو');
  });
});

describe('MetadataKernel — Compatibility Matrix (CTO نکته ۶)', () => {
  let kernel: MetadataKernel;

  beforeEach(() => {
    kernel = new MetadataKernel();
  });

  it('publish مجاز وقتی وابسته‌ها سازگارند', () => {
    // ابتدا workflow را ثبت و publish کن
    kernel.register({
      key: 'wo_workflow',
      component: 'workflow',
      version: parseSemVer('2.0.0'),
      schema: { steps: [] },
    });
    kernel.publish('wo_workflow', parseSemVer('2.0.0'), { publishedBy: 'admin' });

    // حالا فرمی که به workflow >= 1.5.0 وابسته است
    const result = kernel.register({
      key: 'wo_form',
      component: 'form',
      version: parseSemVer('5.0.0'),
      schema: { fields: [] },
      dependencies: [
        { component: 'workflow', key: 'wo_workflow', minVersion: parseSemVer('1.5.0') },
      ],
    });
    expect(result.ok).toBe(true);

    const publishResult = kernel.publish('wo_form', parseSemVer('5.0.0'), { publishedBy: 'admin' });
    expect(publishResult.ok).toBe(true);
  });

  it('publish رد می‌شود وقتی وابسته نسخه پایین‌تر از min دارد', () => {
    // workflow نسخه 1.0.0 فعال
    kernel.register({
      key: 'wo_workflow',
      component: 'workflow',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    kernel.publish('wo_workflow', parseSemVer('1.0.0'), { publishedBy: 'admin' });

    // فرم جدید که به workflow >= 2.0.0 وابسته است
    kernel.register({
      key: 'wo_form',
      component: 'form',
      version: parseSemVer('5.0.0'),
      schema: {},
      dependencies: [
        { component: 'workflow', key: 'wo_workflow', minVersion: parseSemVer('2.0.0') },
      ],
    });

    const publishResult = kernel.publish('wo_form', parseSemVer('5.0.0'), { publishedBy: 'admin' });
    expect(publishResult.ok).toBe(false);
    expect(publishResult.conflicts!.length).toBeGreaterThan(0);
    expect(publishResult.conflicts![0].message).toContain('سازگار نیست');
  });

  it('publish رد می‌شود وقتی وابسته هنوز ثبت نشده', () => {
    kernel.register({
      key: 'wo_form',
      component: 'form',
      version: parseSemVer('5.0.0'),
      schema: {},
      dependencies: [
        { component: 'workflow', key: 'missing_workflow', minVersion: parseSemVer('1.0.0') },
      ],
    });
    const result = kernel.publish('wo_form', parseSemVer('5.0.0'), { publishedBy: 'admin' });
    expect(result.ok).toBe(false);
    expect(result.conflicts![0].found).toBe('نصب‌نشده');
  });

  it('publish با maxVersion رعایت می‌شود', () => {
    kernel.register({
      key: 'wo_workflow',
      component: 'workflow',
      version: parseSemVer('3.0.0'),
      schema: {},
    });
    kernel.publish('wo_workflow', parseSemVer('3.0.0'), { publishedBy: 'admin' });

    kernel.register({
      key: 'wo_form',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [
        { component: 'workflow', key: 'wo_workflow', minVersion: parseSemVer('1.0.0'), maxVersion: parseSemVer('2.0.0') },
      ],
    });
    const result = kernel.publish('wo_form', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    expect(result.ok).toBe(false);
    expect(result.conflicts!.length).toBeGreaterThan(0);
  });
});

describe('MetadataKernel — Validation', () => {
  it('schema نامعتبر رد می‌شود', () => {
    const kernel = new MetadataKernel();
    const result = kernel.register({
      key: 'f',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: 'not-an-object' as any,
    });
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('VALIDATION');
  });

  it('schema array رد می‌شود', () => {
    const kernel = new MetadataKernel();
    const result = kernel.register({
      key: 'f',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: [1, 2, 3] as any,
    });
    expect(result.ok).toBe(false);
  });
});

describe('MetadataKernel — Dependency Graph', () => {
  it('چرخه وابستگی شناسایی می‌شود', () => {
    const kernel = new MetadataKernel();
    // A → B → A (cycle)
    kernel.register({
      key: 'A',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'form', key: 'B', minVersion: parseSemVer('1.0.0') }],
    });
    kernel.register({
      key: 'B',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'form', key: 'A', minVersion: parseSemVer('1.0.0') }],
    });
    kernel.publish('A', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.publish('B', parseSemVer('1.0.0'), { publishedBy: 'admin' });

    // تلاش برای register نسخه جدید A که چرخه ایجاد می‌کند
    const result = kernel.register({
      key: 'A',
      component: 'form',
      version: parseSemVer('2.0.0'),
      schema: {},
      dependencies: [{ component: 'form', key: 'B', minVersion: parseSemVer('1.0.0') }],
    });
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('CONFLICT');
  });

  it('resolveDependencies همه زنجیره را برمی‌گرداند', () => {
    const kernel = new MetadataKernel();
    kernel.register({
      key: 'A',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'workflow', key: 'B', minVersion: parseSemVer('1.0.0') }],
    });
    kernel.register({
      key: 'B',
      component: 'workflow',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'rule', key: 'C', minVersion: parseSemVer('1.0.0') }],
    });
    kernel.register({
      key: 'C',
      component: 'rule',
      version: parseSemVer('1.0.0'),
      schema: {},
    });
    kernel.publish('A', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.publish('B', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.publish('C', parseSemVer('1.0.0'), { publishedBy: 'admin' });

    const a = kernel.resolve('A')!;
    const deps = kernel.dependencyGraph.resolveDependencies(a);
    expect(deps.map((d) => d.key)).toEqual(expect.arrayContaining(['B', 'C']));
  });
});

describe('MetadataKernel — Migration Tracker', () => {
  it('record و isApplied', () => {
    const kernel = new MetadataKernel();
    kernel.migrations.record({
      name: '001_init',
      appliedAt: new Date().toISOString(),
      checksum: 'abc',
    });
    expect(kernel.migrations.isApplied('001_init')).toBe(true);
    expect(kernel.migrations.isApplied('002_next')).toBe(false);
  });

  it('list به ترتیب زمان', () => {
    const kernel = new MetadataKernel();
    kernel.migrations.record({ name: 'b', appliedAt: '2024-02-01', checksum: 'x' });
    kernel.migrations.record({ name: 'a', appliedAt: '2024-01-01', checksum: 'y' });
    const list = kernel.migrations.list();
    expect(list[0].name).toBe('a');
    expect(list[1].name).toBe('b');
  });
});

// ===== Discovery (هشتمین مسئولیت — پیشنهاد CTO) =====

describe('MetadataKernel — Discovery', () => {
  let kernel: MetadataKernel;

  beforeEach(() => {
    kernel = new MetadataKernel();
    // Setup: 3 form, 2 workflow, 1 rule
    kernel.register({ key: 'form_a', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.register({ key: 'form_a', component: 'form', version: parseSemVer('2.0.0'), schema: {} });
    kernel.register({ key: 'form_b', component: 'form', version: parseSemVer('1.0.0'), schema: {} });
    kernel.register({ key: 'wf_a', component: 'workflow', version: parseSemVer('1.0.0'), schema: {} });
    kernel.register({ key: 'wf_b', component: 'workflow', version: parseSemVer('1.0.0'), schema: {} });
    kernel.register({ key: 'rule_a', component: 'rule', version: parseSemVer('1.0.0'), schema: {} });
    kernel.publish('form_a', parseSemVer('1.0.0'), { publishedBy: 'admin' });
    kernel.publish('form_a', parseSemVer('2.0.0'), { publishedBy: 'admin' });
    kernel.publish('wf_a', parseSemVer('1.0.0'), { publishedBy: 'admin' });
  });

  it('discover بر اساس component', () => {
    const forms = kernel.registry.discover({ component: 'form' });
    expect(forms.length).toBeGreaterThanOrEqual(3); // form_a v1, v2, form_b
    expect(forms.every((f) => f.component === 'form')).toBe(true);
  });

  it('discover بر اساس component + lifecycle', () => {
    const publishedForms = kernel.registry.discover({ component: 'form', lifecycle: 'PUBLISHED' });
    // form_a v1, form_a v2 منتشر شده، form_b هنوز DRAFT
    expect(publishedForms.length).toBe(2);
    expect(publishedForms.every((f) => f.lifecycle === 'PUBLISHED')).toBe(true);
  });

  it('discover بر اساس key', () => {
    const versions = kernel.registry.discover({ key: 'form_a' });
    expect(versions).toHaveLength(2);
  });

  it('discoverDependents: یافتن وابسته‌های یک کلید', () => {
    // form_new به wf_a وابسته است
    kernel.register({
      key: 'form_dependent',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'workflow', key: 'wf_a', minVersion: parseSemVer('1.0.0') }],
    });
    const dependents = kernel.registry.discoverDependents('wf_a');
    expect(dependents.map((d) => d.key)).toContain('form_dependent');
  });

  it('discover با dependsOn filter', () => {
    kernel.register({
      key: 'form_x',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
      dependencies: [{ component: 'workflow', key: 'wf_b', minVersion: parseSemVer('1.0.0') }],
    });
    const formsDependentOnWfB = kernel.registry.discover({ dependsOn: 'wf_b' });
    expect(formsDependentOnWfB).toHaveLength(1);
    expect(formsDependentOnWfB[0].key).toBe('form_x');
  });

  it('discover با versionRange', () => {
    const v2Only = kernel.registry.discover({
      key: 'form_a',
      versionRange: { min: parseSemVer('2.0.0') },
    });
    expect(v2Only).toHaveLength(1);
    expect(semVerToString(v2Only[0].version)).toBe('2.0.0');
  });

  it('discover نتیجه خالی برای معیار نامطبق', () => {
    const empty = kernel.registry.discover({ component: 'rule', lifecycle: 'PUBLISHED' });
    expect(empty).toHaveLength(0); // rule_a هنوز DRAFT است
  });

  it('discoverByTag (با فرض tag روی تعریف)', () => {
    // ثبت تعریف با tag
    const result = kernel.register({
      key: 'tagged_form',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    } as any);
    if (result.ok) {
      (result.value as any).tags = ['critical', 'maintenance'];
    }
    const critical = kernel.registry.discoverByTag('critical');
    expect(critical.length).toBeGreaterThanOrEqual(1);
    expect(critical.some((d) => d.key === 'tagged_form')).toBe(true);
  });

  it('discover با metadataMatch', () => {
    const result = kernel.register({
      key: 'meta_form',
      component: 'form',
      version: parseSemVer('1.0.0'),
      schema: {},
    } as any);
    if (result.ok) {
      (result.value as any).metadata = { module: 'maintenance', priority: 'high' };
    }
    const matches = kernel.registry.discover({ metadataMatch: { module: 'maintenance' } });
    expect(matches.some((d) => d.key === 'meta_form')).toBe(true);
  });

  it('discover مرتب‌سازی: PUBLISHED اول', () => {
    const forms = kernel.registry.discover({ component: 'form' });
    // form_a (PUBLISHED) باید قبل از form_b (DRAFT) باشد
    const firstPublished = forms.findIndex((f) => f.lifecycle === 'PUBLISHED');
    const firstDraft = forms.findIndex((f) => f.lifecycle === 'DRAFT');
    expect(firstPublished).toBeLessThan(firstDraft);
    expect(firstPublished).toBeGreaterThanOrEqual(0);
  });
});
