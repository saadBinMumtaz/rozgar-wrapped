import { getDatabase } from '@netlify/database'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function plural(count: number, singular: string, pluralWord: string): string {
  return count === 1 ? singular : pluralWord
}

interface PosterData {
  persona: string
  displayName: string
  role: string
  applications: number | null
  interviews: number | null
  offers: number | null
}

function renderSvgPoster(data: PosterData): string {
  const persona = escapeXml(data.persona.toUpperCase().slice(0, 38))
  const subtitle = escapeXml(
    [data.displayName, data.role].filter(Boolean).join(' · ').toUpperCase().slice(0, 56),
  )

  const hasMetrics =
    data.applications !== null &&
    data.interviews !== null &&
    data.offers !== null

  const metricsMarkup = hasMetrics
    ? `
      <line x1="72" y1="398" x2="1128" y2="398" stroke="#F4F1EA" stroke-opacity="0.22" stroke-width="1.5" />
      <text x="72" y="476" fill="#F4F1EA" font-family="Impact, 'Arial Narrow', sans-serif" font-size="68" letter-spacing="1">${escapeXml(String(data.applications))}</text>
      <text x="72" y="506" fill="#C6F24E" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.applications ?? 0, 'APPLICATION', 'APPLICATIONS'))}</text>

      <text x="430" y="476" fill="#F4F1EA" font-family="Impact, 'Arial Narrow', sans-serif" font-size="68" letter-spacing="1">${escapeXml(String(data.interviews))}</text>
      <text x="430" y="506" fill="#C6F24E" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.interviews ?? 0, 'INTERVIEW', 'INTERVIEWS'))}</text>

      <text x="780" y="476" fill="#F4F1EA" font-family="Impact, 'Arial Narrow', sans-serif" font-size="68" letter-spacing="1">${escapeXml(String(data.offers))}</text>
      <text x="780" y="506" fill="#C6F24E" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.offers ?? 0, 'OFFER', 'OFFERS'))}</text>
    `
    : `
      <line x1="72" y1="398" x2="1128" y2="398" stroke="#F4F1EA" stroke-opacity="0.22" stroke-width="1.5" />
      <text x="72" y="468" fill="#F4F1EA" font-family="system-ui, -apple-system, sans-serif" font-size="28">Sixty seconds. Your applications, rejections, comebacks,</text>
      <text x="72" y="508" fill="#F4F1EA" font-family="system-ui, -apple-system, sans-serif" font-size="28">and the letter your future self owes you.</text>
    `

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="Rozgar Wrapped 2026">
  <defs>
    <radialGradient id="violetGlow" cx="85%" cy="15%" r="55%">
      <stop offset="0%" stop-color="#AD8AFF" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#0A0A0F" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="limeGlow" cx="15%" cy="90%" r="50%">
      <stop offset="0%" stop-color="#C6F24E" stop-opacity="0.14" />
      <stop offset="100%" stop-color="#0A0A0F" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="#0A0A0F" />
  <rect width="1200" height="630" fill="url(#violetGlow)" />
  <rect width="1200" height="630" fill="url(#limeGlow)" />

  <rect x="28" y="28" width="1144" height="574" rx="24" fill="none" stroke="#F4F1EA" stroke-opacity="0.2" stroke-width="1.5" />

  <text x="860" y="340" fill="none" stroke="#F4F1EA" stroke-opacity="0.07" stroke-width="2" font-family="Impact, 'Arial Narrow', sans-serif" font-size="220">2026</text>

  <text x="72" y="92" fill="#AD8AFF" font-family="'Courier New', monospace" font-size="18" font-weight="700" letter-spacing="3">ROZGAR WRAPPED 2026</text>
  <rect x="1034" y="68" width="94" height="34" rx="17" fill="#C6F24E" />
  <text x="1081" y="91" text-anchor="middle" fill="#0A0A0F" font-family="'Courier New', monospace" font-size="15" font-weight="700" letter-spacing="2">2026</text>

  <text x="72" y="182" fill="#F4F1EA" font-family="'Courier New', monospace" font-size="20" font-weight="700" letter-spacing="2.4">${subtitle}</text>
  <text x="72" y="302" fill="#C6F24E" font-family="Impact, 'Arial Narrow', sans-serif" font-size="96" letter-spacing="1.5">${persona}</text>

  ${metricsMarkup}

  <text x="72" y="568" fill="#F4F1EA" fill-opacity="0.82" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.6">ROZGAR WRAPPED 2026</text>
  <text x="1128" y="568" text-anchor="end" fill="#AD8AFF" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.2">YOUR YEAR IN JOB HUNT, WRAPPED</text>
</svg>`
}

const GENERIC_POSTER: PosterData = {
  persona: 'YOUR YEAR WRAPPED',
  displayName: 'ROZGAR WRAPPED',
  role: 'JOB HUNT YEAR IN REVIEW',
  applications: null,
  interviews: null,
  offers: null,
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 })
  }

  let slug = ''
  try {
    const url = new URL(req.url)
    slug = (url.searchParams.get('slug') ?? '').trim().toLowerCase()
  } catch {
    slug = ''
  }

  let posterData: PosterData = GENERIC_POSTER

  if (slug && /^[a-z0-9-]{1,32}$/.test(slug)) {
    try {
      const { sql } = getDatabase()
      const rows = await sql`
        SELECT
          display_name,
          role,
          persona,
          applications,
          interviews,
          offers
        FROM wrapped_entries
        WHERE slug = ${slug}
        LIMIT 1
      `

      const row = rows[0] as
        | {
            display_name?: string
            role?: string | null
            persona?: string
            applications?: number
            interviews?: number
            offers?: number
          }
        | undefined

      if (row && row.persona) {
        posterData = {
          persona: row.persona,
          displayName: row.display_name ?? 'Job Seeker',
          role: row.role ?? '',
          applications: Number(row.applications ?? 0),
          interviews: Number(row.interviews ?? 0),
          offers: Number(row.offers ?? 0),
        }
      }
    } catch {
      posterData = GENERIC_POSTER
    }
  }

  const svg = renderSvgPoster(posterData)

  return new Response(req.method === 'HEAD' ? null : svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
