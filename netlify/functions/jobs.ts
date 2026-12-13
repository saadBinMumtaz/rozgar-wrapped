import { getReadyDatabase } from './_db.js'

interface RawJobListing {
  title: string
  company: string
  location: string
  url: string
  source: 'Remotive' | 'RemoteOK'
  postedAt?: string
  tags?: string[]
}

interface MatchedJobListing {
  title: string
  company: string
  location: string
  url: string
  source: 'Remotive' | 'RemoteOK'
  postedAt?: string
  fitReason: string
}

const CACHE_KEY = 'remote-pool-v4'
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 6000
const MAX_RETURNED = 3

const NON_ENGINEERING_TITLE_RE =
  /\b(marketing|sales|account executive|business development|office|assistant|admin|administrative|recruiter|talent|hr|human resources|customer support|customer success|copywriter|content writer|social media|bookkeeper|accountant|finance|legal|counsel|nurse|therapist|teacher|tutor|executive assistant|virtual assistant|coordinator|clerk|operations|ops|community)\b/i

const SENIOR_EXCLUDE_RE =
  /\b(senior|sr\.?|staff|principal|lead|director|vp|vice president|head of|chief|cto|ceo|cfo|manager|architect|founding|executive|distinguished|mid[- ]?level|iii|iv|v)\b/i

const JUNIOR_POSITIVE_RE =
  /\b(junior|jr\.?|entry[- ]?level|associate|intern|graduate|early[- ]?career|trainee|apprentice)\b/i

const COUNTRY_LOCKED_RE =
  /\b(us only|usa only|u\.s\. only|united states only|united states|usa|u\.s\.a|uk only|united kingdom only|canada only|eu only|europe only|germany only|france only|australia only|north america|latam|latin america|emea|americas only|apac only|brazil only|poland only|spain only|netherlands only|mexico only|india only)\b/i

const WORLDWIDE_RE =
  /\b(worldwide|anywhere|global|international|all regions|remote)\b/i

type RoleFamily =
  | 'engineering'
  | 'design'
  | 'product'
  | 'data'
  | 'marketing'
  | 'support'
  | 'general'

const FAMILY_PATTERNS: Record<Exclude<RoleFamily, 'general'>, RegExp> = {
  engineering:
    /\b(dev|developer|engineer|software|frontend|front[- ]?end|backend|back[- ]?end|full[- ]?stack|web|react|typescript|javascript|node|python|java|mobile|ios|android|qa|test|sre|devops|cloud|programmer)\b/i,
  design:
    /\b(design|designer|ui|ux|figma|visual|brand|graphic|illustrator|creative|motion)\b/i,
  product:
    /\b(product|pm|scrum|agile|business analyst|project coordinator|program)\b/i,
  data: /\b(data|analyst|analytics|sql|bi|machine learning|ml|ai|scientist|research)\b/i,
  marketing:
    /\b(marketing|seo|content|copywriter|writer|growth|social media|communications|pr)\b/i,
  support:
    /\b(support|customer|success|operations|ops|coordinator|assistant|admin|community)\b/i,
}

const FAMILY_LABELS: Record<RoleFamily, string> = {
  engineering: 'Engineering',
  design: 'Design',
  product: 'Product',
  data: 'Data',
  marketing: 'Marketing',
  support: 'Operations & Support',
  general: 'Early-career',
}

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

function detectRoleFamily(text: string): RoleFamily {
  const lower = text.toLowerCase()
  for (const [family, re] of Object.entries(FAMILY_PATTERNS) as Array<
    [Exclude<RoleFamily, 'general'>, RegExp]
  >) {
    if (re.test(lower)) return family
  }
  return 'general'
}

function isGloballyEligible(location: string): boolean {
  const trimmed = location.trim()
  if (!trimmed) return true
  if (COUNTRY_LOCKED_RE.test(trimmed)) return false
  // Allow explicit worldwide/anywhere/global/Pakistan/Asia/plain "Remote"
  if (WORLDWIDE_RE.test(trimmed) || /\b(pakistan|asia)\b/i.test(trimmed)) {
    return true
  }
  return false
}

function filterForEdition(
  pool: RawJobListing[],
  role: string,
  dreamRole: string,
  skill: string,
): MatchedJobListing[] {
  const targetText = `${dreamRole} ${role} ${skill}`.trim()
  const targetFamily = detectRoleFamily(targetText)
  const skillTokens = skill
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length >= 2)

  const seen = new Set<string>()
  const scored: Array<{ item: MatchedJobListing; score: number }> = []

  for (const job of pool) {
    const key = `${job.title.toLowerCase()}|${job.company.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)

    // 1. Exclude senior / mid-level / management titles strictly
    if (SENIOR_EXCLUDE_RE.test(job.title)) continue

    // 2. Exclude country-locked listings in either location OR title (US only, EU only, etc.)
    if (COUNTRY_LOCKED_RE.test(job.title) || !isGloballyEligible(job.location)) {
      continue
    }

    const haystack = `${job.title} ${(job.tags ?? []).join(' ')}`.toLowerCase()
    const titleFamily = detectRoleFamily(job.title)

    // 3. Strict title-based role family match (never let generic company tags pull marketing/office/assistant roles into engineering)
    if (targetFamily === 'engineering') {
      if (titleFamily !== 'engineering' || NON_ENGINEERING_TITLE_RE.test(job.title)) {
        continue
      }
    } else if (targetFamily !== 'general') {
      if (titleFamily !== targetFamily) continue
    }

    const isExplicitJunior = JUNIOR_POSITIVE_RE.test(job.title)
    const matchedSkill = skillTokens.find((tok) => haystack.includes(tok))

    // Require either an explicit junior/entry signal OR a direct skill + title family match
    if (!isExplicitJunior && !matchedSkill && targetFamily === 'general') {
      continue
    }

    let score = 0
    if (isExplicitJunior) score += 4
    if (titleFamily === targetFamily && targetFamily !== 'general') score += 3
    if (matchedSkill) score += 2
    if (/\b(worldwide|anywhere|global)\b/i.test(job.location)) score += 1

    const reasons: string[] = []
    if (targetFamily !== 'general') {
      reasons.push(`${FAMILY_LABELS[targetFamily]} title match`)
    }
    if (isExplicitJunior) {
      reasons.push('junior/entry level')
    }
    if (matchedSkill) {
      reasons.push(`mentions ${skill.trim()}`)
    }
    reasons.push('global remote')

    scored.push({
      score,
      item: {
        title: job.title,
        company: job.company,
        location: job.location,
        url: job.url,
        source: job.source,
        postedAt: job.postedAt,
        fitReason: `Fits: ${reasons.slice(0, 3).join(' · ')}`,
      },
    })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, MAX_RETURNED).map((s) => s.item)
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

async function fetchFromRemotive(): Promise<{
  source: 'Remotive'
  listings: RawJobListing[]
} | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://remotive.com/api/remote-jobs?limit=80',
    )) as {
      jobs?: Array<{
        title?: unknown
        company_name?: unknown
        candidate_required_location?: unknown
        publication_date?: unknown
        url?: unknown
        tags?: unknown
      }>
    }
    if (!Array.isArray(data?.jobs)) return null
    const parsed: RawJobListing[] = []
    for (const j of data.jobs) {
      const title = cleanText(j.title, 72)
      const company = cleanText(j.company_name, 48)
      const url = safeHttpsUrl(j.url)
      if (!title || !company || !url) continue
      const location = cleanText(j.candidate_required_location, 40) || 'Worldwide'
      const postedAt = cleanText(j.publication_date, 32) || undefined
      const tags = Array.isArray(j.tags)
        ? j.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
        : []
      parsed.push({ title, company, location, url, source: 'Remotive', postedAt, tags })
    }
    return parsed.length > 0 ? { source: 'Remotive', listings: parsed } : null
  } catch {
    return null
  }
}

async function fetchFromRemoteOK(): Promise<{
  source: 'RemoteOK'
  listings: RawJobListing[]
} | null> {
  try {
    const data = await fetchJsonWithTimeout('https://remoteok.com/api')
    if (!Array.isArray(data)) return null
    const parsed: RawJobListing[] = []
    for (const item of data.slice(1, 90)) {
      if (!item || typeof item !== 'object') continue
      const row = item as {
        position?: unknown
        company?: unknown
        location?: unknown
        date?: unknown
        url?: unknown
        apply_url?: unknown
        tags?: unknown
      }
      const title = cleanText(row.position, 72)
      const company = cleanText(row.company, 48)
      const url = safeHttpsUrl(row.url) || safeHttpsUrl(row.apply_url)
      if (!title || !company || !url) continue
      const location = cleanText(row.location, 40) || 'Worldwide'
      const postedAt = cleanText(row.date, 32) || undefined
      const tags = Array.isArray(row.tags)
        ? row.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
        : []
      parsed.push({ title, company, location, url, source: 'RemoteOK', postedAt, tags })
    }
    return parsed.length > 0 ? { source: 'RemoteOK', listings: parsed } : null
  } catch {
    return null
  }
}

function parseCachedPool(raw: unknown): RawJobListing[] {
  const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!Array.isArray(arr)) return []
  return arr.filter(
    (item): item is RawJobListing =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as RawJobListing).title === 'string' &&
      typeof (item as RawJobListing).company === 'string' &&
      typeof (item as RawJobListing).url === 'string',
  )
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  const reqUrl = new URL(req.url)
  const role = cleanText(reqUrl.searchParams.get('role'), 80)
  const dreamRole = cleanText(reqUrl.searchParams.get('dreamRole'), 80)
  const skill = cleanText(reqUrl.searchParams.get('skill'), 80)

  let cached: {
    source: string
    listings: RawJobListing[]
    fetchedAt: string
  } | null = null

  try {
    const { sql } = await getReadyDatabase()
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
      const listings = parseCachedPool(row.listings)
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
      const matched = filterForEdition(cached.listings, role, dreamRole, skill)
      return Response.json(
        {
          source: cached.source,
          cachedAt: cached.fetchedAt,
          listings: matched,
        },
        { status: 200, headers: { 'Cache-Control': 'public, max-age=300' } },
      )
    }
  }

  const [remotive, remoteOk] = await Promise.all([
    fetchFromRemotive(),
    fetchFromRemoteOK(),
  ])
  const mergedListings: RawJobListing[] = [
    ...(remotive?.listings ?? []),
    ...(remoteOk?.listings ?? []),
  ]
  const freshSource =
    remotive && remoteOk
      ? 'Remotive & RemoteOK'
      : remotive?.source ?? remoteOk?.source ?? null
  const fresh =
    freshSource && mergedListings.length > 0
      ? { source: freshSource, listings: mergedListings }
      : null

  if (fresh) {
    const nowIso = new Date().toISOString()
    try {
      const { sql } = await getReadyDatabase()
      const listingsJson = JSON.stringify(fresh.listings.slice(0, 140))
      await sql`
        INSERT INTO job_classifieds_cache (id, source, listings, fetched_at)
        VALUES (${CACHE_KEY}, ${fresh.source}, ${listingsJson}::jsonb, ${nowIso}::timestamptz)
        ON CONFLICT (id) DO UPDATE SET
          source = EXCLUDED.source,
          listings = EXCLUDED.listings,
          fetched_at = EXCLUDED.fetched_at
      `
    } catch {
      // Cache write failure should not prevent returning matched live listings
    }

    const matched = filterForEdition(fresh.listings, role, dreamRole, skill)
    return Response.json(
      {
        source: fresh.source,
        cachedAt: nowIso,
        listings: matched,
      },
      { status: 200, headers: { 'Cache-Control': 'public, max-age=300' } },
    )
  }

  if (cached) {
    const matched = filterForEdition(cached.listings, role, dreamRole, skill)
    return Response.json(
      {
        source: cached.source,
        cachedAt: cached.fetchedAt,
        cachedFallback: true,
        listings: matched,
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
