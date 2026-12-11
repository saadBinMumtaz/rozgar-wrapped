import { getDatabase } from '@netlify/database'

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Database health check failed'
  if (/postgres(ql)?:\/\/|password=|secret|token|key=/i.test(raw)) {
    return 'Database connection failed'
  }
  return raw
}

export default async function handler(): Promise<Response> {
  try {
    const { sql } = getDatabase()
    await sql`SELECT 1`
    return Response.json({ ok: true }, { status: 200 })
  } catch (err) {
    return Response.json(
      { ok: false, error: sanitizeErrorMessage(err) },
      { status: 500 },
    )
  }
}
