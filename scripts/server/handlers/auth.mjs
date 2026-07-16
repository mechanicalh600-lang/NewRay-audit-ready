/**
 * Handlers احراز هویت — login، logout، change-password، me، preferences
 */
import { verifyPassword, hashPassword, isPasswordHash, upgradePasswordOnLogin, MIN_PASSWORD_LENGTH } from '../lib/password-auth.mjs';
import { signSession, verifySession } from '../lib/session-token.mjs';
import { revokeToken } from '../lib/session-revoke.mjs';
import { isAdminRole } from '../lib/admin-role.mjs';
import { isBootstrapAdmin, BOOTSTRAP_ADMIN_PASSWORD } from '../lib/bootstrap-admin.mjs';
import { quoteId } from '../lib/sql-ident.mjs';
import { mapAuthUser, fetchAppUserById, fetchAppUserByUsername } from '../utils/app-users.mjs';
import { json, extractSessionToken } from '../utils/http.mjs';

const VALID_COLOR_THEMES = new Set([
  'organizational', 'ocean', 'emerald', 'sunset', 'violet', 'midnight', 'rose', 'teal',
]);

export async function handleAuthMe(req, res, pool, SESSION, corsOrigin) {
  const token = extractSessionToken(req);
  const session = token ? verifySession(token) : null;
  if (!session) {
    return json(res, 401, { message: 'نشست نامعتبر یا منقضی شده است' }, {}, corsOrigin);
  }
  const row = await fetchAppUserById(pool, session.userId);
  if (!row) {
    return json(res, 401, { message: 'کاربر یافت نشد' }, {}, corsOrigin);
  }
  return json(res, 200, mapAuthUser(row), {}, corsOrigin);
}

export async function handleAuthPreferences(body, res, session, pool, corsOrigin) {
  if (!session?.userId) {
    return json(res, 401, { message: 'نشست نامعتبر است' }, {}, corsOrigin);
  }
  const updates = {};
  if (body?.color_theme !== undefined) {
    const t = String(body.color_theme || '').trim() || 'organizational';
    if (!VALID_COLOR_THEMES.has(t)) {
      return json(res, 400, { message: 'تم رنگی نامعتبر است' }, {}, corsOrigin);
    }
    updates.color_theme = t;
  }
  if (body?.snow_mode !== undefined) updates.snow_mode = Boolean(body.snow_mode);
  if (body?.dark_mode !== undefined) updates.dark_mode = Boolean(body.dark_mode);
  if (body?.avatar !== undefined) updates.avatar = body.avatar == null ? null : String(body.avatar);

  if (!Object.keys(updates).length) {
    return json(res, 400, { message: 'هیچ فیلدی برای به‌روزرسانی ارسال نشده' }, {}, corsOrigin);
  }

  const sets = [];
  const params = [];
  for (const [k, v] of Object.entries(updates)) {
    params.push(v);
    sets.push(`${quoteId(k)} = $${params.length}`);
  }
  params.push(session.userId);
  await pool.query(
    `UPDATE ${quoteId('app_users')} SET ${sets.join(', ')} WHERE id = $${params.length}`,
    params
  );
  const row = await fetchAppUserById(pool, session.userId);
  if (!row) return json(res, 404, { message: 'کاربر یافت نشد' }, {}, corsOrigin);
  return json(res, 200, mapAuthUser(row), {}, corsOrigin);
}

export async function handleAuthLogin(body, res, pool, SESSION, corsOrigin) {
  const username = String(body?.username || '').trim();
  const password = body?.password;
  if (!username || password == null || password === '') {
    return json(res, 400, { message: 'نام کاربری و رمز عبور الزامی است' }, {}, corsOrigin);
  }

  // 🔒 فاز ۵A: بررسی قفل بودن حساب
  try {
    const { rows: lockRows } = await pool.query('SELECT * FROM public.is_account_locked($1)', [username]);
    if (lockRows[0]?.locked) {
      const remaining = Math.ceil(lockRows[0].remaining_seconds / 60);
      return json(res, 423, { message: `حساب کاربری قفل شده است. ${remaining} دقیقه دیگر تلاش کنید.` }, {}, corsOrigin);
    }
  } catch {
    // اگر تابع وجود ندارد، ادامه بده
  }

  const row = await fetchAppUserByUsername(pool, username);
  const ip = body?._ip || 'unknown';

  if (!row) {
    // 🔒 ثبت تلاش ناموفق
    try { await pool.query('SELECT public.record_login_attempt($1, $2, false)', [username, ip]); } catch {}
    return json(res, 401, { message: 'نام کاربری یا رمز عبور اشتباه است' }, {}, corsOrigin);
  }

  const ok = await verifyPassword(password, row);
  if (!ok) {
    // 🔒 ثبت تلاش ناموفق + بررسی lockout
    try {
      const { rows } = await pool.query('SELECT * FROM public.record_login_attempt($1, $2, false)', [username, ip]);
      const result = rows[0]?.record_login_attempt;
      if (result?.locked) {
        return json(res, 423, { message: result.message }, {}, corsOrigin);
      }
      return json(res, 401, { message: result?.message || 'نام کاربری یا رمز عبور اشتباه است' }, {}, corsOrigin);
    } catch {
      return json(res, 401, { message: 'نام کاربری یا رمز عبور اشتباه است' }, {}, corsOrigin);
    }
  }

  // 🔒 ثبت ورود موفق
  try { await pool.query('SELECT public.record_login_attempt($1, $2, true)', [username, ip]); } catch {}

  if (!isPasswordHash(row.password_hash) && row.password) {
    await upgradePasswordOnLogin(pool, row.id, password);
  }

  const user = mapAuthUser(row);
  if (SESSION.enabled) {
    const isBootstrap = isBootstrapAdmin(row.username);
    const inputMatchesDefault =
      password === BOOTSTRAP_ADMIN_PASSWORD ||
      (row.personnel_code && password === String(row.personnel_code)) ||
      password === '123456';
    const needsChange = Boolean(row.is_default_password) && (isBootstrap || inputMatchesDefault);

    const { token, expiresAt } = signSession({
      userId: row.id,
      username: row.username,
      role: row.role,
      mustChangePassword: needsChange,
    });
    return json(res, 200, { ...user, access_token: token, expires_at: expiresAt }, {}, corsOrigin);
  }
  return json(res, 200, user, {}, corsOrigin);
}

export async function handleAuthChangePassword(body, res, req, session, pool, SESSION, corsOrigin) {
  let userId;
  let isAdminAction = false;

  if (session?.userId) {
    if (isAdminRole(session.role) && body?.target_user_id) {
      userId = body.target_user_id;
      isAdminAction = true;
    } else {
      userId = session.userId;
    }
  } else {
    return json(res, 401, { message: 'نشست نامعتبر است. لطفاً دوباره وارد شوید.' }, {}, corsOrigin);
  }

  const currentPassword = body?.current_password;
  const newPassword = body?.new_password;

  if (!isAdminAction && (currentPassword == null || currentPassword === '')) {
    return json(res, 400, { message: 'اطلاعات ناقص است' }, {}, corsOrigin);
  }

  // 🔒 فاز ۵A: بررسی password policy (complexity)
  try {
    const { rows: policyRows } = await pool.query('SELECT * FROM public.check_password_policy($1)', [String(newPassword)]);
    const policy = policyRows[0]?.check_password_policy;
    if (policy && !policy.valid) {
      const errorList = policy.errors || [];
      return json(res, 400, { message: `رمز عبور باید شامل: ${errorList.join('، ')}`, errors: errorList }, {}, corsOrigin);
    }
  } catch {
    // اگر تابع وجود ندارد، فقط طول را چک کن
    if (!newPassword || String(newPassword).length < MIN_PASSWORD_LENGTH) {
      return json(res, 400, { message: `رمز عبور جدید باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشد` }, {}, corsOrigin);
    }
  }

  if (!isAdminAction && String(newPassword) === String(currentPassword)) {
    return json(res, 400, { message: 'رمز عبور جدید نمی‌تواند مشابه رمز فعلی باشد' }, {}, corsOrigin);
  }

  const { rows } = await pool.query(
    `SELECT id, username, role, password, password_hash FROM ${quoteId('app_users')} WHERE id = $1 LIMIT 1`,
    [userId]
  );
  const row = rows[0];
  if (!row) {
    return json(res, 404, { message: 'کاربر یافت نشد' }, {}, corsOrigin);
  }

  if (!isAdminAction) {
    const ok = await verifyPassword(currentPassword, row);
    if (!ok) {
      return json(res, 401, { message: 'رمز عبور فعلی اشتباه است' }, {}, corsOrigin);
    }
  }

  // 🔒 فاز ۵A: بررسی password history (جلوگیری از استفاده مجدد)
  try {
    const { rows: histRows } = await pool.query('SELECT * FROM public.check_password_history($1, $2, 5)', [userId, String(newPassword)]);
    if (histRows[0]?.check_password_history === false) {
      return json(res, 400, { message: 'رمز عبور جدید نباید با ۵ رمز قبلی یکی باشد' }, {}, corsOrigin);
    }
  } catch {
    // اگر تابع وجود ندارد، ادامه بده
  }

  const passwordHash = await hashPassword(String(newPassword));

  // 🔒 فاز ۵A: ذخیره با تاریخچه
  try {
    await pool.query('SELECT public.save_password_with_history($1, $2, $3)', [userId, passwordHash, session?.userId || null]);
  } catch {
    // fallback: مستقیم آپدیت کن
    // 🔧 FIX: password column ممکن است حذف شده باشد — فقط password_hash را set کن
    await pool.query(
      `UPDATE ${quoteId('app_users')} SET password_hash = $1, is_default_password = false WHERE id = $2`,
      [passwordHash, userId]
    );
  }

  const currentToken = extractSessionToken(req);
  if (currentToken) {
    const cur = verifySession(currentToken);
    if (cur) revokeToken(currentToken, cur.exp);
  }

  if (SESSION.enabled) {
    const { token, expiresAt } = signSession({
      userId: row.id,
      username: row.username,
      role: row.role,
      mustChangePassword: false,
    });
    return json(res, 200, { ok: true, access_token: token, expires_at: expiresAt }, {}, corsOrigin);
  }
  return json(res, 200, { ok: true }, {}, corsOrigin);
}

export async function handleAuthLogout(req, res, corsOrigin) {
  const token = extractSessionToken(req);
  if (token) {
    const cur = verifySession(token);
    if (cur) revokeToken(token, cur.exp);
  }
  return json(res, 200, { ok: true }, {}, corsOrigin);
}
