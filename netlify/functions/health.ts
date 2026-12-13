import { getReadyDatabase, sanitizeDbError } from './_db.js'

export default async function handler(): Promise<Response> {
  try {
    const { sql } = await getReadyDatabase()
    await sql`SELECT 1`
    return Response.json({ ok: true }, { status: 200 })
  } catch (err) {
    return Response.json(
      { ok: false, error: sanitizeDbError(err, 'Database health check failed') },
      { status: 500 },
    )
  }
}
