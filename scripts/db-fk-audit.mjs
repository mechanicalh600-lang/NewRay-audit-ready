import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { loadEnvLocal } from './lib/load-env.mjs';
import { createPool } from './lib/pg-pool.mjs';

loadEnvLocal();

function parsePgArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val !== 'string') return [String(val)];
  const s = val.trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    return s.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean);
  }
  return [s];
}

const pool = createPool('admin');

const fks = await pool.query(`
  SELECT con.conname, conrelid::regclass::text AS child, confrelid::regclass::text AS parent,
         array_agg(a.attname ORDER BY u.ord) AS child_cols,
         array_agg(af.attname ORDER BY u.ord) AS parent_cols
  FROM pg_constraint con
  JOIN unnest(con.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
  JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = u.attnum
  JOIN unnest(con.confkey) WITH ORDINALITY AS u2(attnum, ord) ON u2.ord = u.ord
  JOIN pg_attribute af ON af.attrelid = con.confrelid AND af.attnum = u2.attnum
  WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace
  GROUP BY con.oid, con.conname, child, parent
  ORDER BY child
`);

const orphans = [];
for (const fk of fks.rows) {
  const childCols = parsePgArray(fk.child_cols);
  const parentCols = parsePgArray(fk.parent_cols);
  const join = childCols.map((c, i) => `c."${c}" = p."${parentCols[i]}"`).join(' AND ');
  const notNull = childCols.map((c) => `c."${c}" IS NOT NULL`).join(' OR ');
  const sql = `
    SELECT count(*)::bigint AS n FROM ${fk.child} c
    LEFT JOIN ${fk.parent} p ON ${join}
    WHERE (${notNull}) AND p."${parentCols[0]}" IS NULL`;
  try {
    const r = await pool.query(sql);
    if (Number(r.rows[0].n) > 0) {
      orphans.push({ constraint: fk.conname, child: fk.child, parent: fk.parent, orphans: Number(r.rows[0].n) });
    }
  } catch (e) {
    orphans.push({ constraint: fk.conname, error: e.message });
  }
}

const missingFk = await pool.query(`
WITH fk_cols AS (
  SELECT conrelid::regclass::text AS tbl, a.attname AS col
  FROM pg_constraint con
  JOIN unnest(con.conkey) AS ck(attnum) ON true
  JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ck.attnum
  WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace
),
candidates AS (
  SELECT c.table_name, c.column_name
  FROM information_schema.columns c
  JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
  WHERE c.table_schema = 'public'
    AND (c.column_name LIKE '%\\_id' ESCAPE '\\' OR c.column_name IN ('parent_id', 'created_by', 'updated_by'))
    AND c.column_name NOT IN ('id', 'row_id', 'tracking_id', 'external_id', 'legacy_id', 'supabase_user_id', 'current_step_id', 'step_id', 'action_id', 'workflow_id', 'record_id', 'equipment_id')
)
SELECT ca.table_name, ca.column_name FROM candidates ca
LEFT JOIN fk_cols fk ON fk.tbl = ca.table_name AND fk.col = ca.column_name
WHERE fk.col IS NULL ORDER BY 1, 2
`);

const rlsOff = await pool.query(`
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity ORDER BY 1
`);

console.log(JSON.stringify({
  foreign_keys: fks.rowCount,
  orphan_violations: orphans,
  missing_fk_columns: missingFk.rows,
  tables_without_rls: rlsOff.rows.map((r) => r.relname),
}, null, 2));

await pool.end();
