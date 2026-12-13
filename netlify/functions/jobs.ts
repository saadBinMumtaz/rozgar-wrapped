import { getDatabase } from '@netlify/database'

interface JobListing {
  title: string
  company: string
  location: string
  url: string
  source: 'Remotive' | 'RemoteOK'
}

const CACHE_KEY = 'junior-remote'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 6000
const MAX_LISTINGS = 4

const JUNIOR_RE = /\b(junior|jr\.?|entry[- ]?level|associate|intern|graduate|early[- ]?career)\b/i
const TECH_RE = /\b(developer|engineer|frontend|front-end|backend|back-end|full[- ]?stack|software|web|qa|designer|data|product)\b/i

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('https://')) return null
  return trimmed
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TheRozgarTimes/2026 (+https://rozgar-wrapped.netlify.app)',
      },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function rankAndPick(raw: JobListing[]): JobListing[] {
  const seen = new Set<string>()
  const unique = raw.filter((item) => {
    const key = `${item.title.toLowerCase()}|${item.company.toLowerCase()}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  const juniorMatches = unique.filter((item) => JUNIOR_RE.test(item.title))
  const techMatches = unique.filter(
    (item) => !JUNIOR_RE.test(item.title) && TECH_RE.test(item.title),
  )
  return [...juniorMatches, ...techMatches, ...unique].slice(0, MAX_LISTINGS)
}

async function fetchFromRemotive(): Promise<{
  source: 'Remotive'
  listings: JobListing[]
} | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://remotive.com/api/remote-jobs?limit=40',
    )) as {
      jobs?: Array<{
        title?: unknown
        company_name?: unknown
        candidate_required_location?: unknown
        url?: unknown
      }>
    }
    if (!Array.isArray(data?.jobs)) return null
    const parsed: JobListing[] = []
    for (const j of data.jobs) {
      const title = cleanText(j.title, 72)
      const company = cleanText(j.company_name, 48)
      const url = safeHttpsUrl(j.url)
      if (!title || !company || !url) continue
      const location = cleanText(j.candidate_required_location, 40) || 'Remote'
      parsed.push({ title, company, location, url, source: 'Remotive' })
    }
    const picked = rankAndPick(parsed)
    return picked.length > 0 ? { source: 'Remotive', listings: picked } : null
  } catch {
    return null
  }
}

async function fetchFromRemoteOK(): Promise<{
  source: 'RemoteOK'
  listings: JobListing[]
} | null> {
  try {
    const data = await fetchJsonWithTimeout('https://remoteok.com/api')
    if (!Array.isArray(data)) return null
    const parsed: JobListing[] = []
    for (const item of data.slice(1, 60)) {
      if (!item || typeof item !== 'object') continue
      const row = item as {
        position?: unknown
        company?: unknown
        location?: unknown
        url?: unknown
        apply_url?: unknown
      }
      const title = cleanText(row.position, 72)
      const company = cleanText(row.company, 48)
      const url = safeHttpsUrl(row.url) || safeHttpsUrl(row.apply_url)
      if (!title || !company || !url) continue
      const location = cleanText(row.location, 40) || 'Remote'
      parsed.push({ title, company, location, url, source: 'RemoteOK' })
    }
    const picked = rankAndPick(parsed)
    return picked.length > 0 ? { source: 'RemoteOK', listings: picked } : null
  } catch {
    return null
  }
}

function parseCachedListings(raw: unknown): JobListing[] {
  const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!Array.isArray(arr)) return []
  return arr.filter(
    (item): item is JobListing =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as JobListing).title === 'string' &&
      typeof (item as JobListing).company === 'string' &&
      typeof (item as JobListing).url === 'string',
  )
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  let cached: {
    source: string
    listings: JobListing[]
    fetchedAt: string
  } | null = null

  try {
    const { sql } = getDatabase()
    const rows = await sql`
      SELECT source, listings, fetched_at
      FROM job_classifieds_cache
      WHERE id = ${CACHE_KEY}
      LIMIT 1
    `
    const row = rows[0] as
      | { source?: string; listings?: unknown; fetched_at?: string }
      | undefined
    if (row && row.source && row.fetched_at) {
      const listings = parseCachedListings(row.listings)
      if (listings.length > 0) {
        cached = {
          source: row.source,
          listings,
          fetchedAt: new Date(row.fetched_at).toISOString(),
        }
      }
    }
  } catch {
    cached = null
  }

  if (cached) {
    const ageMs = Date.now() - new Date(cached.fetchedAt).getTime()
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < CACHE_TTL_MS) {
      return Response.json(
        {
          source: cached.source,
          cachedAt: cached.fetchedAt,
          listings: cached.listings,
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'public, max-age=300' },
        },
      )
    }
  }

  const fresh = (await fetchFromRemotive()) ?? (await fetchFromRemoteOK())

  if (fresh) {
    const nowIso = new Date().toISOString()
    try {
      const { sql } = getDatabase()
      const listingsJson = JSON.stringify(fresh.listings)
      await sql`
        INSERT INTO job_classifieds_cache (id, source, listings, fetched_at)
        VALUES (${CACHE_KEY}, ${fresh.source}, ${listingsJson}::jsonb, ${nowIso}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET
          source = EXCLUDED.source,
          listings = EXCLUDED.listings,
          fetched_at = EXCLUDED.fetched_at
      `
    } catch {
      // Cache write failure should not prevent returning live listings
    }

    return Response.json(
      {
        source: fresh.source,
        cachedAt: nowIso,
        listings: fresh.listings,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=300' },
      },
    )
  }

  if (cached) {
    return Response.json(
      {
        source: cached.source,
        cachedAt: cached.fetchedAt,
        listings: cached.listings,
      },
      { status: 200 },
    )
  }

  return Response.json(
    {
      source: null,
      cachedAt: null,
      listings: [],
    },
    { status: 200 },
  )
}
