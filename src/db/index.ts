import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

type DbClient = ReturnType<typeof createDbClient>;

function createDbClient() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not configured');
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

let cachedDb: DbClient | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

/**
 * Lazy-initialized Neon Drizzle DB client.
 * Safe at Next.js build time (never throws when imported without DATABASE_URL).
 */
export function getDb(): DbClient {
  if (!cachedDb) {
    cachedDb = createDbClient();
  }
  return cachedDb;
}
