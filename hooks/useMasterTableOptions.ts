import { useCallback, useEffect, useState } from 'react';
import { fetchSelectOptionsFromTable, type SelectOption } from '../utils/selectOptionsFromTable';

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { at: number; options: SelectOption[] }>();
const inflight = new Map<string, Promise<SelectOption[]>>();
const listeners = new Map<string, Set<() => void>>();

function notify(table: string) {
  listeners.get(table)?.forEach(fn => fn());
}

export function invalidateMasterTableOptions(table?: string) {
  if (table) {
    cache.delete(table);
    inflight.delete(table);
    notify(table);
    return;
  }
  cache.clear();
  inflight.clear();
  for (const t of listeners.keys()) notify(t);
}

export async function loadMasterTableOptions(table: string, force = false): Promise<SelectOption[]> {
  if (!force) {
    const hit = cache.get(table);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.options;
  }
  if (!force && inflight.has(table)) return inflight.get(table)!;

  const promise = fetchSelectOptionsFromTable(table)
    .then(options => {
      cache.set(table, { at: Date.now(), options });
      inflight.delete(table);
      notify(table);
      return options;
    })
    .catch(err => {
      inflight.delete(table);
      console.warn('loadMasterTableOptions failed:', table, err);
      return cache.get(table)?.options ?? [];
    });

  inflight.set(table, promise);
  return promise;
}

/** گزینه‌های select از جدول پایه — همیشه از API (با کش کوتاه‌مدت) */
export function useMasterTableOptions(table: string): { options: SelectOption[]; loading: boolean; reload: () => void } {
  const [options, setOptions] = useState<SelectOption[]>(() => cache.get(table)?.options ?? []);
  const [loading, setLoading] = useState(() => !cache.has(table));

  const reload = useCallback(() => {
    setLoading(true);
    loadMasterTableOptions(table, true).then(opts => {
      setOptions(opts);
      setLoading(false);
    });
  }, [table]);

  useEffect(() => {
    let cancelled = false;
    const apply = (opts: SelectOption[]) => {
      if (!cancelled) {
        setOptions(opts);
        setLoading(false);
      }
    };

    const hit = cache.get(table);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      apply(hit.options);
    } else {
      setLoading(true);
      loadMasterTableOptions(table).then(apply);
    }

    const onChange = () => {
      const fresh = cache.get(table);
      if (fresh) apply(fresh.options);
      else loadMasterTableOptions(table, true).then(apply);
    };

    if (!listeners.has(table)) listeners.set(table, new Set());
    listeners.get(table)!.add(onChange);

    const onGlobal = (e: Event) => {
      const detail = (e as CustomEvent<{ table?: string }>).detail;
      if (!detail?.table || detail.table === table) onChange();
    };
    window.addEventListener('master-data-changed', onGlobal);

    return () => {
      cancelled = true;
      listeners.get(table)?.delete(onChange);
      window.removeEventListener('master-data-changed', onGlobal);
    };
  }, [table]);

  return { options, loading, reload };
}
