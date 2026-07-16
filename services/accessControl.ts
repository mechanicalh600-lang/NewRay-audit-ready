import { api } from '../apiClient';
import { buildPermissionCatalog, type PermissionDefinition } from '../config/permissionCatalog';
import { fetchMasterData } from '../workflowStore';
import { isAdminRole } from '../utils/userRoles';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export type GroupPermissionRow = {
  id?: string;
  group_id: string;
  permission_key: string;
  granted: boolean;
};

export type UserOverrideRow = {
  id?: string;
  user_id: string;
  permission_key: string;
  granted: boolean;
};

export type UserOverrideMode = 'inherit' | 'allow' | 'deny';

/** فهرست مجوزها — از DB یا در صورت خطا از کاتالوگ محلی */
export function getLocalPermissionCatalog(): PermissionDefinition[] {
  return buildPermissionCatalog();
}

function mapPermissionRows(data: any[]): PermissionDefinition[] {
  return (data || []).map((r: any) => ({
    key: r.key,
    label_fa: r.label_fa,
    category: r.category,
    path: r.path ?? undefined,
    sort_order: r.sort_order ?? 0,
  }));
}

/** همگام‌سازی فهرست مجوزها با دیتابیس — در صورت عدم دسترسی API خطا نمی‌دهد */
export async function syncPermissionDefinitions(): Promise<boolean> {
  const catalog = buildPermissionCatalog();
  const rows = catalog.map(p => ({
    key: p.key,
    label_fa: p.label_fa,
    category: p.category,
    path: p.path ?? null,
    sort_order: p.sort_order,
  }));

  const { error } = await api
    .from('permission_definitions')
    .upsert(rows, { onConflict: 'key', ignoreDuplicates: false });

  if (error) {
    console.warn('syncPermissionDefinitions:', error);
    return false;
  }
  return true;
}

export async function fetchPermissionDefinitions(): Promise<PermissionDefinition[]> {
  const { data, error } = await api
    .from('permission_definitions')
    .select('key, label_fa, category, path, sort_order')
    .order('sort_order', { ascending: true });
  if (!error && data?.length) return mapPermissionRows(data);
  if (error) console.warn('fetchPermissionDefinitions:', error);
  return getLocalPermissionCatalog();
}

/** بارگذاری فهرست مجوزها + وضعیت sync */
export async function loadPermissionCatalog(): Promise<{
  definitions: PermissionDefinition[];
  synced: boolean;
  syncError?: string;
}> {
  const synced = await syncPermissionDefinitions();
  if (synced) {
    const defs = await fetchPermissionDefinitions();
    return { definitions: defs, synced: true };
  }
  const { error } = await api.from('permission_definitions').select('key').limit(1);
  const msg = error?.message || 'دسترسی به جداول دسترسی در API فعال نیست';
  return {
    definitions: getLocalPermissionCatalog(),
    synced: false,
    syncError: msg,
  };
}

export async function fetchUserGroups(): Promise<{ id: string; code: string; name: string }[]> {
  const rows = await fetchMasterData('user_groups');
  return (rows || [])
    .map((r: any) => ({
      id: String(r.id || ''),
      code: String(r.code ?? '').trim(),
      name: String(r.name ?? '').trim(),
    }))
    .filter(g => isValidUuid(g.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

/** یافتن شناسه گروه از نقش/نام گروه کاربر در app_users */
export async function resolveGroupIdForRole(role: string): Promise<string | null> {
  const normalized = String(role ?? '').trim();
  if (!normalized) return null;
  const groups = await fetchUserGroups();
  const match = groups.find(g => g.name === normalized || g.code === normalized);
  return match?.id ?? null;
}

export async function fetchAppUsers(): Promise<{ id: string; username: string; role: string }[]> {
  const { data, error } = await api
    .from('app_users')
    .select('id, username, role')
    .order('username', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchGroupPermissionKeys(groupId: string): Promise<Set<string>> {
  if (!isValidUuid(groupId)) return new Set();
  const { data, error } = await api
    .from('group_permissions')
    .select('permission_key, granted')
    .eq('group_id', groupId);
  if (error) throw error;
  const keys = new Set<string>();
  for (const row of data || []) {
    if (row.granted) keys.add(row.permission_key);
  }
  return keys;
}

export async function isGroupPermissionsConfigured(groupId: string): Promise<boolean> {
  if (!isValidUuid(groupId)) return false;
  const { count, error } = await api
    .from('group_permissions')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', groupId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

/** ذخیره دسترسی‌های گروه — grantedKeys = کلیدهای مجاز */
export async function saveGroupPermissions(groupId: string, grantedKeys: string[]): Promise<void> {
  if (!isValidUuid(groupId)) {
    throw new Error('شناسه گروه نامعتبر است. گروه را از «مدیریت اطلاعات پایه → گروه‌های کاربری» تعریف کنید.');
  }
  const { error: delError } = await api.from('group_permissions').delete().eq('group_id', groupId);
  if (delError) throw delError;

  if (!grantedKeys.length) return;

  const rows = grantedKeys.map(key => ({
    group_id: groupId,
    permission_key: key,
    granted: true,
  }));
  const { error } = await api.from('group_permissions').insert(rows);
  if (error) throw error;
}

export async function fetchUserOverrides(userId: string): Promise<Map<string, boolean>> {
  const { data, error } = await api
    .from('user_permission_overrides')
    .select('permission_key, granted')
    .eq('user_id', userId);
  if (error) throw error;
  const map = new Map<string, boolean>();
  for (const row of data || []) {
    map.set(row.permission_key, !!row.granted);
  }
  return map;
}

export async function saveUserOverrides(
  userId: string,
  overrides: { permission_key: string; granted: boolean }[]
): Promise<void> {
  const { error: delError } = await api.from('user_permission_overrides').delete().eq('user_id', userId);
  if (delError) throw delError;

  if (!overrides.length) return;

  const rows = overrides.map(o => ({
    user_id: userId,
    permission_key: o.permission_key,
    granted: o.granted,
  }));
  const { error } = await api.from('user_permission_overrides').insert(rows);
  if (error) throw error;
}

/** NULL = دسترسی کامل؛ آرایه = فقط کلیدهای مجاز */
export async function loadEffectivePermissions(userId: string): Promise<string[] | null> {
  const { data, error } = await api.rpc('get_effective_permissions', { p_user_id: userId });
  if (error) throw error;
  if (data == null) return null;
  if (Array.isArray(data)) return data as string[];
  return null;
}

export function groupPermissionsByCategory(
  definitions: PermissionDefinition[]
): Record<string, PermissionDefinition[]> {
  const grouped: Record<string, PermissionDefinition[]> = {};
  for (const def of definitions) {
    if (!grouped[def.category]) grouped[def.category] = [];
    grouped[def.category].push(def);
  }
  return grouped;
}

export const ALWAYS_ALLOWED_PATHS = new Set(['/', '/settings', '/login']);

function pathAllowedByPrefix(path: string, granted: Set<string>): boolean {
  for (const perm of granted) {
    if (!perm.startsWith('path:')) continue;
    const base = perm.slice(5);
    if (!base || base === '/') continue;
    if (path === base || path.startsWith(`${base}/`)) return true;
  }
  return false;
}

export function canAccessPath(
  effectivePermissions: string[] | null | undefined,
  path: string,
  userRole?: string | null
): boolean {
  if (!path || ALWAYS_ALLOWED_PATHS.has(path)) return true;
  // 🔧 FIX Phase 7: admin همیشه دسترسی کامل دارد
  // (حتی اگر effectivePermissions هنوز لود نشده یا RPC خطا داده)
  if (userRole && isAdminRole(userRole)) return true;
  // 🔧 R5 FIX: default-closed برای non-admin
  if (effectivePermissions == null) return false;
  const key = `path:${path}`;
  if (effectivePermissions.includes(key)) return true;
  return pathAllowedByPrefix(path, new Set(effectivePermissions));
}
