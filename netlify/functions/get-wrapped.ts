import { getReadyDatabase, sanitizeDbError } from './_db.js'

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

    if (entry.slug !== 'demo' && entry.created_at && entry.id) {
      try {
        const serialRows = await sql`
          SELECT COUNT(*)::int AS edition_number
          FROM wrapped_entries
          WHERE slug IS DISTINCT FROM 'demo'
            AND (
              created_at < ${entry.created_at}
              OR (created_at = ${entry.created_at} AND id <= ${entry.id})
            )
        `
        const raw = (serialRows[0] as { edition_number?: number } | undefined)
          ?.edition_number
        if (typeof raw === 'number' && raw > 0) {
          editionNumber = raw
        }
      } catch {
        editionNumber = null
      }

      try {
        const apps = Number(entry.applications ?? 0)
        const cohortRows = await sql`
          SELECT
            COUNT(*)::int AS archive_total,
            COUNT(*) FILTER (WHERE applications < ${apps})::int AS less_count
          FROM wrapped_entries
          WHERE is_public = true
            AND slug IS DISTINCT FROM 'demo'
        `
        const cohort = cohortRows[0] as
          | { archive_total?: number; less_count?: number }
          | undefined
        const total = Number(cohort?.archive_total ?? 0)
        const less = Number(cohort?.less_count ?? 0)
        if (total > 0) {
          archiveTotal = total
          if (total >= 10) {
            archivePercentile = Math.round((less / total) * 100)
          }
        }
      } catch {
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
