/**
 * اجرای کوئری با context نشست کاربر برای RLS (SET LOCAL app.user_id / app.role)
 */
export async function queryWithSession(pool, session, sql, params = []) {
  if (!session?.userId) {
    return pool.query(sql, params);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [String(session.userId)]);
    await client.query(`SELECT set_config('app.role', $1, true)`, [String(session.role || '')]);
    const result = await client.query(sql, params);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function withSessionClient(pool, session, fn) {
  if (!session?.userId) {
    return fn(pool);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [String(session.userId)]);
    await client.query(`SELECT set_config('app.role', $1, true)`, [String(session.role || '')]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
