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
  const byline = escapeXml(
    [data.displayName, data.role]
      .filter(Boolean)
      .join(' · ')
      .toUpperCase()
      .slice(0, 56),
  )

  const hasMetrics =
    data.applications !== null &&
    data.interviews !== null &&
    data.offers !== null

  const metricsMarkup = hasMetrics
    ? `
      <line x1="72" y1="398" x2="1128" y2="398" stroke="#151515" stroke-width="2" />
      <text x="72" y="476" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="64" font-weight="700">${escapeXml(String(data.applications))}</text>
      <text x="72" y="506" fill="#151515" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.applications ?? 0, 'APPLICATION', 'APPLICATIONS'))}</text>

      <text x="430" y="476" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="64" font-weight="700">${escapeXml(String(data.interviews))}</text>
      <text x="430" y="506" fill="#151515" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.interviews ?? 0, 'INTERVIEW', 'INTERVIEWS'))}</text>

      <text x="780" y="476" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="64" font-weight="700">${escapeXml(String(data.offers))}</text>
      <text x="780" y="506" fill="#151515" font-family="'Courier New', monospace" font-size="16" font-weight="700" letter-spacing="2.4">${escapeXml(plural(data.offers ?? 0, 'OFFER', 'OFFERS'))}</text>
    `
    : `
      <line x1="72" y1="398" x2="1128" y2="398" stroke="#151515" stroke-width="2" />
      <text x="72" y="468" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="28" font-style="italic">Sixty seconds. Your applications, rejections, comebacks,</text>
      <text x="72" y="508" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="28" font-style="italic">and the letter your future self owes you.</text>
    `

  const marks = [
    [24, 24],
    [1176, 24],
    [24, 606],
    [1176, 606],
  ]
    .map(
      ([x, y]) =>
        `<path d="M${x - 12} ${y}h24M${x} ${y - 12}v24" stroke="#151515" stroke-width="1.5" fill="none"/><circle cx="${x}" cy="${y}" r="6" stroke="#151515" stroke-width="1.5" fill="none"/>`,
    )
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="The Rozgar Times 2026">
  <rect width="1200" height="630" fill="#e6e4df" />
  <rect x="44" y="40" width="1112" height="550" fill="none" stroke="#151515" stroke-width="3" />
  <rect x="52" y="48" width="1096" height="534" fill="none" stroke="#151515" stroke-width="1" />
  ${marks}

  <text x="600" y="122" text-anchor="middle" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="700" letter-spacing="2">The Rozgar Times</text>
  <line x1="72" y1="142" x2="1128" y2="142" stroke="#151515" stroke-width="4" />
  <line x1="72" y1="149" x2="1128" y2="149" stroke="#151515" stroke-width="1" />
  <text x="600" y="176" text-anchor="middle" fill="#151515" font-family="'Courier New', monospace" font-size="15" font-weight="700" letter-spacing="2.4">LAHORE, DECEMBER 2026 · YEAR-END EDITION</text>
  <line x1="72" y1="190" x2="1128" y2="190" stroke="#151515" stroke-width="1.5" />

  <text x="72" y="242" fill="#151515" font-family="'Courier New', monospace" font-size="18" font-weight="700" letter-spacing="2.2">${byline}</text>
  <text x="72" y="336" fill="#151515" font-family="Georgia, 'Times New Roman', serif" font-size="72" font-weight="700">${persona}</text>

  ${metricsMarkup}

  <line x1="72" y1="538" x2="1128" y2="538" stroke="#151515" stroke-width="1" />
  <text x="72" y="566" fill="#151515" font-family="'Courier New', monospace" font-size="15" font-weight="700" letter-spacing="2.4">THE ROZGAR TIMES · 2026</text>
  <text x="1128" y="566" text-anchor="end" fill="#151515" font-family="'Courier New', monospace" font-size="15" font-weight="700" letter-spacing="2">YOUR YEAR IN JOB HUNT, WRAPPED</text>
</svg>`
}

const GENERIC_POSTER: PosterData = {
  persona: 'YOUR YEAR WRAPPED',
  displayName: 'THE ROZGAR TIMES',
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
