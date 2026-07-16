import pg from 'pg';
import { loadEnvLocal } from './load-env.mjs';

loadEnvLocal();

export function getPgConfig(role = 'admin') {
  const base = {
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: Number(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB || 'newray',
  };

  if (role === 'app') {
    return {
      ...base,
      user: process.env.API_POSTGRES_USER || 'newray_app',
      password: process.env.API_POSTGRES_PASSWORD || process.env.POSTGRES_APP_PASSWORD || '',
    };
  }

  return {
    ...base,
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '',
  };
}

export function createPool(role = 'admin') {
  return new pg.Pool({ ...getPgConfig(role), max: 5 });
}
