import { ApiError, type ApiResult, type Filter } from './types';

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'HEAD';

interface SelectOpts {
  count?: 'exact' | 'planned' | 'estimated';
  head?: boolean;
}

function encodeFilterVal(v: unknown): string {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return encodeURIComponent(String(v));
}

function formatIn(val: unknown): string {
  const arr = Array.isArray(val) ? val : [val];
  return `(${arr.map(encodeFilterVal).join(',')})`;
}

function filterValue(f: Filter): string {
  const prefix = f.negate ? 'not.' : '';
  if (f.op === 'in') return `${prefix}in.${formatIn(f.val)}`;
  if (f.op === 'is') return `${prefix}is.${f.val === null ? 'null' : encodeFilterVal(f.val)}`;
  if (f.op === 'cs') return `${prefix}cs.${encodeFilterVal(f.val)}`;
  if (f.op === 'not' && f.val === null) return 'not.is.null';
  return `${prefix}${f.op}.${encodeFilterVal(f.val)}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class QueryBuilder<T = any> implements PromiseLike<ApiResult<T>> {
  private method: HttpMethod = 'GET';
  private body: unknown;
  private selectCols = '*';
  private countMode: SelectOpts['count'];
  private headOnly = false;
  private singleObject = false;
  private wantMaybeSingle = false;
  private filters: Filter[] = [];
  private orExpr?: string;
  private orders: string[] = [];
  private limitVal?: number;
  private offsetVal?: number;
  private prefer: string[] = [];
  private onConflict?: string;
  private isUpsert = false;

  constructor(
    private readonly client: RayApiClient,
    private readonly table: string,
  ) {}

  select(columns = '*', opts?: SelectOpts): this {
    this.selectCols = columns;
    if (opts?.count) this.countMode = opts.count;
    if (opts?.head) this.headOnly = true;
    return this;
  }

  insert(payload: unknown | unknown[]): this {
    this.method = 'POST';
    this.body = payload;
    return this;
  }

  update(payload: Record<string, unknown>): this {
    this.method = 'PATCH';
    this.body = payload;
    return this;
  }

  delete(): this {
    this.method = 'DELETE';
    return this;
  }

  upsert(payload: unknown | unknown[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    this.method = 'POST';
    this.body = payload;
    this.isUpsert = true;
    this.onConflict = opts?.onConflict;
    this.prefer.push(opts?.ignoreDuplicates ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates');
    return this;
  }

  eq(col: string, val: unknown): this { this.filters.push({ col, op: 'eq', val }); return this; }
  neq(col: string, val: unknown): this { this.filters.push({ col, op: 'neq', val }); return this; }
  gt(col: string, val: unknown): this { this.filters.push({ col, op: 'gt', val }); return this; }
  gte(col: string, val: unknown): this { this.filters.push({ col, op: 'gte', val }); return this; }
  lt(col: string, val: unknown): this { this.filters.push({ col, op: 'lt', val }); return this; }
  lte(col: string, val: unknown): this { this.filters.push({ col, op: 'lte', val }); return this; }
  like(col: string, val: string): this { this.filters.push({ col, op: 'like', val }); return this; }
  ilike(col: string, val: string): this { this.filters.push({ col, op: 'ilike', val }); return this; }
  is(col: string, val: unknown): this { this.filters.push({ col, op: 'is', val }); return this; }
  in(col: string, val: unknown[]): this { this.filters.push({ col, op: 'in', val }); return this; }
  cs(col: string, val: unknown): this { this.filters.push({ col, op: 'cs', val }); return this; }
  not(col: string, op: string, val: unknown): this {
    if (op === 'is' && val === null) this.filters.push({ col, op: 'not', val: null });
    else if (op === 'cs') this.filters.push({ col, op: 'cs', val, negate: true });
    return this;
  }
  or(expr: string): this { this.orExpr = expr; return this; }
  filter(col: string, op: string, val: unknown): this {
    return (this as any)[op]?.(col, val) ?? this.eq(col, val);
  }

  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }): this {
    const dir = opts?.ascending === false ? 'desc' : 'asc';
    this.orders.push(`${col}.${dir}`);
    return this;
  }

  limit(n: number): this { this.limitVal = n; return this; }
  range(from: number, to: number): this {
    this.offsetVal = from;
    this.limitVal = to - from + 1;
    return this;
  }

  single(): this { this.singleObject = true; return this; }
  maybeSingle(): this { this.wantMaybeSingle = true; return this; }

  then<TResult1 = ApiResult<T>, TResult2 = never>(
    onfulfilled?: ((value: ApiResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private buildUrl(): string {
    const params = new URLSearchParams();
    if (this.method === 'GET' || this.method === 'HEAD') {
      if (this.headOnly && this.countMode) {
        params.set('select', 'count');
      } else {
        params.set('select', this.selectCols);
      }
    }
    for (const f of this.filters) params.set(f.col, filterValue(f));
    if (this.orExpr) params.set('or', this.orExpr);
    if (this.orders.length) params.set('order', this.orders.join(','));
    if (this.limitVal != null) params.set('limit', String(this.limitVal));
    if (this.offsetVal != null) params.set('offset', String(this.offsetVal));
    if (this.onConflict) params.set('on_conflict', this.onConflict);
    const qs = params.toString();
    return `${this.client.restBase}/rest/v1/${this.table}${qs ? `?${qs}` : ''}`;
  }

  private buildHeaders(): Headers {
    const h = this.client.baseHeaders();
    if (this.countMode) h.set('Prefer', `count=${this.countMode}`);
    for (const p of this.prefer) {
      const cur = h.get('Prefer');
      h.set('Prefer', cur ? `${cur},${p}` : p);
    }
    if (this.singleObject || this.wantMaybeSingle) {
      h.set('Accept', 'application/vnd.pgrst.object+json');
    }
    if (this.method === 'POST' || this.method === 'PATCH') {
      h.set('Content-Type', 'application/json');
    }
    return h;
  }

  async execute(): Promise<ApiResult<T>> {
    try {
      const url = this.buildUrl();
      const headers = this.buildHeaders();
      const res = await this.client.fetch(url, {
        method: this.headOnly ? 'HEAD' : this.method,
        headers,
        body: this.body != null && this.method !== 'GET' && this.method !== 'HEAD'
          ? JSON.stringify(this.body)
          : undefined,
      });

      if (this.headOnly || (this.method === 'GET' && this.selectCols === 'count')) {
        const cr = res.headers.get('Content-Range') || '';
        const m = /\/(\d+)$/.exec(cr);
        const count = m ? Number(m[1]) : 0;
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          return { data: null, error: new ApiError(errBody.message || res.statusText), count: null };
        }
        return { data: null, error: null, count };
      }

      if (res.status === 204) return { data: null, error: null };

      let payload: unknown;
      const text = await res.text();
      payload = text ? JSON.parse(text) : null;

      if (!res.ok) {
        const msg = (payload as { message?: string })?.message || res.statusText;
        if (res.status === 401 && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('api-unauthorized', { detail: msg }));
        }
        return { data: null, error: new ApiError(msg, payload as ApiError) };
      }

      if (this.singleObject && payload == null) {
        return { data: null, error: new ApiError('Row not found') };
      }

      const countHeader = res.headers.get('Content-Range');
      let count: number | null = null;
      if (countHeader) {
        const m = /\/(\d+)$/.exec(countHeader);
        if (m) count = Number(m[1]);
      }

      return { data: payload as T, error: null, count };
    } catch (e) {
      return { data: null, error: new ApiError(e instanceof Error ? e.message : String(e)) };
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class RpcBuilder<T = any> implements PromiseLike<ApiResult<T>> {
  constructor(
    private readonly client: RayApiClient,
    private readonly fn: string,
    private readonly args: Record<string, unknown>,
  ) {}

  then<TResult1 = ApiResult<T>, TResult2 = never>(
    onfulfilled?: ((value: ApiResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  async execute(): Promise<ApiResult<T>> {
    try {
      const res = await this.client.fetch(`${this.client.restBase}/rest/v1/rpc/${this.fn}`, {
        method: 'POST',
        headers: this.client.baseHeaders({ json: true }),
        body: JSON.stringify(this.args),
      });
      const text = await res.text();
      const payload = text ? JSON.parse(text) : null;
      if (!res.ok) {
        if (res.status === 401 && typeof window !== 'undefined') {
          const msg = (payload as { message?: string })?.message || res.statusText;
          window.dispatchEvent(new CustomEvent('api-unauthorized', { detail: msg }));
        }
        return { data: null, error: new ApiError((payload as { message?: string })?.message || res.statusText) };
      }
      return { data: payload as T, error: null };
    } catch (e) {
      return { data: null, error: new ApiError(e instanceof Error ? e.message : String(e)) };
    }
  }
}

class StorageBucket {
  constructor(
    private readonly client: RayApiClient,
    private readonly bucket: string,
  ) {}

  async upload(
    path: string,
    file: File | Blob,
    opts?: { upsert?: boolean },
  ): Promise<{ data: { path: string; Key?: string } | null; error: ApiError | null }> {
    try {
      const res = await this.client.fetch(
        `${this.client.restBase}/storage/v1/object/${this.bucket}/${path}`,
        {
          method: 'POST',
          headers: this.client.baseHeaders(),
          body: file,
        },
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { data: null, error: new ApiError(payload.message || 'upload failed') };
      }
      return { data: { path: payload.path || path, Key: payload.Key }, error: null };
    } catch (e) {
      return { data: null, error: new ApiError(e instanceof Error ? e.message : String(e)) };
    }
  }

  getPublicUrl(path: string): { data: { publicUrl: string } } {
    const publicUrl = `${this.client.restBase}/storage/v1/object/public/${this.bucket}/${path}`;
    return { data: { publicUrl } };
  }
}

class StorageClient {
  constructor(private readonly client: RayApiClient) {}
  from(bucket: string) { return new StorageBucket(this.client, bucket); }
}

export class RayApiClient {
  readonly storage: StorageClient;
  readonly restBase: string;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch,
    private readonly sessionHeader?: () => string | null,
  ) {
    this.restBase = baseUrl.replace(/\/$/, '');
    this.storage = new StorageClient(this);
  }

  baseHeaders(opts?: { json?: boolean }): Headers {
    const h = new Headers();
    if (this.apiKey) {
      h.set('apikey', this.apiKey);
      h.set('Authorization', `Bearer ${this.apiKey}`);
    }
    if (opts?.json) h.set('Content-Type', 'application/json');
    const token = this.sessionHeader?.();
    if (token) h.set('x-session-token', token);
    return h;
  }

  fetch(input: string, init?: RequestInit): Promise<Response> {
    return this.fetchFn(input, init);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from<T = any>(table: string): QueryBuilder<T> {
    return new QueryBuilder<T>(this, table);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpc<T = any>(fn: string, args: Record<string, unknown> = {}): RpcBuilder<T> {
    return new RpcBuilder<T>(this, fn, args);
  }
}
