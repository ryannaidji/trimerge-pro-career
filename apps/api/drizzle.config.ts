// drizzle-kit settings: `npm run db:generate` writes a new SQL migration in ./drizzle after a schema change.
// Author: Ryan Naidji
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL || 'postgres://trimerge:trimerge@localhost:5432/trimerge' },
});
