import {
  getExcludedArchiveSlugs,
  getReadyDatabase,
  sanitizeDbError,
} from './_db.js'

const TEST_NAMES = new Set([
  'test',
  'test user',
  'qa',
  'qa user',
  'demo',
  'sample',
  'asdf',
  'qwerty',
])

interface GalleryRow {
  display_name: string
  role: string | null
  persona: string
  applications: number
  interviews: number
  slug: string
  created_at: string
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  try {
    const { sql } = await getReadyDatabase()
    const excludedSlugs = getExcludedArchiveSlugs()
    const rows = (await sql`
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
        AND NOT (LOWER(slug) = ANY(${excludedSlugs}))
      ORDER BY created_at DESC
      LIMIT 48
    `) as GalleryRow[]

    // Hide obvious test-only entries and duplicate submissions of the same person/figures
    const seen = new Set<string>()
    const cleaned: GalleryRow[] = []
    for (const row of rows) {
      const normName = (row.display_name ?? '').trim().toLowerCase()
      if (!normName || TEST_NAMES.has(normName)) continue
      const fingerprint = `${normName}|${(row.role ?? '').trim().toLowerCase()}|${row.applications}|${row.interviews}`
      if (seen.has(fingerprint)) continue
      seen.add(fingerprint)
      cleaned.push(row)
      if (cleaned.length >= 24) break
    }

    return Response.json({ entries: cleaned }, { status: 200 })
  } catch (err) {
    return Response.json(
      { error: sanitizeDbError(err, 'Unable to load gallery right now.') },
      { status: 500 },
    )
  }
}
