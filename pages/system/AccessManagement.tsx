import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  Minus,
  RefreshCw,
  Save,
  Search,
  Shield,
  Users,
  UserCog,
} from 'lucide-react';
import type { PermissionDefinition } from '../../config/permissionCatalog';
import {
  fetchAppUsers,
  fetchGroupPermissionKeys,
  fetchUserGroups,
  fetchUserOverrides,
  groupPermissionsByCategory,
  isGroupPermissionsConfigured,
  loadPermissionCatalog,
  resolveGroupIdForRole,
  saveGroupPermissions,
  saveUserOverrides,
  type UserOverrideMode,
} from '../../services/accessControl';
import { showError, showWarning, showSaveSuccess } from '../../utils/feedback';

type TabId = 'groups' | 'users';

export const AccessManagement: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>('groups');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [definitions, setDefinitions] = useState<PermissionDefinition[]>([]);
  const [groups, setGroups] = useState<{ id: string; code: string; name: string }[]>([]);
  const [users, setUsers] = useState<{ id: string; username: string; role: string }[]>([]);

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [groupGranted, setGroupGranted] = useState<Set<string>>(new Set());
  const [groupUnrestricted, setGroupUnrestricted] = useState(true);
  const [groupSearch, setGroupSearch] = useState('');

  const [selectedUserId, setSelectedUserId] = useState('');
  const [userOverrides, setUserOverrides] = useState<Map<string, UserOverrideMode>>(new Map());
  const [groupBaseline, setGroupBaseline] = useState<Set<string>>(new Set());
  const [userSearch, setUserSearch] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [permissionsReadOnly, setPermissionsReadOnly] = useState(false);

  const grouped = useMemo(() => groupPermissionsByCategory(definitions), [definitions]);

  const init = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [grps, usrs] = await Promise.all([
        fetchUserGroups(),
        fetchAppUsers(),
      ]);
      setGroups(grps);
      setUsers(usrs);
      if (grps.length) {
        setSelectedGroupId(prev => (prev && grps.some(g => g.id === prev) ? prev : grps[0].id));
      } else {
        setSelectedGroupId('');
      }
      if (usrs.length) setSelectedUserId(prev => prev || usrs[0].id);

      const catalog = await loadPermissionCatalog();
      setDefinitions(catalog.definitions);
      setPermissionsReadOnly(!catalog.synced);
      if (!catalog.synced) {
        setLoadError(
          'ذخیره دسترسی‌ها تا راه‌اندازی مجدد API ممکن نیست. ' +
          'دستور: npm run dev:stack را متوقف و دوباره اجرا کنید، سپس: npm run db:migrate:access-control — ' +
          (catalog.syncError || '')
        );
      }
    } catch (e: any) {
      setLoadError(e?.message || 'خطا در بارگذاری داده‌ها');
      showError('خطا در بارگذاری: ' + (e?.message || 'نامشخص'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    init();
  }, []);

  const loadGroupPermissions = useCallback(async (groupId: string) => {
    if (!groupId) return;
    const configured = await isGroupPermissionsConfigured(groupId);
    setGroupUnrestricted(!configured);
    if (!configured) {
      setGroupGranted(new Set(definitions.map(d => d.key)));
      return;
    }
    const keys = await fetchGroupPermissionKeys(groupId);
    setGroupGranted(keys);
  }, [definitions]);

  const loadUserOverrides = useCallback(async (userId: string) => {
    if (!userId) return;
    const user = users.find(u => u.id === userId);
    let baseline = new Set(definitions.map(d => d.key));
    const groupId = user?.role ? await resolveGroupIdForRole(user.role) : null;
    if (groupId) {
      const configured = await isGroupPermissionsConfigured(groupId);
      if (configured) {
        baseline = await fetchGroupPermissionKeys(groupId);
      }
    }
    setGroupBaseline(baseline);

    const overrides = await fetchUserOverrides(userId);
    const modes = new Map<string, UserOverrideMode>();
    for (const [key, granted] of overrides.entries()) {
      modes.set(key, granted ? 'allow' : 'deny');
    }
    setUserOverrides(modes);
  }, [definitions, users]);

  useEffect(() => {
    if (selectedGroupId && definitions.length) {
      loadGroupPermissions(selectedGroupId).catch(() => {});
    }
  }, [selectedGroupId, definitions.length, loadGroupPermissions]);

  useEffect(() => {
    if (selectedUserId && definitions.length && users.length) {
      loadUserOverrides(selectedUserId).catch(() => {});
    }
  }, [selectedUserId, definitions.length, users.length, loadUserOverrides]);

  const toggleGroupPermission = (key: string) => {
    setGroupUnrestricted(false);
    setGroupGranted(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleCategoryGroup = (category: string, selectAll: boolean) => {
    const keys = grouped[category]?.map(d => d.key) || [];
    setGroupUnrestricted(false);
    setGroupGranted(prev => {
      const next = new Set(prev);
      for (const k of keys) {
        if (selectAll) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  };

  const handleSaveGroup = async () => {
    if (!selectedGroupId) return;
    if (permissionsReadOnly) {
      showWarning('سرور API باید راه‌اندازی مجدد شود. npm run dev:stack را دوباره اجرا کنید.');
      return;
    }
    setSaving(true);
    try {
      if (groupUnrestricted) {
        await saveGroupPermissions(selectedGroupId, []);
        showSaveSuccess('گروه در حالت «دسترسی کامل» ذخیره شد (بدون محدودیت).');
      } else {
        await saveGroupPermissions(selectedGroupId, [...groupGranted]);
        showSaveSuccess('دسترسی‌های گروه ذخیره شد.');
      }
      await loadGroupPermissions(selectedGroupId);
      window.dispatchEvent(new Event('permissions-changed'));
    } catch (e: any) {
      showError('خطا: ' + (e?.message || 'ذخیره ناموفق'));
    } finally {
      setSaving(false);
    }
  };

  const setUserOverrideMode = (key: string, mode: UserOverrideMode) => {
    setUserOverrides(prev => {
      const next = new Map(prev);
      if (mode === 'inherit') next.delete(key);
      else next.set(key, mode);
      return next;
    });
  };

  const effectiveForUser = (key: string): boolean => {
    const mode = userOverrides.get(key) || 'inherit';
    if (mode === 'allow') return true;
    if (mode === 'deny') return false;
    return groupBaseline.has(key);
  };

  const handleSaveUser = async () => {
    if (!selectedUserId) return;
    if (permissionsReadOnly) {
      showWarning('سرور API باید راه‌اندازی مجدد شود. npm run dev:stack را دوباره اجرا کنید.');
      return;
    }
    setSaving(true);
    try {
      const rows: { permission_key: string; granted: boolean }[] = [];
      for (const [key, mode] of userOverrides.entries()) {
        if (mode === 'inherit') continue;
        rows.push({ permission_key: key, granted: mode === 'allow' });
      }
      await saveUserOverrides(selectedUserId, rows);
      showSaveSuccess('استثناهای کاربر ذخیره شد.');
      window.dispatchEvent(new Event('permissions-changed'));
    } catch (e: any) {
      showError('خطا: ' + (e?.message || 'ذخیره ناموفق'));
    } finally {
      setSaving(false);
    }
  };

  const filteredGroupCategories = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return grouped;
    const out: Record<string, PermissionDefinition[]> = {};
    for (const [cat, items] of Object.entries(grouped)) {
      const filtered = items.filter(
        d => d.label_fa.toLowerCase().includes(q) || d.path?.toLowerCase().includes(q)
      );
      if (filtered.length) out[cat] = filtered;
    }
    return out;
  }, [grouped, groupSearch]);

  const selectedUser = users.find(u => u.id === selectedUserId);
  const selectedGroup = groups.find(g => g.id === selectedGroupId);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto pb-24 animate-fadeIn">
      <div className="flex items-center gap-3 mb-6 justify-between">
        <button
          type="button"
          onClick={() => navigate('/system-config')}
          className="p-2 rounded-lg border hover:bg-gray-50 dark:hover:bg-gray-800 shrink-0"
          title="بازگشت"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <KeyRound className="w-7 h-7 text-primary" />
          <div>
            <h1 className="text-xl font-bold">مدیریت دسترسی</h1>
            <p className="text-sm text-gray-500">تعریف سطح دسترسی گروه‌های کاربری و استثنا برای هر کاربر</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => init()}
          disabled={loading}
          className="p-2.5 border rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
          title="بارگذاری مجدد"
        >
          <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loadError && (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          {loadError}
        </div>
      )}

      <div className="flex gap-2 mb-6 border-b dark:border-gray-700">
        <button
          type="button"
          onClick={() => setTab('groups')}
          className={`px-4 py-2.5 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
            tab === 'groups' ? 'border-primary text-primary' : 'border-transparent text-gray-500'
          }`}
        >
          <Users className="w-4 h-4" /> دسترسی گروه‌ها
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`px-4 py-2.5 text-sm font-bold border-b-2 transition flex items-center gap-2 ${
            tab === 'users' ? 'border-primary text-primary' : 'border-transparent text-gray-500'
          }`}
        >
          <UserCog className="w-4 h-4" /> استثنای کاربر
        </button>
      </div>

      {tab === 'groups' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <label className="block text-xs font-bold text-gray-500 mb-1">گروه کاربری</label>
              <select
                className="w-full p-2.5 border rounded-xl dark:bg-gray-800"
                value={selectedGroupId}
                onChange={e => setSelectedGroupId(e.target.value)}
              >
                {groups.length === 0 ? (
                  <option value="">— گروهی در دیتابیس یافت نشد —</option>
                ) : (
                  groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name || g.code || g.id}{g.code ? ` (${g.code})` : ''}</option>
                  ))
                )}
              </select>
              {groups.length === 0 && (
                <p className="text-xs text-amber-600 mt-2">
                  ابتدا از مسیر <strong>مدیریت اطلاعات پایه → مدیریت کاربران → گروه‌های کاربری</strong> گروه تعریف کنید.
                </p>
              )}
              {selectedGroup && (
                <p className="text-xs text-gray-500 mt-2">
                  کاربرانی با نقش «{selectedGroup.name}» این دسترسی‌ها را می‌گیرند.
                </p>
              )}
              <label className="flex items-center gap-2 mt-4 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={groupUnrestricted}
                  onChange={e => {
                    const checked = e.target.checked;
                    setGroupUnrestricted(checked);
                    if (checked) setGroupGranted(new Set(definitions.map(d => d.key)));
                  }}
                  className="rounded text-primary"
                />
                <Shield className="w-4 h-4 text-green-600" />
                دسترسی کامل (بدون محدودیت)
              </label>
            </div>
            <div className="md:col-span-2">
              <div className="relative mb-3">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="w-full pr-9 pl-3 py-2 border rounded-xl dark:bg-gray-800 text-sm"
                  placeholder="جستجو در مجوزها..."
                  value={groupSearch}
                  onChange={e => setGroupSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4 max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
            {Object.entries(filteredGroupCategories).map(([category, items]) => {
              const allChecked = items.every(d => groupGranted.has(d.key));
              const someChecked = items.some(d => groupGranted.has(d.key));
              return (
                <div key={category} className="border dark:border-gray-700 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border-b dark:border-gray-700">
                    <span className="font-bold text-sm">{category}</span>
                    {!groupUnrestricted && (
                      <button
                        type="button"
                        onClick={() => toggleCategoryGroup(category, !allChecked)}
                        className="text-xs text-primary hover:underline"
                      >
                        {allChecked ? 'حذف همه' : someChecked ? 'انتخاب همه' : 'انتخاب همه'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-2">
                    {items.map(def => (
                      <label
                        key={def.key}
                        className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 ${
                          groupUnrestricted ? 'opacity-60' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={groupUnrestricted}
                          checked={groupGranted.has(def.key)}
                          onChange={() => toggleGroupPermission(def.key)}
                          className="rounded text-primary"
                        />
                        <span className="text-sm flex-1">{def.label_fa}</span>
                        {def.path && (
                          <span className="text-[10px] font-mono text-gray-400" dir="ltr">{def.path}</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-4 border-t dark:border-gray-700">
            <button
              type="button"
              disabled={saving || !selectedGroupId}
              onClick={handleSaveGroup}
              className="px-6 py-2.5 bg-primary text-white rounded-xl font-bold flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              ذخیره دسترسی گروه
            </button>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">کاربر</label>
              <select
                className="w-full p-2.5 border rounded-xl dark:bg-gray-800"
                value={selectedUserId}
                onChange={e => setSelectedUserId(e.target.value)}
              >
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.username} — {u.role}</option>
                ))}
              </select>
              {selectedUser && (
                <p className="text-xs text-gray-500 mt-2">
                  گروه فعلی: <strong>{selectedUser.role}</strong> — «پیش‌فرض گروه» یعنی همان دسترسی گروه.
                </p>
              )}
            </div>
            <div className="relative">
              <label className="block text-xs font-bold text-gray-500 mb-1">جستجو</label>
              <Search className="w-4 h-4 absolute right-3 top-[2.15rem] text-gray-400" />
              <input
                className="w-full pr-9 pl-3 py-2.5 border rounded-xl dark:bg-gray-800 text-sm"
                placeholder="جستجو..."
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="border dark:border-gray-700 rounded-xl overflow-hidden max-h-[55vh] overflow-y-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0 z-10">
                <tr>
                  <th className="text-right p-3 font-bold">مجوز / منو</th>
                  <th className="p-3 font-bold w-28 text-center">وضعیت</th>
                  <th className="p-3 font-bold w-44">تنظیم کاربر</th>
                </tr>
              </thead>
              <tbody>
                {definitions
                  .filter(d => {
                    const q = userSearch.trim().toLowerCase();
                    if (!q) return true;
                    return d.label_fa.toLowerCase().includes(q) || d.path?.toLowerCase().includes(q);
                  })
                  .map(def => {
                    const mode = userOverrides.get(def.key) || 'inherit';
                    const effective = effectiveForUser(def.key);
                    return (
                      <tr key={def.key} className="border-t dark:border-gray-700 hover:bg-gray-50/50 dark:hover:bg-gray-800/50">
                        <td className="p-3">
                          <div className="font-medium">{def.label_fa}</div>
                          <div className="text-[10px] text-gray-400">{def.category}{def.path ? ` · ${def.path}` : ''}</div>
                        </td>
                        <td className="p-3 text-center">
                          {effective ? (
                            <span className="inline-flex items-center gap-1 text-green-600 text-xs font-bold">
                              <Check className="w-3.5 h-3.5" /> مجاز
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-500 text-xs font-bold">
                              <Minus className="w-3.5 h-3.5" /> محدود
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <select
                            className="w-full p-1.5 border rounded-lg dark:bg-gray-800 text-xs"
                            value={mode}
                            onChange={e => setUserOverrideMode(def.key, e.target.value as UserOverrideMode)}
                          >
                            <option value="inherit">پیش‌فرض گروه</option>
                            <option value="allow">مجاز (استثنا)</option>
                            <option value="deny">غیرمجاز (استثنا)</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end pt-4 border-t dark:border-gray-700">
            <button
              type="button"
              disabled={saving || !selectedUserId}
              onClick={handleSaveUser}
              className="px-6 py-2.5 bg-primary text-white rounded-xl font-bold flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              ذخیره استثناهای کاربر
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccessManagement;
