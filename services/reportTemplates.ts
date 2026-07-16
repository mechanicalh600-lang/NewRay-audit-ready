import { api } from '../apiClient';
import { validateReportTemplateBody } from '../utils/validateDesignJson';

export type ElementType =
  | 'HEADER'
  | 'TEXT'
  | 'TABLE'
  | 'CHART_BAR'
  | 'CHART_PIE'
  | 'CHART_LINE'
  | 'CHART_AREA'
  | 'CHART_RADAR'
  | 'STAT_CARD'
  | 'IMAGE';

export type BandType =
  | 'reportHeader'
  | 'pageHeader'
  | 'groupHeader'
  | 'detail'
  | 'groupFooter'
  | 'reportFooter'
  | 'pageFooter';

export type ParameterType = 'text' | 'number' | 'date' | 'boolean' | 'select';
export type AggregationType = 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'COUNT';

export interface ReportTemplateParameter {
  id: string;
  key: string;
  label: string;
  type: ParameterType;
  required?: boolean;
  defaultValue?: any;
  options?: { label: string; value: any }[];
}

export interface ReportTemplateFilter {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
  value: any;
  source?: 'record' | 'parameter' | 'literal';
}

export interface ReportTemplateSort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface ReportTemplateGroup {
  field: string;
  label?: string;
}

export interface ReportTemplateAggregate {
  field: string;
  fn: AggregationType;
  as: string;
}

export interface ReportTemplateCalculatedField {
  key: string;
  expression: string;
}

export interface ReportTemplateDataset {
  id: string;
  source: string;
  alias?: string;
  joins?: { source: string; localField: string; foreignField: string; alias?: string }[];
  filters?: ReportTemplateFilter[];
  sort?: ReportTemplateSort[];
  groupBy?: ReportTemplateGroup[];
  aggregates?: ReportTemplateAggregate[];
  calculatedFields?: ReportTemplateCalculatedField[];
  masterDatasetId?: string;
  relationField?: string;
}

export interface ReportPageSettings {
  size: 'A4' | 'A3' | 'Letter';
  orientation: 'portrait' | 'landscape';
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  keepTogether?: boolean;
}

export interface GovernanceRules {
  requiredRoles?: string[];
  requiresApproval?: boolean;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface ReportElement {
  id: string;
  type: ElementType;
  layout: { x: number; y: number; width: number; height: number };
  band?: BandType;
  props: Record<string, any>;
}

export interface ReportTemplate {
  id: string;
  title: string;
  targetModule: string;
  elements: ReportElement[];
  version: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  createdByUsername?: string;
  datasets?: ReportTemplateDataset[];
  parameters?: ReportTemplateParameter[];
  pageSettings?: ReportPageSettings;
  governance?: GovernanceRules;
}

const STORAGE_KEY = 'report_templates_v1';
const AUDIT_KEY = 'report_templates_audit_v1';
const RUNTIME_CACHE_KEY = 'report_runtime_cache_v1';

const defaultPageSettings: ReportPageSettings = {
  size: 'A4',
  orientation: 'portrait',
  marginTop: 12,
  marginRight: 12,
  marginBottom: 12,
  marginLeft: 12,
  keepTogether: true,
};

const normalizeModuleId = (raw: string) =>
  String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\/#]/g, '')
    .replace(/[-_\s]/g, '');

const safeParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const getValue = (row: any, path: string): any =>
  String(path || '')
    .split('.')
    .filter(Boolean)
    .reduce((acc: any, key: string) => (acc === null || acc === undefined ? undefined : acc[key]), row);

const toNumber = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
};

const isNumeric = (value: unknown) => Number.isFinite(Number(String(value ?? '').replace(/,/g, '').trim()));

const ensureTemplateShape = (raw: ReportTemplate): ReportTemplate => ({
  ...raw,
  datasets: raw.datasets || [],
  parameters: raw.parameters || [],
  pageSettings: { ...defaultPageSettings, ...(raw.pageSettings || {}) },
  governance: {
    requiredRoles: raw.governance?.requiredRoles || [],
    requiresApproval: !!raw.governance?.requiresApproval,
    approvedBy: raw.governance?.approvedBy || null,
    approvedAt: raw.governance?.approvedAt || null,
  },
  elements: (raw.elements || []).map(el => ({ ...el, band: el.band || 'detail' })),
});

const appendAuditLog = (event: string, template: Partial<ReportTemplate>) => {
  if (typeof window === 'undefined') return;
  const logs = safeParse<any[]>(localStorage.getItem(AUDIT_KEY), []);
  logs.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    event,
    templateId: template.id,
    moduleId: template.targetModule,
    version: template.version,
    at: new Date().toISOString(),
  });
  localStorage.setItem(AUDIT_KEY, JSON.stringify(logs.slice(-500)));
};

const evaluateFilter = (left: any, operator: ReportTemplateFilter['operator'], right: any) => {
  if (operator === 'eq') return String(left ?? '') === String(right ?? '');
  if (operator === 'neq') return String(left ?? '') !== String(right ?? '');
  if (operator === 'gt') return toNumber(left) > toNumber(right);
  if (operator === 'gte') return toNumber(left) >= toNumber(right);
  if (operator === 'lt') return toNumber(left) < toNumber(right);
  if (operator === 'lte') return toNumber(left) <= toNumber(right);
  if (operator === 'contains') return String(left ?? '').toLowerCase().includes(String(right ?? '').toLowerCase());
  return true;
};

const aggregateRows = (rows: any[], aggregates: ReportTemplateAggregate[] = []) => {
  const out: Record<string, any> = {};
  for (const agg of aggregates) {
    const nums = rows.map(r => toNumber(getValue(r, agg.field)));
    if (agg.fn === 'COUNT') out[agg.as] = rows.length;
    if (agg.fn === 'SUM') out[agg.as] = nums.reduce((a, b) => a + b, 0);
    if (agg.fn === 'AVG') out[agg.as] = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    if (agg.fn === 'MIN') out[agg.as] = nums.length ? Math.min(...nums) : 0;
    if (agg.fn === 'MAX') out[agg.as] = nums.length ? Math.max(...nums) : 0;
  }
  return out;
};

const resolveFunction = (name: string, args: any[]) => {
  const upper = name.toUpperCase();
  if (upper === 'IF') return args[0] ? args[1] : args[2];
  if (upper === 'SUM') return args.reduce((acc, v) => acc + toNumber(v), 0);
  if (upper === 'AVG') return args.length ? args.reduce((acc, v) => acc + toNumber(v), 0) / args.length : 0;
  if (upper === 'MIN') return args.length ? Math.min(...args.map(toNumber)) : 0;
  if (upper === 'MAX') return args.length ? Math.max(...args.map(toNumber)) : 0;
  if (upper === 'ROUND') return Math.round(toNumber(args[0]) * Math.pow(10, toNumber(args[1] ?? 0))) / Math.pow(10, toNumber(args[1] ?? 0));
  if (upper === 'CONCAT') return args.map(v => String(v ?? '')).join('');
  if (upper === 'DATE_DIFF') {
    const from = new Date(args[0]);
    const to = new Date(args[1]);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
    return Math.floor((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
  }
  return null;
};

const splitFunctionArgs = (input: string): string[] => {
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if ((ch === '"' || ch === "'") && input[i - 1] !== '\\') {
      if (!quote) {
        quote = ch as '"' | "'";
      } else if (quote === ch) {
        quote = null;
      }
      current += ch;
      continue;
    }
    if (!quote) {
      if (ch === '(') {
        depth += 1;
        current += ch;
        continue;
      }
      if (ch === ')') {
        depth = Math.max(0, depth - 1);
        current += ch;
        continue;
      }
      if (ch === ',' && depth === 0) {
        if (current.trim()) args.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) args.push(current.trim());
  return args;
};

const parseExpressionToken = (token: string, context: Record<string, any>) => {
  const trimmed = String(token || '').trim();
  if (!trimmed) return null;
  if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
    return trimmed.slice(1, -1);
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (trimmed === 'undefined') return undefined;
  if (isNumeric(trimmed)) return Number(trimmed);
  const nestedFn = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\((.*)\)$/);
  if (nestedFn) return evaluateTemplateExpression(trimmed, context);
  return getValue(context, trimmed) ?? context[trimmed];
};

/* ---------------------------------------------------------------------
 * ارزیاب عبارت امن (بدون eval/new Function) — فقط عملیات زیر را پشتیبانی
 * می‌کند: + - * / %، مقایسه (>< >= <= == === != !==)، منطقی (&& || !)،
 * پرانتز، لیترال‌های عدد/رشته/بولین، و شناسه‌ها (از طریق getValue).
 * هر عبارت خارج از این مجموعه (مثل دسترسی به متدها، window، constructor و…)
 * با خطا رد می‌شود → کد تزریقی اجرا نخواهد شد.
 * ------------------------------------------------------------------- */
type SafeToken =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'null' }
  | { kind: 'ident'; value: string }
  | { kind: 'op'; value: string }
  | { kind: 'lparen' }
  | { kind: 'rparen' };

const SAFE_OPS = new Set([
  '+', '-', '*', '/', '%', '**',
  '>', '<', '>=', '<=', '==', '!=', '===', '!==',
  '&&', '||', '!',
]);

function tokenizeSafeExpression(input: string): SafeToken[] {
  const tokens: SafeToken[] = [];
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { i += 1; continue; }
    if (ch === '(') { tokens.push({ kind: 'lparen' }); i += 1; continue; }
    if (ch === ')') { tokens.push({ kind: 'rparen' }); i += 1; continue; }
    // number (including decimal)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      let num = '';
      while (i < n && /[0-9.]/.test(input[i])) { num += input[i]; i += 1; }
      const val = Number(num);
      if (Number.isNaN(val)) throw new Error('invalid number');
      tokens.push({ kind: 'num', value: val });
      continue;
    }
    // string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let str = '';
      i += 1;
      while (i < n && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < n) { str += input[i + 1]; i += 2; continue; }
        str += input[i]; i += 1;
      }
      if (i >= n) throw new Error('unterminated string');
      i += 1; // skip closing quote
      tokens.push({ kind: 'str', value: str });
      continue;
    }
    // identifier (letters, digits, underscore, dot for path)
    if (/[A-Za-z_]/.test(ch)) {
      let id = '';
      while (i < n && /[A-Za-z0-9_.]/.test(input[i])) { id += input[i]; i += 1; }
      const lower = id.toLowerCase();
      if (lower === 'true') { tokens.push({ kind: 'bool', value: true }); continue; }
      if (lower === 'false') { tokens.push({ kind: 'bool', value: false }); continue; }
      if (lower === 'null') { tokens.push({ kind: 'null' }); continue; }
      if (lower === 'undefined') { tokens.push({ kind: 'null' }); continue; }
      tokens.push({ kind: 'ident', value: id });
      continue;
    }
    // operators (multi-char first)
    const three = input.slice(i, i + 3);
    const two = input.slice(i, i + 2);
    if (three === '===' || three === '!==') { tokens.push({ kind: 'op', value: three }); i += 3; continue; }
    if (two === '>=' || two === '<=' || two === '==' || two === '!=' || two === '&&' || two === '||' || two === '**') {
      tokens.push({ kind: 'op', value: two }); i += 2; continue;
    }
    if (SAFE_OPS.has(ch)) { tokens.push({ kind: 'op', value: ch }); i += 1; continue; }
    throw new Error(`unexpected character '${ch}'`);
  }
  return tokens;
}

class SafeExprParser {
  private pos = 0;
  constructor(private tokens: SafeToken[], private context: Record<string, any>) {}

  private peek(): SafeToken | undefined { return this.tokens[this.pos]; }
  private next(): SafeToken | undefined { return this.tokens[this.pos++]; }

  parse(): any {
    const v = this.parseOr();
    if (this.pos < this.tokens.length) throw new Error('unexpected trailing tokens');
    return v;
  }

  private parseOr(): any {
    let left = this.parseAnd();
    while (this.peek()?.kind === 'op' && (this.peek() as any).value === '||') {
      this.next();
      const right = this.parseAnd();
      left = left || right;
    }
    return left;
  }

  private parseAnd(): any {
    let left = this.parseEquality();
    while (this.peek()?.kind === 'op' && (this.peek() as any).value === '&&') {
      this.next();
      const right = this.parseEquality();
      left = left && right;
    }
    return left;
  }

  private parseEquality(): any {
    let left = this.parseComparison();
    while (this.peek()?.kind === 'op' && ['==', '!=', '===', '!=='].includes((this.peek() as any).value)) {
      const op = (this.next() as any).value;
      const right = this.parseComparison();
      switch (op) {
        case '==': left = left == right; break;          // eslint-disable-line eqeqeq
        case '!=': left = left != right; break;          // eslint-disable-line eqeqeq
        case '===': left = left === right; break;
        case '!==': left = left !== right; break;
      }
    }
    return left;
  }

  private parseComparison(): any {
    let left = this.parseAdditive();
    while (this.peek()?.kind === 'op' && ['>', '<', '>=', '<='].includes((this.peek() as any).value)) {
      const op = (this.next() as any).value;
      const right = this.parseAdditive();
      const ln = typeof left === 'number' ? left : Number(left);
      const rn = typeof right === 'number' ? right : Number(right);
      switch (op) {
        case '>': left = ln > rn; break;
        case '<': left = ln < rn; break;
        case '>=': left = ln >= rn; break;
        case '<=': left = ln <= rn; break;
      }
    }
    return left;
  }

  private parseAdditive(): any {
    let left = this.parseMultiplicative();
    while (this.peek()?.kind === 'op' && ['+', '-'].includes((this.peek() as any).value)) {
      const op = (this.next() as any).value;
      const right = this.parseMultiplicative();
      if (op === '+') {
        left = (typeof left === 'number' && typeof right === 'number')
          ? left + right
          : String(left ?? '') + String(right ?? '');
      } else {
        left = Number(left) - Number(right);
      }
    }
    return left;
  }

  private parseMultiplicative(): any {
    let left = this.parseUnary();
    while (this.peek()?.kind === 'op' && ['*', '/', '%'].includes((this.peek() as any).value)) {
      const op = (this.next() as any).value;
      const right = this.parseUnary();
      const ln = Number(left);
      const rn = Number(right);
      if (op === '*') left = ln * rn;
      else if (op === '/') left = rn === 0 ? 0 : ln / rn;
      else left = rn === 0 ? 0 : ln % rn;
    }
    return left;
  }

  private parseUnary(): any {
    const t = this.peek();
    if (t?.kind === 'op' && t.value === '!') { this.next(); return !this.parseUnary(); }
    if (t?.kind === 'op' && t.value === '-') { this.next(); return -Number(this.parseUnary()); }
    if (t?.kind === 'op' && t.value === '+') { this.next(); return +Number(this.parseUnary()); }
    return this.parsePrimary();
  }

  private parsePrimary(): any {
    const t = this.next();
    if (!t) throw new Error('unexpected end of expression');
    if (t.kind === 'num') return t.value;
    if (t.kind === 'str') return t.value;
    if (t.kind === 'bool') return t.value;
    if (t.kind === 'null') return null;
    if (t.kind === 'ident') {
      return getValue(this.context, t.value) ?? this.context[t.value] ?? null;
    }
    if (t.kind === 'lparen') {
      const v = this.parseOr();
      const close = this.next();
      if (!close || close.kind !== 'rparen') throw new Error('missing closing parenthesis');
      return v;
    }
    throw new Error('unexpected token');
  }
}

function safeEvalExpression(expr: string, context: Record<string, any>): any {
  const tokens = tokenizeSafeExpression(expr);
  return new SafeExprParser(tokens, context).parse();
}

export const evaluateTemplateExpression = (expression: string, context: Record<string, any>) => {
  const expr = String(expression || '').trim();
  if (!expr) return null;
  const fnMatch = expr.match(/^([A-Za-z_][A-Za-z0-9_]*)\((.*)\)$/);
  if (fnMatch) {
    const fnName = fnMatch[1];
    const args = splitFunctionArgs(fnMatch[2]).map(token => parseExpressionToken(token, context));
    const result = resolveFunction(fnName, args);
    if (result !== null) return result;
  }
  try {
    return safeEvalExpression(expr, context);
  } catch {
    return null;
  }
};

/* =====================================================================
 * لایهٔ ذخیره‌سازی: دیتابیس منبع حقیقت است؛ localStorage فقط آینه/کش آفلاین.
 * API همگام حفظ شده تا نقاط فراخوانی فعلی نشکنند؛ نوشتن‌ها write-through به DB.
 * ===================================================================== */
let templateCache: ReportTemplate[] | null = null;

const readStore = (): ReportTemplate[] => {
  if (templateCache) return templateCache;
  const ls = typeof window === 'undefined' ? [] : safeParse<ReportTemplate[]>(localStorage.getItem(STORAGE_KEY), []);
  templateCache = Array.isArray(ls) ? ls.map(ensureTemplateShape) : [];
  return templateCache;
};

const writeStore = (list: ReportTemplate[]) => {
  templateCache = list.map(ensureTemplateShape);
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(templateCache)); } catch { /* quota */ }
  }
};

const rowToTemplate = (row: any): ReportTemplate => {
  const body = row && typeof row.body === 'object' && row.body ? row.body : {};
  return ensureTemplateShape({
    ...body,
    id: body.id || row.template_key || row.id,
    title: body.title ?? row.title ?? '',
    targetModule: row.target_module ?? body.targetModule,
    version: row.version ?? body.version ?? 1,
    isActive: !!row.is_active,
    createdAt: row.created_at || body.createdAt,
    updatedAt: row.updated_at || body.updatedAt,
    createdBy: row.created_by || body.createdBy,
    createdByUsername: row.created_by_username || body.createdByUsername,
    elements: body.elements || row.elements || [],
  } as ReportTemplate);
};

const templateToRow = (t: ReportTemplate) => ({
  template_key: t.id,
  title: t.title,
  target_module: t.targetModule,
  is_active: t.isActive,
  version: t.version,
  elements: t.elements,
  body: t,
  created_by: t.createdBy ?? null,
  created_by_username: t.createdByUsername ?? null,
  updated_at: new Date().toISOString(),
});

/** بارگذاری همهٔ قالب‌ها از دیتابیس به کش (برای اشتراک بین کاربران). */
export const hydrateReportTemplatesFromDb = async (): Promise<ReportTemplate[]> => {
  try {
    const { data, error } = await api.from('report_templates').select('*');
    if (error) throw error;
    writeStore((data || []).map(rowToTemplate));
    return templateCache!;
  } catch (e) {
    console.warn('hydrateReportTemplatesFromDb failed; using local cache', e);
    return readStore();
  }
};

const upsertTemplateRow = async (t: ReportTemplate) => {
  validateReportTemplateBody(t, 'template body');
  const { error } = await api
    .from('report_templates')
    .upsert(templateToRow(t), { onConflict: 'template_key' });
  if (error) throw error;
};

const deactivateOtherTemplatesInDb = async (targetModule: string, keepKey: string) => {
  const { error } = await api
    .from('report_templates')
    .update({ is_active: false })
    .eq('target_module', targetModule)
    .neq('template_key', keepKey);
  if (error) throw error;
};

/** نوشتن یک قالب در دیتابیس (و در صورت فعال‌بودن، غیرفعال‌کردن سایر نسخه‌های همان ماژول). */
export const persistReportTemplate = async (t: ReportTemplate) => {
  await upsertTemplateRow(t);
  if (t.isActive) await deactivateOtherTemplatesInDb(t.targetModule, t.id);
};

export const getAllReportTemplates = (): ReportTemplate[] => readStore();

export const getTemplatesByModule = (moduleId: string): ReportTemplate[] => {
  const normalized = normalizeModuleId(moduleId);
  const templates = getAllReportTemplates().filter(
    t => t.targetModule === moduleId || normalizeModuleId(t.targetModule) === normalized
  );
  return templates.sort((a, b) => (b.version || 0) - (a.version || 0));
};

export const getReportTemplateByModule = (moduleId: string): ReportTemplate | null => getTemplatesByModule(moduleId)[0] || null;
export const getActiveReportTemplateByModule = (moduleId: string): ReportTemplate | null => getTemplatesByModule(moduleId).find(t => t.isActive) || getTemplatesByModule(moduleId)[0] || null;
export const getLatestReportTemplateByModule = (moduleId: string): ReportTemplate | null => getTemplatesByModule(moduleId)[0] || null;

export const saveReportTemplate = (
  template: Omit<ReportTemplate, 'version' | 'isActive' | 'createdAt' | 'updatedAt'>,
  options?: { activate?: boolean; createdBy?: string; createdByUsername?: string }
) => {
  const targetModule = template.targetModule;
  const templates = getAllReportTemplates();
  const moduleTemplates = getTemplatesByModule(targetModule);
  const maxVersion = moduleTemplates.reduce((max, t) => Math.max(max, t.version || 0), 0);
  const activate = options?.activate ?? true;
  const now = new Date().toISOString();
  const next: ReportTemplate = ensureTemplateShape({
    ...template,
    id: template.id || `${targetModule}-${Date.now()}`,
    version: maxVersion + 1,
    isActive: activate,
    createdAt: now,
    updatedAt: now,
    createdBy: options?.createdBy || 'سیستم',
    createdByUsername: options?.createdByUsername || undefined,
  } as ReportTemplate);
  let all = [...templates, next];
  if (activate) {
    all = all.map(t =>
      normalizeModuleId(t.targetModule) === normalizeModuleId(targetModule) ? { ...t, isActive: t.id === next.id } : t
    );
  }
  writeStore(all);
  appendAuditLog('save', next);
  void persistReportTemplate(next).catch(e => console.error('persistReportTemplate failed', e));
  return next;
};

/** نسخهٔ async: مثل saveReportTemplate ولی نوشتن در DB را await می‌کند (برای طراح که باید موفقیت را تایید کند). */
export const saveReportTemplateAsync = async (
  template: Omit<ReportTemplate, 'version' | 'isActive' | 'createdAt' | 'updatedAt'>,
  options?: { activate?: boolean; createdBy?: string; createdByUsername?: string }
): Promise<ReportTemplate> => {
  const next = saveReportTemplate(template, options);
  await persistReportTemplate(next);
  return next;
};

export const setActiveTemplate = (templateId: string) => {
  const templates = getAllReportTemplates();
  const target = templates.find(t => t.id === templateId);
  if (!target) return;
  const now = new Date().toISOString();
  const next = templates.map(t => {
    if (normalizeModuleId(t.targetModule) !== normalizeModuleId(target.targetModule)) return t;
    return { ...t, isActive: t.id === templateId, updatedAt: t.id === templateId ? now : (t.updatedAt ?? t.createdAt ?? now) };
  });
  writeStore(next);
  appendAuditLog('set_active', target);
  void persistReportTemplate({ ...target, isActive: true, updatedAt: now }).catch(e => console.error('setActiveTemplate persist failed', e));
};

export const setActiveTemplateAsync = async (templateId: string) => {
  const before = getAllReportTemplates().find(t => t.id === templateId);
  setActiveTemplate(templateId);
  if (before) await persistReportTemplate({ ...before, isActive: true });
};

export const deleteTemplateVersion = (templateId: string) => {
  const templates = getAllReportTemplates();
  const target = templates.find(t => t.id === templateId);
  if (!target) return;
  let filtered = templates.filter(t => t.id !== templateId);
  const moduleTemplates = filtered.filter(t => normalizeModuleId(t.targetModule) === normalizeModuleId(target.targetModule));
  let promoted: ReportTemplate | null = null;
  if (!moduleTemplates.some(t => t.isActive) && moduleTemplates.length > 0) {
    const latest = moduleTemplates.sort((a, b) => (b.version || 0) - (a.version || 0))[0];
    filtered = filtered.map(t => (t.id === latest.id ? { ...t, isActive: true } : t));
    promoted = { ...latest, isActive: true };
  }
  writeStore(filtered);
  appendAuditLog('delete', target);
  void (async () => {
    try {
      await api.from('report_templates').delete().eq('template_key', templateId);
      if (promoted) await persistReportTemplate(promoted);
    } catch (e) {
      console.error('deleteTemplateVersion persist failed', e);
    }
  })();
};

export const getTemplateAuditLog = () => (typeof window === 'undefined' ? [] : safeParse<any[]>(localStorage.getItem(AUDIT_KEY), []));
export const getTemplateById = (templateId: string) => getAllReportTemplates().find(t => t.id === templateId) || null;

export const approveTemplate = (templateId: string, approvedBy: string) => {
  const templates = getAllReportTemplates();
  const next = templates.map(t =>
    t.id === templateId ? { ...t, governance: { ...(t.governance || {}), approvedBy, approvedAt: new Date().toISOString() } } : t
  );
  writeStore(next);
  appendAuditLog('approve', { id: templateId });
  const updated = next.find(t => t.id === templateId);
  if (updated) void persistReportTemplate(updated).catch(e => console.error('approveTemplate persist failed', e));
};

export const userCanAccessTemplate = (template: ReportTemplate | null, userRoles: string[] = []) => {
  if (!template) return false;
  const required = template.governance?.requiredRoles || [];
  if (!required.length) return true;
  return required.some(r => userRoles.includes(r));
};

export interface ExecuteDatasetOptions {
  runtimeParameters?: Record<string, any>;
  record?: any;
  sourceData?: Record<string, any[]>;
}

export interface ExecutedDatasets {
  [datasetId: string]: any[];
}

const resolveFilterValue = (filter: ReportTemplateFilter, runtimeParameters: Record<string, any>, record: any) => {
  if (filter.source === 'parameter') return runtimeParameters?.[String(filter.value)];
  if (filter.source === 'record') return getValue(record, String(filter.value));
  return filter.value;
};

export const executeTemplateDatasets = (template: ReportTemplate, options: ExecuteDatasetOptions = {}): ExecutedDatasets => {
  const runtimeParameters = options.runtimeParameters || {};
  const record = options.record || {};
  const sourceData = options.sourceData || {};
  const executed: ExecutedDatasets = {};
  for (const ds of template.datasets || []) {
    let rows = [...(sourceData[ds.source] || [])].map(r => ({ ...r }));
    for (const join of ds.joins || []) {
      const foreign = sourceData[join.source] || [];
      rows = rows.map(row => {
        const local = getValue(row, join.localField);
        const match = foreign.find(f => String(getValue(f, join.foreignField) ?? '') === String(local ?? ''));
        return { ...row, [join.alias || join.source]: match || null };
      });
    }
    if (ds.filters?.length) {
      rows = rows.filter(row => ds.filters!.every(filter => evaluateFilter(getValue(row, filter.field), filter.operator, resolveFilterValue(filter, runtimeParameters, record))));
    }
    if (ds.masterDatasetId && ds.relationField) {
      const masterRows = executed[ds.masterDatasetId] || [];
      const allowed = new Set(masterRows.map(r => String(getValue(r, ds.relationField!) ?? '')));
      rows = rows.filter(r => allowed.has(String(getValue(r, ds.relationField!) ?? '')));
    }
    if (ds.calculatedFields?.length) {
      rows = rows.map(row => {
        const out = { ...row };
        ds.calculatedFields!.forEach(calc => {
          out[calc.key] = evaluateTemplateExpression(calc.expression, { ...row, params: runtimeParameters, record });
        });
        return out;
      });
    }
    if (ds.sort?.length) {
      rows.sort((a, b) => {
        for (const s of ds.sort || []) {
          const av = getValue(a, s.field);
          const bv = getValue(b, s.field);
          const compare = isNumeric(av) || isNumeric(bv) ? toNumber(av) - toNumber(bv) : String(av ?? '').localeCompare(String(bv ?? ''), 'fa');
          if (compare !== 0) return s.direction === 'asc' ? compare : -compare;
        }
        return 0;
      });
    }
    if (ds.groupBy?.length && ds.aggregates?.length) {
      const grouped: Record<string, any[]> = {};
      rows.forEach(row => {
        const key = ds.groupBy!.map(g => String(getValue(row, g.field) ?? '')).join('|');
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(row);
      });
      rows = Object.keys(grouped).map(key => {
        const items = grouped[key];
        const first = items[0] || {};
        const groupedFields: Record<string, any> = {};
        ds.groupBy!.forEach(g => {
          groupedFields[g.field] = getValue(first, g.field);
        });
        return { ...groupedFields, ...aggregateRows(items, ds.aggregates), __groupCount: items.length };
      });
    }
    executed[ds.id] = rows;
  }
  return executed;
};

export const compareTemplateVersions = (moduleId: string, leftVersion: number, rightVersion: number) => {
  const templates = getTemplatesByModule(moduleId);
  const left = templates.find(t => t.version === leftVersion) || null;
  const right = templates.find(t => t.version === rightVersion) || null;
  if (!left || !right) return null;
  return {
    left,
    right,
    diff: {
      titleChanged: left.title !== right.title,
      elementCountDelta: (right.elements?.length || 0) - (left.elements?.length || 0),
      datasetCountDelta: (right.datasets?.length || 0) - (left.datasets?.length || 0),
      parameterCountDelta: (right.parameters?.length || 0) - (left.parameters?.length || 0),
      pageSettingsChanged: JSON.stringify(left.pageSettings || {}) !== JSON.stringify(right.pageSettings || {}),
      governanceChanged: JSON.stringify(left.governance || {}) !== JSON.stringify(right.governance || {}),
    },
  };
};

interface RuntimeCacheValue {
  key: string;
  expiresAt: number;
  data: any;
}

export const getRuntimeCache = (key: string) => {
  if (typeof window === 'undefined') return null;
  const entries = safeParse<RuntimeCacheValue[]>(localStorage.getItem(RUNTIME_CACHE_KEY), []);
  const now = Date.now();
  const valid = entries.filter(e => e.expiresAt > now);
  if (valid.length !== entries.length) localStorage.setItem(RUNTIME_CACHE_KEY, JSON.stringify(valid));
  return valid.find(e => e.key === key)?.data ?? null;
};

export const setRuntimeCache = (key: string, data: any, ttlSeconds = 120) => {
  if (typeof window === 'undefined') return;
  const entries = safeParse<RuntimeCacheValue[]>(localStorage.getItem(RUNTIME_CACHE_KEY), []);
  const next: RuntimeCacheValue[] = [
    ...entries.filter(e => e.key !== key),
    { key, data, expiresAt: Date.now() + Math.max(5, ttlSeconds) * 1000 },
  ].slice(-100);
  localStorage.setItem(RUNTIME_CACHE_KEY, JSON.stringify(next));
};

export const clearRuntimeCache = () => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(RUNTIME_CACHE_KEY);
};

const buildDefaultShiftReportTemplate = () => ({
  id: '',
  title: 'قالب گزارش شیفت',
  targetModule: 'shiftreport',
  elements: [
    {
      id: 'shift-header',
      type: 'HEADER' as const,
      layout: { x: 20, y: 20, width: 754, height: 120 },
      band: 'reportHeader' as const,
      props: {
        titleProps: { text: 'شرکت توسعه معدنی و صنعتی صبانور', fontSize: 20, bold: true, color: '#800020', align: 'center' },
        subtitleProps: { text: 'گزارش شیفت تولید کارخانه کنسانتره همدان', fontSize: 14, color: '#333333', align: 'center' },
        detailsProps: {
          items: [
            { id: 'd1', label: 'کد رهگیری', value: 'tracking_code' },
            { id: 'd2', label: 'تاریخ', value: 'shift_date' },
            { id: 'd3', label: 'شیفت', value: 'shift_name' },
            { id: 'd4', label: 'سرپرست', value: 'supervisor_name' },
          ],
          labelStyle: { fontSize: 10, color: '#4b5563' },
          valueStyle: { fontSize: 10, color: '#111827', bold: true },
          dividerStyle: 'dashed',
        },
        borderStyle: 'BOTTOM',
        borderColor: '#800020',
        borderWidth: 3,
      },
    },
    {
      id: 'shift-card-a',
      type: 'STAT_CARD' as const,
      layout: { x: 20, y: 160, width: 240, height: 100 },
      band: 'detail' as const,
      props: {
        labelProps: { text: 'خوراک مصرفی خط A', fontSize: 12, bold: true, color: '#1d4ed8', align: 'center' },
        valueProps: { fontSize: 24, bold: true, color: '#1e40af', align: 'center' },
        unitProps: { text: 'تن', fontSize: 11, color: '#6b7280', align: 'center' },
        valueField: 'total_production_a',
        backgroundColor: '#eff6ff',
        borderColor: '#bfdbfe',
        borderWidth: 1,
      },
    },
    {
      id: 'shift-card-b',
      type: 'STAT_CARD' as const,
      layout: { x: 280, y: 160, width: 240, height: 100 },
      band: 'detail' as const,
      props: {
        labelProps: { text: 'خوراک مصرفی خط B', fontSize: 12, bold: true, color: '#b91c1c', align: 'center' },
        valueProps: { fontSize: 24, bold: true, color: '#991b1b', align: 'center' },
        unitProps: { text: 'تن', fontSize: 11, color: '#6b7280', align: 'center' },
        valueField: 'total_production_b',
        backgroundColor: '#fef2f2',
        borderColor: '#fecaca',
        borderWidth: 1,
      },
    },
    {
      id: 'shift-meta',
      type: 'TEXT' as const,
      layout: { x: 540, y: 160, width: 234, height: 100 },
      band: 'detail' as const,
      props: {
        textProps: {
          text: 'نوبت کاری: {{shift_type}}\nسرپرست: {{supervisor_name}}',
          fontSize: 12,
          color: '#374151',
          align: 'right',
        },
        backgroundColor: '#f9fafb',
        borderColor: '#e5e7eb',
        borderWidth: 1,
      },
    },
    {
      id: 'shift-main-table',
      type: 'TABLE' as const,
      layout: { x: 20, y: 280, width: 754, height: 150 },
      band: 'detail' as const,
      props: {
        columns: [
          { id: 'c1', key: 'tracking_code', header: 'کد گزارش', align: 'right' as const },
          { id: 'c2', key: 'shift_date', header: 'تاریخ', align: 'center' as const },
          { id: 'c3', key: 'shift_name', header: 'شیفت', align: 'center' as const },
          { id: 'c4', key: 'shift_type', header: 'نوبت کاری', align: 'center' as const },
          { id: 'c5', key: 'supervisor_name', header: 'سرپرست شیفت', align: 'right' as const },
          { id: 'c6', key: 'total_production_a', header: 'خوراک خط A', align: 'center' as const },
          { id: 'c7', key: 'total_production_b', header: 'خوراک خط B', align: 'center' as const },
        ],
        headerStyle: { bold: true, color: '#111827', backgroundColor: '#f3f4f6' },
        rowStyle: { color: '#374151' },
        showRowNumber: false,
      },
    },
    {
      id: 'shift-stop-reasons',
      type: 'TEXT' as const,
      layout: { x: 20, y: 450, width: 754, height: 96 },
      band: 'detail' as const,
      props: {
        textProps: {
          text: 'علت توقف خط A: {{downtime.lineA.reason}}\nعلت توقف خط B: {{downtime.lineB.reason}}',
          fontSize: 12,
          color: '#1f2937',
          align: 'right',
        },
        backgroundColor: '#fffbeb',
        borderColor: '#fde68a',
        borderWidth: 1,
      },
    },
    {
      id: 'shift-next-actions',
      type: 'TEXT' as const,
      layout: { x: 20, y: 560, width: 754, height: 90 },
      band: 'detail' as const,
      props: {
        textProps: {
          text: 'اقدامات شیفت بعد: {{footer.nextShiftActions}}',
          fontSize: 12,
          color: '#14532d',
          align: 'right',
        },
        backgroundColor: '#ecfdf5',
        borderColor: '#86efac',
        borderWidth: 1,
      },
    },
  ],
  pageSettings: {
    size: 'A4' as const,
    orientation: 'portrait' as const,
    marginTop: 12,
    marginRight: 12,
    marginBottom: 12,
    marginLeft: 12,
    keepTogether: true,
  },
  governance: {
    requiredRoles: [],
    requiresApproval: false,
    approvedBy: null,
    approvedAt: null,
  },
});

const buildGenericListTemplate = (moduleId: string, title: string) => ({
  id: '',
  title,
  targetModule: moduleId,
  elements: [
    {
      id: `${moduleId}-header`,
      type: 'HEADER' as const,
      layout: { x: 20, y: 20, width: 754, height: 110 },
      band: 'reportHeader' as const,
      props: {
        titleProps: { text: 'سامانه یکپارچه گزارشات', fontSize: 18, bold: true, color: '#111827', align: 'center' },
        subtitleProps: { text: title, fontSize: 13, color: '#374151', align: 'center' },
        detailsProps: {
          items: [
            { id: 'g1', label: 'کد رهگیری', value: 'tracking_code' },
            { id: 'g2', label: 'تاریخ', value: 'report_date' },
          ],
          labelStyle: { fontSize: 10, color: '#4b5563' },
          valueStyle: { fontSize: 10, color: '#111827', bold: true },
          dividerStyle: 'dashed',
        },
        borderStyle: 'BOTTOM',
        borderColor: '#d1d5db',
        borderWidth: 2,
      },
    },
    {
      id: `${moduleId}-table`,
      type: 'TABLE' as const,
      layout: { x: 20, y: 150, width: 754, height: 460 },
      band: 'detail' as const,
      props: {
        columns: [],
        headerStyle: { bold: true, color: '#111827', backgroundColor: '#f3f4f6' },
        rowStyle: { color: '#374151' },
        showRowNumber: false,
      },
    },
  ],
  pageSettings: {
    size: 'A4' as const,
    orientation: 'portrait' as const,
    marginTop: 12,
    marginRight: 12,
    marginBottom: 12,
    marginLeft: 12,
    keepTogether: true,
  },
  governance: {
    requiredRoles: [],
    requiresApproval: false,
    approvedBy: null,
    approvedAt: null,
  },
});

export const ensureDefaultShiftReportTemplate = async () => {
  await hydrateReportTemplatesFromDb();
  const existing = getTemplatesByModule('shiftreport');
  if (existing.length > 0) return existing.find(t => t.isActive) || existing[0];
  return saveReportTemplateAsync(buildDefaultShiftReportTemplate() as any, { activate: true });
};

const DEFAULT_MODULE_TITLES: Record<string, string> = {
  shiftreport: 'قالب گزارش شیفت',
  productionreport: 'قالب پیش فرض گزارش تولید',
  'control-room': 'قالب پیش فرض گزارش اتاق کنترل',
  'lab-report': 'قالب پیش فرض گزارش آزمایشگاه',
  'warehouse-report': 'قالب پیش فرض گزارش انبار',
  'scale-report': 'قالب پیش فرض گزارش باسکول',
  'hse-report': 'قالب پیش فرض گزارش HSE',
};

export const ensureDefaultReportTemplate = async (moduleId: string, title?: string) => {
  await hydrateReportTemplatesFromDb();
  const existing = getTemplatesByModule(moduleId);
  if (existing.length > 0) return existing.find(t => t.isActive) || existing[0];
  if (normalizeModuleId(moduleId) === normalizeModuleId('shiftreport')) {
    return saveReportTemplateAsync(buildDefaultShiftReportTemplate() as any, { activate: true });
  }
  const effectiveTitle = title || DEFAULT_MODULE_TITLES[moduleId] || `قالب پیش فرض ${moduleId}`;
  return saveReportTemplateAsync(buildGenericListTemplate(moduleId, effectiveTitle) as any, { activate: true });
};

export const ensureAllDefaultReportTemplates = async () => {
  await hydrateReportTemplatesFromDb();
  for (const moduleId of Object.keys(DEFAULT_MODULE_TITLES)) {
    await ensureDefaultReportTemplate(moduleId, DEFAULT_MODULE_TITLES[moduleId]);
  }
};
