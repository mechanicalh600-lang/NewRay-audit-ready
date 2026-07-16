/**
 * توابع کمکی برای جدول app_users — redact، hash، map
 */
import { quoteId } from '../lib/sql-ident.mjs';
import { hashPassword } from '../lib/password-auth.mjs';

const SENSITIVE_APP_USER_COLS = new Set(['password', 'password_hash']);

export function redactAppUserRow(row) {
  if (!row || typeof row !== 'object') return row;
  const copy = { ...row };
  for (const col of SENSITIVE_APP_USER_COLS) delete copy[col];
  return copy;
}

export function redactAppUserRows(table, rows) {
  if (table !== 'app_users') return rows;
  return rows.map(redactAppUserRow);
}

export async function prepareAppUserWrite(row) {
  const copy = { ...row };
  if (copy.password !== undefined && copy.password !== null && copy.password !== '') {
    copy.password_hash = await hashPassword(String(copy.password));
  }
  delete copy.password;
  return copy;
}

export async function prepareAppUserWrites(rows) {
  return Promise.all(rows.map((row) => prepareAppUserWrite(row)));
}

export function mapAuthUser(row) {
  const personnel = row.personnel && typeof row.personnel === 'object' ? row.personnel : null;
  const username = String(row.username || '');
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    isDefaultPassword: Boolean(row.is_default_password),
    fullName: personnel?.full_name || username,
    personnelCode: personnel?.personnel_code || undefined,
    avatar: row.avatar || personnel?.profile_picture || undefined,
    colorTheme: row.color_theme && String(row.color_theme).trim() ? String(row.color_theme).trim() : 'organizational',
    snowMode: Boolean(row.snow_mode),
    darkMode: Boolean(row.dark_mode),
  };
}

export async function fetchAppUserById(pool, userId) {
  const { rows } = await pool.query(
    `SELECT u.*,
      (
        SELECT json_build_object(
          'full_name', p.full_name,
          'personnel_code', p.personnel_code,
          'profile_picture', p.profile_picture,
          'unit', p.unit
        )
        FROM ${quoteId('personnel')} p
        WHERE p.id = u.personnel_id
        LIMIT 1
      ) AS personnel
     FROM ${quoteId('app_users')} u
     WHERE u.id = $1
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

export async function fetchAppUserByUsername(pool, username) {
  const { rows } = await pool.query(
    `SELECT u.*,
      (
        SELECT json_build_object(
          'full_name', p.full_name,
          'personnel_code', p.personnel_code,
          'profile_picture', p.profile_picture,
          'unit', p.unit
        )
        FROM ${quoteId('personnel')} p
        WHERE p.id = u.personnel_id
        LIMIT 1
      ) AS personnel
     FROM ${quoteId('app_users')} u
     WHERE lower(u.username) = lower($1)
     LIMIT 1`,
    [username]
  );
  return rows[0] || null;
}
