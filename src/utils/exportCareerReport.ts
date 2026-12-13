import type { CareerReport, WrappedEntry } from '../types/wrapped'
import { buildParallelStrategies } from './careerAnalytics'

export interface ExportCareerReportOptions {
  entry: WrappedEntry
  report: CareerReport
  slug: string
  editionBadge: string | null
  scanUrl: string
  qrDataUrl: string
  colophonText: string
  usedFallback?: boolean
}

function fmtPct(v: number | null): string {
  return v === null ? '—' : `${v}%`
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''

  for (const w of words) {
    const test = current ? `${current} ${w}` : w
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      if (current) lines.push(current)
      current = w
      if (lines.length >= maxLines - 1) break
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  return lines
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
): number {
  let cy = y
  for (const line of lines) {
    ctx.fillText(line, x, cy)
    cy += lineHeight
  }
  return cy
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Renders the 4-section Career Intelligence Supplement (X-Ray, Autopsy,
 * 2027 Prescription, Parallel Editions + Serial, QR & Colophon) onto a
 * high-resolution A4-proportioned broadsheet canvas and downloads as PNG.
 */
export async function exportCareerReportPng(
  opts: ExportCareerReportOptions,
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 1500)),
      ])
    } catch {
      // Proceed with available fonts
    }
  }

  const W = 2000
  const H = 2828
  const M = 90
  const innerW = W - M * 2

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  // Warm newsprint paper base + subtle grain flecks
  ctx.fillStyle = '#e6e4df'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(21,21,21,0.035)'
  for (let i = 0; i < 6500; i++) {
    const gx = (i * 7919) % W
    const gy = (i * 104729) % H
    ctx.fillRect(gx, gy, 2, 2)
  }

  const ink = '#151515'
  const mutedInk = 'rgba(21,21,21,0.75)'
  const rule = (y: number, h = 2, x1 = M, x2 = W - M) => {
    ctx.fillStyle = ink
    ctx.fillRect(x1, y, x2 - x1, h)
  }

  // Corner registration marks
  ctx.strokeStyle = ink
  ctx.lineWidth = 2
  for (const [cx, cy] of [
    [42, 42],
    [W - 42, 42],
    [42, H - 42],
    [W - 42, H - 42],
  ]) {
    ctx.beginPath()
    ctx.moveTo(cx - 14, cy)
    ctx.lineTo(cx + 14, cy)
    ctx.moveTo(cx, cy - 14)
    ctx.lineTo(cx, cy + 14)
    ctx.stroke()
  }

  // Masthead
  rule(78, 2)
  ctx.fillStyle = ink
  ctx.font = '400 26px "Old Standard TT", Georgia, serif'
  ctx.textAlign = 'left'
  ctx.fillText('LAHORE, DECEMBER 2026', M, 112)
  ctx.textAlign = 'center'
  ctx.fillText('CAREER INTELLIGENCE SUPPLEMENT', W / 2, 112)
  ctx.textAlign = 'right'
  ctx.fillText(
    (opts.editionBadge ?? 'YEAR-END EDITION').toUpperCase(),
    W - M,
    112,
  )
  rule(126, 2)

  ctx.textAlign = 'center'
  ctx.font = '400 108px UnifrakturMaguntia, Georgia, serif'
  ctx.fillText('The Rozgar Times', W / 2, 232)
  rule(254, 6)
  rule(266, 2)

  // Reader byline
  ctx.font = '700 32px "Old Standard TT", Georgia, serif'
  const byline = [
    opts.entry.display_name,
    opts.entry.role || null,
    opts.entry.dream_role ? `Target: ${opts.entry.dream_role}` : null,
    opts.entry.top_skill ? `Skill: ${opts.entry.top_skill}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ')
  ctx.fillText(byline, W / 2, 306, innerW)
  rule(324, 2)

  const { analytics } = opts.report

  // SECTION I: CAREER X-RAY (2 columns)
  let y = 368
  ctx.textAlign = 'left'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText('I. CAREER X-RAY — OBSERVED FACTS & LABELLED INTERPRETATION', M, y)
  y += 18
  rule(y, 2)
  y += 38

  const colGap = 54
  const colW = (innerW - colGap) / 2
  const leftX = M
  const rightX = M + colW + colGap

  const bestMonthText = analytics.bestMonthByReturn
    ? analytics.bestMonthByReturn.source === 'monthly_data'
      ? `${analytics.bestMonthByReturn.month} (${analytics.bestMonthByReturn.returnRatePct}%)`
      : `${analytics.bestMonthByReturn.month} (marked)`
    : 'Not specified'
  const slowMonthText = analytics.slowestMonth
    ? analytics.slowestMonth.source === 'monthly_data'
      ? `${analytics.slowestMonth.month} (${analytics.slowestMonth.interviews}/${analytics.slowestMonth.applications})`
      : `${analytics.slowestMonth.month} (marked)`
    : 'Not specified'

  const factRows: Array<[string, string]> = [
    ['Applications sent', analytics.applications.toLocaleString()],
    [
      'Observed response rate',
      `${fmtPct(analytics.responseRatePct)} (${analytics.responseCount})`,
    ],
    [
      'Interview rate',
      `${fmtPct(analytics.interviewRatePct)} (${analytics.interviews})`,
    ],
    [
      'Offer rate (of interviews)',
      `${fmtPct(analytics.offerRatePct)} (${analytics.offers})`,
    ],
    ['Silence rate', `${fmtPct(analytics.silenceRatePct)} (${analytics.noResponseCount})`],
    ['Best month by return', bestMonthText],
    ['Slowest month', slowMonthText],
  ]

  let ly = y
  for (const [k, v] of factRows) {
    ctx.font = '400 25px "Old Standard TT", Georgia, serif'
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.fillText(k, leftX, ly)
    ctx.font = '700 25px "Old Standard TT", Georgia, serif'
    ctx.textAlign = 'right'
    ctx.fillText(v, leftX + colW, ly)
    rule(ly + 11, 1, leftX, leftX + colW)
    ly += 44
  }

  // Vertical divider
  ctx.fillStyle = 'rgba(21,21,21,0.35)'
  ctx.fillRect(M + colW + colGap / 2, y - 24, 2, 340)

  let ry = y
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  ctx.font = '700 18px "JetBrains Mono", monospace'
  const interpTag =
    opts.usedFallback || !opts.report.validatedByModel
      ? 'INTERPRETATION (COMPUTED DATA)'
      : 'AI INTERPRETATION (EVIDENCE-VALIDATED · GPT-5.4-MINI)'
  ctx.fillText(interpTag, rightX, ry)
  ry += 32
  ctx.font = '400 25px "Old Standard TT", Georgia, serif'
  ry = drawLines(
    ctx,
    wrapText(ctx, opts.report.xrayInterpretation, colW, 4),
    rightX,
    ry,
    34,
  )
  ctx.fillStyle = mutedInk
  ctx.font = '400 17px "JetBrains Mono", monospace'
  ry = drawLines(
    ctx,
    wrapText(ctx, opts.report.xrayEvidence, colW, 2),
    rightX,
    ry + 4,
    24,
  )

  ry += 18
  ctx.fillStyle = ink
  ctx.font = '700 18px "JetBrains Mono", monospace'
  ctx.fillText('ROLE & SKILL ALIGNMENT (ENTERED FIELDS ONLY)', rightX, ry)
  ry += 30
  ctx.font = '400 24px "Old Standard TT", Georgia, serif'
  ry = drawLines(
    ctx,
    wrapText(ctx, opts.report.skillGapNote, colW, 3),
    rightX,
    ry,
    32,
  )
  ctx.fillStyle = mutedInk
  ctx.font = '400 17px "JetBrains Mono", monospace'
  ry = drawLines(
    ctx,
    wrapText(ctx, opts.report.skillGapEvidence, colW, 2),
    rightX,
    ry + 4,
    24,
  )

  // SECTION II: APPLICATION AUTOPSY
  y = Math.max(ly, ry) + 42
  rule(y, 3)
  y += 42
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText(
    'II. APPLICATION AUTOPSY — OBSERVED FUNNEL & NON-BLAMING HYPOTHESIS',
    M,
    y,
  )
  y += 18
  rule(y, 2)
  y += 40

  const funnelData = [
    ['Applications dispatched', analytics.applications, analytics.applications > 0 ? 100 : 0],
    ['Logged responses', analytics.responseCount, analytics.responseRatePct ?? 0],
    ['Live interviews reached', analytics.interviews, analytics.interviewRatePct ?? 0],
    ['Offers closed', analytics.offers, analytics.offerPerAppPct ?? 0],
  ] as const

  const appsDen = Math.max(1, analytics.applications)
  let ayL = y
  for (const [label, count, pct] of funnelData) {
    ctx.fillStyle = ink
    ctx.font = '400 24px "Old Standard TT", Georgia, serif'
    ctx.textAlign = 'left'
    ctx.fillText(label, leftX, ayL)
    ctx.font = '700 24px "Old Standard TT", Georgia, serif'
    ctx.textAlign = 'right'
    ctx.fillText(`${count.toLocaleString()} (${pct}%)`, leftX + colW, ayL)
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.strokeRect(leftX, ayL + 10, colW, 16)
    const barW =
      analytics.applications > 0
        ? Math.max(count > 0 ? 18 : 0, Math.min(colW, (count / appsDen) * colW))
        : 0
    ctx.fillStyle = ink
    ctx.fillRect(leftX, ayL + 10, barW, 16)
    ayL += 58
  }

  ctx.fillStyle = 'rgba(21,21,21,0.35)'
  ctx.fillRect(M + colW + colGap / 2, y - 24, 2, 240)

  let ayR = y
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  ctx.font = '700 18px "JetBrains Mono", monospace'
  ctx.fillText('PRIMARY CAUSE HYPOTHESIS (INTERPRETATION)', rightX, ayR)
  ayR += 32
  ctx.font = '400 25px "Old Standard TT", Georgia, serif'
  ayR = drawLines(
    ctx,
    wrapText(ctx, opts.report.autopsyHypothesis, colW, 4),
    rightX,
    ayR,
    34,
  )
  ctx.fillStyle = mutedInk
  ctx.font = '400 17px "JetBrains Mono", monospace'
  ayR = drawLines(
    ctx,
    wrapText(ctx, opts.report.autopsyEvidence, colW, 3),
    rightX,
    ayR + 8,
    24,
  )

  // SECTION III: 2027 CAREER PRESCRIPTION (3 columns)
  y = Math.max(ayL, ayR) + 34
  rule(y, 3)
  y += 42
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText(
    'III. 2027 CAREER PRESCRIPTION — THREE EVIDENCE-TIED MOVES',
    M,
    y,
  )
  y += 18
  rule(y, 2)
  y += 38

  const triGap = 40
  const triW = (innerW - triGap * 2) / 3
  let maxPresY = y
  opts.report.prescriptions.slice(0, 3).forEach((item, idx) => {
    const cx = M + idx * (triW + triGap)
    if (idx > 0) {
      ctx.fillStyle = 'rgba(21,21,21,0.35)'
      ctx.fillRect(cx - triGap / 2, y - 22, 2, 260)
    }
    let cy = y
    ctx.fillStyle = ink
    ctx.font = '700 18px "JetBrains Mono", monospace'
    ctx.fillText(`MOVE 0${idx + 1} · ${item.title.toUpperCase()}`, cx, cy, triW)
    rule(cy + 10, 1, cx, cx + triW)
    cy += 38
    ctx.font = '400 24px "Old Standard TT", Georgia, serif'
    cy = drawLines(ctx, wrapText(ctx, item.action, triW, 5), cx, cy, 32)
    ctx.fillStyle = mutedInk
    ctx.font = '400 16px "JetBrains Mono", monospace'
    cy = drawLines(
      ctx,
      wrapText(ctx, item.evidenceMetric, triW, 3),
      cx,
      cy + 6,
      22,
    )
    if (cy > maxPresY) maxPresY = cy
  })

  // SECTION IV: PARALLEL EDITIONS (3 alternate front-page columns)
  y = maxPresY + 34
  rule(y, 3)
  y += 42
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText(
    'IV. PARALLEL EDITIONS — REALITY VS ILLUSTRATIVE SIMULATION RANGES (NOT PREDICTIONS)',
    M,
    y,
  )
  y += 18
  rule(y, 2)
  y += 38

  const strategies = buildParallelStrategies(
    analytics,
    opts.entry.dream_role,
    opts.entry.top_skill,
  )
  let maxParY = y
  strategies.forEach((strat, idx) => {
    const cx = M + idx * (triW + triGap)
    if (idx > 0) {
      ctx.fillStyle = 'rgba(21,21,21,0.35)'
      ctx.fillRect(cx - triGap / 2, y - 22, 2, 340)
    }
    let cy = y
    ctx.fillStyle = ink
    ctx.font = '400 32px UnifrakturMaguntia, Georgia, serif'
    ctx.fillText('The Rozgar Times', cx, cy, triW)
    cy += 24
    ctx.font = '700 15px "JetBrains Mono", monospace'
    ctx.fillStyle = mutedInk
    ctx.fillText(strat.kicker.toUpperCase(), cx, cy, triW)
    rule(cy + 10, 3, cx, cx + triW)
    cy += 38
    ctx.fillStyle = ink
    ctx.font = '700 26px "Old Standard TT", Georgia, serif'
    cy = drawLines(ctx, wrapText(ctx, strat.headline, triW, 2), cx, cy, 30)
    cy += 6
    ctx.font = '700 22px "Old Standard TT", Georgia, serif'
    cy = drawLines(ctx, wrapText(ctx, strat.volumeLabel, triW, 2), cx, cy, 28)
    cy = drawLines(
      ctx,
      wrapText(ctx, strat.projectedInterviewsRange, triW, 2),
      cx,
      cy + 4,
      28,
    )
    cy = drawLines(
      ctx,
      wrapText(ctx, strat.projectedOffersRange, triW, 2),
      cx,
      cy + 4,
      28,
    )
    ctx.fillStyle = mutedInk
    ctx.font = '400 15px "JetBrains Mono", monospace'
    cy = drawLines(
      ctx,
      wrapText(ctx, `Assumptions: ${strat.assumptions}`, triW, 4),
      cx,
      cy + 8,
      21,
    )
    if (cy > maxParY) maxParY = cy
  })

  // FOOTER: QR + Share Link + Serial + Colophon
  const footerY = Math.max(maxParY + 34, H - 270)
  rule(footerY, 4)
  const qrImg = await loadImage(opts.qrDataUrl)
  const qrSize = 156
  if (qrImg) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(M, footerY + 26, qrSize + 14, qrSize + 14)
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.strokeRect(M, footerY + 26, qrSize + 14, qrSize + 14)
    ctx.drawImage(qrImg, M + 7, footerY + 33, qrSize, qrSize)
  }

  const textX = qrImg ? M + qrSize + 44 : M
  ctx.fillStyle = ink
  ctx.textAlign = 'left'
  ctx.font = '700 22px "JetBrains Mono", monospace'
  ctx.fillText(
    `${opts.editionBadge ?? 'Year-end edition'}  ·  ${opts.scanUrl}`,
    textX,
    footerY + 68,
    W - M - textX,
  )
  ctx.font = '400 24px "Old Standard TT", Georgia, serif'
  ctx.fillText(
    'Observed metrics computed deterministically before AI. Simulations are illustrative ranges, not predictions.',
    textX,
    footerY + 114,
    W - M - textX,
  )
  ctx.fillStyle = mutedInk
  ctx.font = '400 18px "JetBrains Mono", monospace'
  ctx.fillText(opts.colophonText, textX, footerY + 158, W - M - textX)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('PNG encoding failed')

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rozgar-times-career-report-${opts.slug}.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
