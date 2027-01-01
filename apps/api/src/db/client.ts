// PostgreSQL connection (Drizzle ORM over node-postgres). The schema migrations in apps/api/drizzle are
// applied at startup, so a fresh database is ready without a manual step (docs/postgresql-migration.md).
// Tests swap in an in-memory PGlite database with setDatabase (tests/helpers/db.ts).
// Author: Ryan Naidji
import path from 'path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
// A transaction exposes the same query API as the database
export type DbOrTx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db;

// Works from src/db (ts-node, Jest) and from dist/db (compiled)
export const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../drizzle');

let current: Db | null = null;
let pool: Pool | null = null;

export function getDatabase(): Db {
  if (!current) throw new Error('Database not connected: call connectDatabase() first');
  return current;
}

export function setDatabase(database: Db | null) {
  current = database;
}

// Services import `db` and use it like the Drizzle database; it always points at the current connection.
export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const target = getDatabase() as unknown as Record<PropertyKey, unknown>;
    const value = Reflect.get(target, prop);
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  },
});

export async function connectDatabase(url: string, { runMigrations = true } = {}) {
  pool = new Pool({ connectionString: url, max: 10 });
  // Fail fast with a clear message when the server is unreachable
  const client = await pool.connect();
  client.release();
  const database = drizzle(pool, { schema, casing: 'snake_case' }) as unknown as Db;
  if (runMigrations) {
    await migrate(drizzle(pool, { schema, casing: 'snake_case' }), { migrationsFolder: MIGRATIONS_FOLDER });
  }
  setDatabase(database);
  console.log('✅ Connected to PostgreSQL');
  return database;
}

export async function closeDatabase() {
  setDatabase(null);
  await pool?.end();
  pool = null;
}
