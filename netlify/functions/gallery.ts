import { getReadyDatabase, sanitizeDbError } from './_db.js'

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  try {
    const { sql } = await getReadyDatabase()
    const rows = await sql`
      SELECT
        display_name,
        role,
        persona,
        applications,
        interviews,
        slug,
        created_at
      FROM wrapped_entries
      WHERE is_public = true
        AND slug IS NOT NULL
        AND slug IS DISTINCT FROM 'demo'
      ORDER BY created_at DESC
      LIMIT 24
    `

    return Response.json({ entries: rows }, { status: 200 })
  } catch (err) {
    return Response.json(
      { error: sanitizeDbError(err, 'Unable to load gallery right now.') },
      { status: 500 },
    )
  }
}
