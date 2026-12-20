import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma ORM 7 does not read .env automatically. `dotenv/config` loads
// backend/.env (when the CLI runs from backend/). Existing process environment
// variables always win, which is how tests point Prisma at the TEST database.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
