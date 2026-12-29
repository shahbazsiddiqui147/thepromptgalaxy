import { defineConfig } from 'drizzle-kit'

// `pnpm cms:generate` compares src/db/schema.ts with the last snapshot and writes
// SQL. It never connects to a database. Only the `cms` schema is managed here;
// Payload's `public` tables are left alone.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  schemaFilter: ['cms'],
})
