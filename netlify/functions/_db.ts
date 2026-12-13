import { getDatabase } from '@netlify/database'

type DbInstance = ReturnType<typeof getDatabase>

let schemaReadyPromise: Promise<void> | null = null

function resolveConnectionString(): string | undefined {
  return (
    process.env.NETLIFY_DB_URL ||
    process.env.NETLIFY_DATABASE_URL ||
    process.env.DATABASE_URL ||
    undefined
  )
}

async function runSchemaEnsure(sql: DbInstance['sql']): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS wrapped_entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      created_at timestamptz DEFAULT now(),
      display_name text,
      role text,
      dream_role text,
      applications int,
      interviews int,
      rejections int,
      offers int,
      hardest_month text,
      peak_month text,
      top_skill text,
      story_text text,
      persona text,
      narrative jsonb,
      is_public boolean DEFAULT true,
      slug text UNIQUE,
      monthly_data jsonb
    )
  `
  await sql`ALTER TABLE wrapped_entries ADD COLUMN IF NOT EXISTS slug text`
  await sql`ALTER TABLE wrapped_entries ADD COLUMN IF NOT EXISTS monthly_data jsonb`
  await sql`ALTER TABLE wrapped_entries ADD COLUMN IF NOT EXISTS delete_token text`
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS wrapped_entries_slug_uidx ON wrapped_entries (slug)`
  await sql`
    CREATE TABLE IF NOT EXISTS job_classifieds_cache (
      id text PRIMARY KEY,
      source text NOT NULL,
      listings jsonb NOT NULL,
      fetched_at timestamptz NOT NULL DEFAULT now()
    )
  `
}

/**
 * Returns a configured Netlify Database client (supporting NETLIFY_DB_URL as well
 * as legacy NETLIFY_DATABASE_URL / DATABASE_URL env vars) and ensures tables &
 * columns exist once per process so local `netlify dev` and fresh branches work.
 */
export async function getReadyDatabase(): Promise<DbInstance> {
  const conn = resolveConnectionString()
  const db = conn ? getDatabase({ connectionString: conn }) : getDatabase()

  if (!schemaReadyPromise) {
    schemaReadyPromise = runSchemaEnsure(db.sql).catch((err) => {
      schemaReadyPromise = null
      throw err
    })
  }
  await schemaReadyPromise
  return db
}

const BASE_EXCLUDED_ARCHIVE_SLUGS = [
  'demo',
  'sample',
  'test',
  'qa',
  'qa-test',
  'smoke-test',
  'dev-test',
  'debug',
]

/**
 * Slugs excluded server-side from archive counts, edition serials, and recent listings.
 * Supports adding production QA slugs via the EXCLUDED_ARCHIVE_SLUGS env var (comma-separated).
 */
export function getExcludedArchiveSlugs(): string[] {
  const fromEnv = (process.env.EXCLUDED_ARCHIVE_SLUGS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return Array.from(new Set([...BASE_EXCLUDED_ARCHIVE_SLUGS, ...fromEnv]))
}

export function sanitizeDbError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback
  if (/postgres(ql)?:\/\/|password=|secret|token|key=|@/i.test(raw)) {
    return fallback
  }
  return raw.slice(0, 180) || fallback
}
