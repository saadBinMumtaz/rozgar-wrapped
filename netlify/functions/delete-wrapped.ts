import { createHash } from 'node:crypto'
import { getReadyDatabase, sanitizeDbError } from './_db.js'

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  let slug = ''
  let token = ''
  try {
    const body = (await req.json()) as { slug?: unknown; token?: unknown }
    slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
    token = typeof body.token === 'string' ? body.token.trim() : ''
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  if (
    !slug ||
    slug === 'demo' ||
    !/^[a-z0-9-]{1,32}$/.test(slug) ||
    token.length < 16
  ) {
    return Response.json(
      { error: 'Valid edition slug and owner token are required.' },
      { status: 400 },
    )
  }

  try {
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const { sql } = await getReadyDatabase()
    const rows = await sql`
      DELETE FROM wrapped_entries
      WHERE slug = ${slug}
        AND delete_token = ${tokenHash}
      RETURNING slug
    `
    if (rows.length === 0) {
      return Response.json(
        { error: 'Edition not found or owner key does not match.' },
        { status: 403 },
      )
    }

    return Response.json({ deleted: true, slug }, { status: 200 })
  } catch (err) {
    return Response.json(
      { error: sanitizeDbError(err, 'Unable to delete edition right now.') },
      { status: 500 },
    )
  }
}
