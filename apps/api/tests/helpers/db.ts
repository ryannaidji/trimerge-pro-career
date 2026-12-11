// In-memory PostgreSQL for tests (PGlite: real Postgres compiled to WebAssembly, no server or Docker needed).
// Usage in a test file:
//   beforeAll(startTestDatabase); afterEach(resetTestDatabase); afterAll(stopTestDatabase);
// Author: Ryan Naidji
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../../src/db/schema';
import { MIGRATIONS_FOLDER, setDatabase, type Db } from '../../src/db/client';

let client: PGlite | null = null;
let database: ReturnType<typeof drizzle<typeof schema>> | null = null;

export async function startTestDatabase() {
  client = new PGlite();
  database = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(database, { migrationsFolder: MIGRATIONS_FOLDER });
  setDatabase(database as unknown as Db);
  return database;
}

// Empties every table (keeps the schema)
export async function resetTestDatabase() {
  if (!database) return;
  const tables = Object.values(schema).filter((t) => is(t, PgTable)).map((t) => `"${getTableName(t as PgTable)}"`);
  if (tables.length) await database.execute(sql.raw(`TRUNCATE ${tables.join(', ')} CASCADE`));
}

export async function stopTestDatabase() {
  setDatabase(null);
  await client?.close();
  client = null;
  database = null;
}
