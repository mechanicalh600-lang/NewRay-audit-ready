/**
 * Import preset + publish all operational dynamic forms on process_modules.
 * Uses direct PostgreSQL (no local API required).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const { ENTITY_FORM_PRESETS, buildListSchemaFromFields } = await import(
  pathToFileURL(path.join(ROOT, 'config', 'entityFormPresets.ts')).href
);

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || '',
});

const slugs = Object.keys(ENTITY_FORM_PRESETS);
const results = [];

for (const slug of slugs) {
  const preset = ENTITY_FORM_PRESETS[slug];
  if (!preset?.fields?.length) {
    results.push({ slug, status: 'skip', reason: 'empty preset' });
    continue;
  }

  const list_schema = buildListSchemaFromFields(preset.fields);
  const { rows } = await pool.query(
    'select slug, form_version from process_modules where slug = $1',
    [slug]
  );
  if (!rows.length) {
    results.push({ slug, status: 'skip', reason: 'module not in DB' });
    continue;
  }

  const nextVer = (Number(rows[0].form_version) || 0) + 1;
  await pool.query(
    `update process_modules set
      form_schema = $1::jsonb,
      list_schema = $2::jsonb,
      form_version = $3,
      published_form_version = $3,
      use_dynamic_form = true,
      updated_at = now()
    where slug = $4`,
    [JSON.stringify(preset), JSON.stringify(list_schema), nextVer, slug]
  );

  results.push({
    slug,
    status: 'published',
    version: nextVer,
    fields: preset.fields.length,
  });
}

const { rows: summary } = await pool.query(`
  select slug, use_dynamic_form, published_form_version,
         jsonb_array_length(coalesce(form_schema->'fields', '[]'::jsonb)) as field_count
  from process_modules
  where published_form_version > 0
  order by slug
`);

console.log('Publish results:');
for (const r of results) {
  console.log(`  ${r.slug}: ${r.status}${r.version ? ` v${r.version} (${r.fields} fields)` : r.reason ? ` (${r.reason})` : ''}`);
}
console.log(`\nTotal published in DB: ${summary.length}`);
console.table(summary);

await pool.end();
