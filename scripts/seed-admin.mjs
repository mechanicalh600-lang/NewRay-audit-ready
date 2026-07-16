/**

 * ساخت / بازنشانی کاربر bootstrap (admin / admin)

 *

 *   npm run db:seed-admin          — فقط اگر app_users خالی باشد

 *   npm run db:reset-admin         — همیشه admin را به رمز admin برمی‌گرداند

 */

import fs from 'fs';

import path from 'path';

import { fileURLToPath } from 'url';

import pg from 'pg';

import { hashPassword } from './lib/password-auth.mjs';

import { BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_PASSWORD } from './lib/bootstrap-admin.mjs';



const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const resetAdmin = process.argv.includes('--reset-admin');



function loadEnv() {

  const envPath = path.join(ROOT, '.env.local');

  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {

    const i = line.indexOf('=');

    if (i <= 0) continue;

    const key = line.slice(0, i).trim();

    let val = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');

    if (!process.env[key]) process.env[key] = val;

  }

}



async function upsertBootstrapAdmin(client) {

  const hash = await hashPassword(BOOTSTRAP_ADMIN_PASSWORD);

  const { rows } = await client.query(

    'SELECT id FROM app_users WHERE lower(username) = lower($1) LIMIT 1',

    [BOOTSTRAP_ADMIN_USERNAME],

  );

  if (rows[0]) {

    await client.query(

      `UPDATE app_users

       SET password_hash = $1, role = 'ADMIN', is_default_password = true

       WHERE id = $2`,

      [hash, rows[0].id],

    );

    console.log(

      `bootstrap admin بازنشانی شد: username="${BOOTSTRAP_ADMIN_USERNAME}", password="${BOOTSTRAP_ADMIN_PASSWORD}", is_default_password=true`,

    );

    return;

  }

  await client.query(

    `INSERT INTO app_users (username, role, is_default_password, password_hash)

     VALUES ($1, 'ADMIN', true, $2)`,

    [BOOTSTRAP_ADMIN_USERNAME, hash],

  );

  console.log(

    `bootstrap admin ساخته شد: username="${BOOTSTRAP_ADMIN_USERNAME}", password="${BOOTSTRAP_ADMIN_PASSWORD}"`,

  );

}



async function main() {

  loadEnv();



  const client = new pg.Client({

    host: process.env.POSTGRES_HOST || '127.0.0.1',

    port: +(process.env.POSTGRES_PORT || 5432),

    database: process.env.POSTGRES_DB || 'newray',

    user: process.env.POSTGRES_USER || 'postgres',

    password: process.env.POSTGRES_PASSWORD,

  });



  await client.connect();

  try {

    if (resetAdmin) {

      await upsertBootstrapAdmin(client);

      console.log('در ورود بعدی، تغییر رمز اجباری خواهد بود.');

      return;

    }



    const existing = await client.query('SELECT count(*)::int AS n FROM app_users');

    if (existing.rows[0].n > 0) {

      console.log(`app_users از قبل ${existing.rows[0].n} کاربر دارد — seed انجام نشد.`);

      console.log('برای بازنشانی admin: npm run db:reset-admin');

      return;

    }



    await upsertBootstrapAdmin(client);

    console.log('در اولین ورود، تغییر رمز اجباری خواهد بود.');

  } finally {

    await client.end();

  }

}



main().catch((e) => {

  console.error(e);

  process.exit(1);

});


