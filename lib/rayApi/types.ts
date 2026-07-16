/** خطای API — سازگار با الگوی { data, error } قبلی */
export class ApiError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(message: string, extra?: Partial<ApiError>) {
    super(message);
    this.name = 'ApiError';
    Object.assign(this, extra);
  }
}

export interface ApiResult<T> {
  data: T | null;
  error: ApiError | null;
  count?: number | null;
}

export type FilterOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'is' | 'in' | 'cs' | 'not';

export interface Filter {
  col: string;
  op: FilterOp;
  val: unknown;
  negate?: boolean;
}
