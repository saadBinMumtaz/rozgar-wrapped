import {
  getExcludedArchiveSlugs,
  getReadyDatabase,
  sanitizeDbError,
} from './_db.js'

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  const url = new URL(req.url)
  const slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase()

  if (!slug || !/^[a-z0-9-]{1,32}$/.test(slug)) {
    return Response.json({ error: 'Wrapped not found' }, { status: 404 })
  }

  try {
    const { sql } = await getReadyDatabase()
    const rows = await sql`
      SELECT
        id,
        slug,
        created_at,
        display_name,
        role,
        dream_role,
        applications,
        interviews,
        rejections,
        offers,
        hardest_month,
        peak_month,
        top_skill,
        persona,
        narrative,
        monthly_data,
        is_public
      FROM wrapped_entries
      WHERE slug = ${slug}
      LIMIT 1
    `

    const entry = rows[0] as Record<string, unknown> | undefined
    if (!entry) {
      return Response.json({ error: 'Wrapped not found' }, { status: 404 })
    }

    const narrative =
      typeof entry.narrative === 'string'
        ? JSON.parse(entry.narrative)
        : entry.narrative

    let editionNumber: number | null = null
    let archiveTotal: number | null = null
    let archivePercentile: number | null = null

    const excludedSlugs = getExcludedArchiveSlugs()
    const isExcludedSlug = excludedSlugs.includes(String(entry.slug ?? '').toLowerCase())

    if (!isExcludedSlug && entry.id) {
      try {
        const statsRows = await sql`
          WITH target AS (
            SELECT id, created_at, applications, is_public
            FROM wrapped_entries
            WHERE slug = ${slug}
            LIMIT 1
          )
          SELECT
            (
              SELECT COUNT(*)::int
              FROM wrapped_entries w, target t
              WHERE t.is_public = true
                AND w.is_public = true
                AND w.slug IS NOT NULL
                AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
                AND (
                  w.created_at < t.created_at
                  OR (w.created_at = t.created_at AND w.id <= t.id)
                )
            ) AS edition_number,
            (
              SELECT COUNT(*)::int
              FROM wrapped_entries w
              WHERE w.is_public = true
                AND w.slug IS NOT NULL
                AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
            ) AS archive_total,
            (
              SELECT COUNT(*)::int
              FROM wrapped_entries w, target t
              WHERE w.is_public = true
                AND w.slug IS NOT NULL
                AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
                AND w.applications < t.applications
            ) AS less_count
        `
        const row = statsRows[0] as
          | {
              edition_number?: number
              archive_total?: number
              less_count?: number
            }
          | undefined
        const serial = Number(row?.edition_number ?? 0)
        const total = Number(row?.archive_total ?? 0)
        const less = Number(row?.less_count ?? 0)
        if (serial > 0) {
          editionNumber = serial
        }
        if (total > 0) {
          archiveTotal = total
          if (total >= 10) {
            archivePercentile = Math.round((less / total) * 100)
          }
        }
      } catch {
        editionNumber = null
        archiveTotal = null
        archivePercentile = null
      }
    }

    return Response.json(
      {
        slug: entry.slug,
        entry: { ...entry, narrative },
        narrative,
        editionNumber,
        archiveTotal,
        archivePercentile,
      },
      { status: 200 },
    )
  } catch (err) {
    return Response.json(
      { error: sanitizeDbError(err, 'Unable to load this Wrapped right now.') },
      { status: 500 },
    )
  }
}
