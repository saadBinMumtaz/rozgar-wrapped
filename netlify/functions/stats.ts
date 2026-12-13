import {
  getExcludedArchiveSlugs,
  getReadyDatabase,
  sanitizeDbError,
} from './_db.js'

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  try {
    const { sql } = await getReadyDatabase()
    const excludedSlugs = getExcludedArchiveSlugs()
    const rows = await sql`
      SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(applications), 0)::int AS total_applications,
        COALESCE(ROUND(AVG(applications)), 0)::int AS avg_applications,
        COALESCE(ROUND(AVG(interviews)), 0)::int AS avg_interviews
      FROM wrapped_entries
      WHERE is_public = true
        AND slug IS NOT NULL
        AND NOT (LOWER(slug) = ANY(${excludedSlugs}))
    `

    const row = rows[0] as
      | {
          total?: number
          total_applications?: number
          avg_applications?: number
          avg_interviews?: number
        }
      | undefined

    return Response.json(
      {
        total: Number(row?.total ?? 0),
        totalApplications: Number(row?.total_applications ?? 0),
        avgApplications: Number(row?.avg_applications ?? 0),
        avgInterviews: Number(row?.avg_interviews ?? 0),
      },
      { status: 200 },
    )
  } catch (err) {
    return Response.json(
      { error: sanitizeDbError(err, 'Unable to load stats right now.') },
      { status: 500 },
    )
  }
}
