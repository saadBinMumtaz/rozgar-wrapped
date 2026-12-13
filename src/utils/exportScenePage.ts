import type {
  CareerReport,
  WrappedEntry,
  WrappedNarrative,
} from '../types/wrapped'
import { buildParallelStrategies } from './careerAnalytics'

export interface ExportScenePageOptions {
  sceneId: number
  sceneNumber: number
  totalScenes: number
  entry: WrappedEntry
  narrative: WrappedNarrative
  report: CareerReport
  slug: string
  editionBadge: string | null
  scanUrl: string
  qrDataUrl: string
  colophonText: string
  usedFallback?: boolean
}

const SCENE_TITLES: Record<number, string> = {
  0: 'Front-Page Headline',
  1: 'Editorial Persona',
  2: 'Year in Totals',
  3: 'Key Month Ledger I',
  4: 'Key Month Ledger II',
  5: 'Market Report',
  6: 'Letter From 2027',
  7: 'Classified Notice & Stamp',
  8: 'Final Classified Sheet',
  10: 'Career X-Ray',
  11: 'Application Autopsy',
  12: '2027 Career Prescription',
  13: 'Parallel Editions',
}

function fmtPct(v: number | null): string {
  return v === null ? '—' : `${v}%`
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test
    } else {
      if (cur) lines.push(cur)
      cur = w
      if (lines.length >= maxLines - 1) break
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  return lines
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lh: number,
): number {
  let cy = y
  for (const line of lines) {
    ctx.fillText(line, x, cy)
    cy += lh
  }
  return cy
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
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
 * Exports the currently active film scene in its complete, settled state as a
 * newspaper broadsheet PNG with serial, scene label, QR code, and colophon.
 */
export async function exportScenePagePng(
  opts: ExportScenePageOptions,
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 1400)),
      ])
    } catch {
      // Proceed with available fonts
    }
  }

  const W = 1600
  const H = 1200
  const M = 74
  const innerW = W - M * 2
  const ink = '#151515'
  const muted = 'rgba(21,21,21,0.75)'
  const red = '#c4161c'

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  // Paper surface + subtle newsprint grain
  ctx.fillStyle = '#e6e4df'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(21,21,21,0.035)'
  for (let i = 0; i < 3600; i++) {
    ctx.fillRect((i * 7919) % W, (i * 104729) % H, 2, 2)
  }

  const rule = (y: number, h = 2, x1 = M, x2 = W - M) => {
    ctx.fillStyle = ink
    ctx.fillRect(x1, y, x2 - x1, h)
  }

  const sceneTitle = SCENE_TITLES[opts.sceneId] ?? 'Edition Page'
  const sceneLabel = `PAGE ${String(opts.sceneNumber).padStart(2, '0')} OF ${String(opts.totalScenes).padStart(2, '0')} · ${sceneTitle.toUpperCase()}`
  const serialLabel = (opts.editionBadge ?? 'YEAR-END EDITION').toUpperCase()

  // Header
  rule(54, 2)
  ctx.fillStyle = ink
  ctx.font = '700 18px "JetBrains Mono", monospace'
  ctx.textAlign = 'left'
  ctx.fillText(sceneLabel, M, 84)
  ctx.textAlign = 'right'
  ctx.fillText(serialLabel, W - M, 84)
  rule(98, 2)

  ctx.textAlign = 'center'
  ctx.font = '400 72px UnifrakturMaguntia, Georgia, serif'
  ctx.fillText('The Rozgar Times', W / 2, 174)
  rule(192, 5)
  rule(202, 2)

  const { entry, narrative, report } = opts
  const { analytics } = report
  const isHired = entry.offers > 0
  let y = 258

  ctx.textAlign = 'left'
  ctx.fillStyle = ink

  if (opts.sceneId === 0 || opts.sceneId === 1 || opts.sceneId === 2) {
    // Headline / Persona / Totals settled page
    ctx.textAlign = 'center'
    ctx.font = '700 22px "JetBrains Mono", monospace'
    ctx.fillText(
      `${entry.display_name.toUpperCase()}${entry.role ? ` · ${entry.role.toUpperCase()}` : ''}`,
      W / 2,
      y,
      innerW,
    )
    y += 72
    ctx.font = '700 68px "Old Standard TT", Georgia, serif'
    const headline =
      opts.sceneId === 0
        ? `${entry.applications.toLocaleString()} ${entry.applications === 1 ? 'Application' : 'Applications'} Sent in 2026.`
        : opts.sceneId === 1
          ? narrative.persona
          : `${entry.interviews} ${entry.interviews === 1 ? 'Interview' : 'Interviews'} · ${entry.offers} ${entry.offers === 1 ? 'Offer' : 'Offers'}`
    ctx.fillText(headline, W / 2, y, innerW)
    y += 58
    ctx.font = '400 32px "Old Standard TT", Georgia, serif'
    const bodyText =
      opts.sceneId === 0
        ? narrative.numbersLine
        : opts.sceneId === 1
          ? narrative.personaLine
          : `${narrative.numbersLine} ${narrative.ratioLine}`
    y = drawLines(ctx, wrapLines(ctx, bodyText, innerW - 120, 4), W / 2, y, 44)
    if (narrative.urduLine) {
      y += 28
      ctx.font = '400 34px "Old Standard TT", Georgia, serif'
      ctx.fillText(narrative.urduLine, W / 2, y, innerW - 80)
    }
    y += 64
    rule(y, 2, M + 120, W - M - 120)
    y += 52
    ctx.font = '700 22px "JetBrains Mono", monospace'
    ctx.fillText(
      `APPS: ${entry.applications}   ·   INTERVIEWS: ${entry.interviews}   ·   REJECTIONS: ${entry.rejections}   ·   OFFERS: ${entry.offers}`,
      W / 2,
      y,
      innerW,
    )
  } else if (opts.sceneId === 3 || opts.sceneId === 4) {
    // Key Month Ledger settled page
    ctx.textAlign = 'center'
    const isPeak = opts.sceneId === 4
    const monthName = isPeak
      ? entry.peak_month || analytics.bestMonthByReturn?.month || 'Peak Month'
      : entry.hardest_month || analytics.slowestMonth?.month || 'Hardest Month'
    ctx.font = '700 22px "JetBrains Mono", monospace'
    ctx.fillText(
      isPeak ? 'PEAK MONTH ON RECORD' : 'HARDEST MONTH ON RECORD',
      W / 2,
      y,
    )
    y += 84
    ctx.font = '700 84px "Old Standard TT", Georgia, serif'
    ctx.fillText(monthName, W / 2, y, innerW)
    y += 72
    ctx.font = '400 32px "Old Standard TT", Georgia, serif'
    y = drawLines(
      ctx,
      wrapLines(ctx, narrative.peakLine, innerW - 140, 4),
      W / 2,
      y,
      46,
    )
    y += 30
    ctx.fillStyle = muted
    ctx.font = '400 22px "JetBrains Mono", monospace'
    ctx.fillText(analytics.monthlyTrendDetail, W / 2, y, innerW - 80)
  } else if (opts.sceneId === 5) {
    // Market Report settled chart
    ctx.font = '700 28px "Old Standard TT", Georgia, serif'
    ctx.fillText('Market Report — Observed 2026 Ledger', M, y)
    y += 42
    const rows: Array<[string, number]> = [
      ['Applications sent', analytics.applications],
      ['Responses logged', analytics.responseCount],
      ['Interviews reached', analytics.interviews],
      ['Rejections logged', analytics.rejections],
      ['Offers closed', analytics.offers],
    ]
    const maxVal = Math.max(1, ...rows.map((r) => r[1]))
    for (const [label, val] of rows) {
      ctx.fillStyle = ink
      ctx.font = '400 26px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'left'
      ctx.fillText(label, M, y)
      ctx.font = '700 26px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'right'
      ctx.fillText(val.toLocaleString(), W - M, y)
      ctx.strokeStyle = ink
      ctx.lineWidth = 2
      ctx.strokeRect(M, y + 12, innerW, 20)
      const bw = val > 0 ? Math.max(16, (val / maxVal) * innerW) : 0
      ctx.fillStyle = ink
      ctx.fillRect(M, y + 12, bw, 20)
      y += 74
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = muted
    ctx.font = '400 20px "JetBrains Mono", monospace'
    drawLines(
      ctx,
      wrapLines(ctx, analytics.monthlyTrendDetail, innerW, 2),
      M,
      y + 12,
      28,
    )
  } else if (opts.sceneId === 6) {
    // Letter from 2027 settled page
    ctx.font = '700 22px "JetBrains Mono", monospace'
    ctx.fillText('CORRESPONDENCE FROM YOUR 2027 DESK', M, y)
    y += 58
    ctx.font = 'italic 34px "Old Standard TT", Georgia, serif'
    y = drawLines(ctx, wrapLines(ctx, narrative.letter, innerW, 10), M, y, 50)
    y += 28
    rule(y, 1)
    y += 42
    ctx.font = '700 22px "JetBrains Mono", monospace'
    ctx.fillText('Q1 2027 NEXT MOVE', M, y)
    y += 38
    ctx.font = '400 28px "Old Standard TT", Georgia, serif'
    drawLines(ctx, wrapLines(ctx, narrative.nextMove, innerW, 3), M, y, 38)
  } else if (opts.sceneId === 7 || opts.sceneId === 8) {
    // Classified Notice + Red Stamp
    ctx.strokeStyle = ink
    ctx.lineWidth = 3
    ctx.setLineDash([12, 8])
    ctx.strokeRect(M + 60, y, innerW - 120, 480)
    ctx.setLineDash([])

    const firstName = entry.display_name.trim().split(/\s+/)[0] || 'Candidate'
    ctx.font = '400 72px "Reenie Beanie", Georgia, serif'
    ctx.fillText(
      isHired ? 'OFFER SECURED IN 2026' : 'WANTED: an employer',
      M + 110,
      y + 120,
    )
    ctx.fillText(
      isHired ? 'Persistence paid off.' : 'ready to take a chance.',
      M + 110,
      y + 220,
    )
    ctx.fillText(
      isHired ? `Onward, ${firstName}.` : `Apply to ${firstName}.`,
      M + 150,
      y + 320,
    )

    // Red stamp clear of text
    ctx.save()
    ctx.translate(W - M - 260, y + 360)
    ctx.rotate(-0.16)
    ctx.strokeStyle = red
    ctx.lineWidth = 5
    ctx.strokeRect(-165, -42, 330, 84)
    ctx.lineWidth = 2
    ctx.strokeRect(-157, -34, 314, 68)
    ctx.fillStyle = red
    ctx.textAlign = 'center'
    ctx.font = '700 28px "Old Standard TT", Georgia, serif'
    ctx.fillText(isHired ? 'OFFER LANDED' : 'AVAILABLE FOR HIRE', 0, 10)
    ctx.restore()
  } else if (opts.sceneId === 10) {
    // Career X-Ray settled page
    const colGap = 48
    const colW = (innerW - colGap) / 2
    const rows: Array<[string, string]> = [
      ['Applications sent', analytics.applications.toLocaleString()],
      ['Observed response rate', `${fmtPct(analytics.responseRatePct)} (${analytics.responseCount})`],
      ['Interview rate', `${fmtPct(analytics.interviewRatePct)} (${analytics.interviews})`],
      ['Offer rate (of interviews)', `${fmtPct(analytics.offerRatePct)} (${analytics.offers})`],
      ['Silence rate', `${fmtPct(analytics.silenceRatePct)} (${analytics.noResponseCount})`],
    ]
    let ly = y
    ctx.font = '700 20px "JetBrains Mono", monospace'
    ctx.fillText('I. OBSERVED FACTS', M, ly)
    ly += 42
    for (const [k, v] of rows) {
      ctx.font = '400 26px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'left'
      ctx.fillText(k, M, ly)
      ctx.font = '700 26px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'right'
      ctx.fillText(v, M + colW, ly)
      rule(ly + 12, 1, M, M + colW)
      ly += 56
    }
    let ry = y
    const rx = M + colW + colGap
    ctx.textAlign = 'left'
    ctx.font = '700 20px "JetBrains Mono", monospace'
    ctx.fillText('II. LABELLED INTERPRETATION', rx, ry)
    ry += 38
    ctx.font = '400 26px "Old Standard TT", Georgia, serif'
    ry = drawLines(ctx, wrapLines(ctx, report.xrayInterpretation, colW, 5), rx, ry, 36)
    ctx.fillStyle = muted
    ctx.font = '400 18px "JetBrains Mono", monospace'
    ry = drawLines(ctx, wrapLines(ctx, report.xrayEvidence, colW, 3), rx, ry + 8, 26)
    ry += 26
    ctx.fillStyle = ink
    ctx.font = '700 20px "JetBrains Mono", monospace'
    ctx.fillText('III. ROLE & SKILL ALIGNMENT', rx, ry)
    ry += 36
    ctx.font = '400 25px "Old Standard TT", Georgia, serif'
    ry = drawLines(ctx, wrapLines(ctx, report.skillGapNote, colW, 4), rx, ry, 34)
    ctx.fillStyle = muted
    ctx.font = '400 18px "JetBrains Mono", monospace'
    drawLines(ctx, wrapLines(ctx, report.skillGapEvidence, colW, 2), rx, ry + 6, 26)
  } else if (opts.sceneId === 11) {
    // Application Autopsy settled page
    const colGap = 48
    const colW = (innerW - colGap) / 2
    const rx = M + colW + colGap
    const funnelRows: Array<[string, number, number]> = [
      ['Applications dispatched', analytics.applications, analytics.applications > 0 ? 100 : 0],
      ['Logged responses', analytics.responseCount, analytics.responseRatePct ?? 0],
      ['Live interviews', analytics.interviews, analytics.interviewRatePct ?? 0],
      ['Offers closed', analytics.offers, analytics.offerPerAppPct ?? 0],
    ]
    const den = Math.max(1, analytics.applications)
    let ly = y
    ctx.font = '700 20px "JetBrains Mono", monospace'
    ctx.fillText('I. OBSERVED FUNNEL LEDGER', M, ly)
    ly += 44
    for (const [label, count, pct] of funnelRows) {
      ctx.fillStyle = ink
      ctx.font = '400 24px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'left'
      ctx.fillText(label, M, ly)
      ctx.font = '700 24px "Old Standard TT", Georgia, serif'
      ctx.textAlign = 'right'
      ctx.fillText(`${count.toLocaleString()} (${pct}%)`, M + colW, ly)
      ctx.strokeStyle = ink
      ctx.lineWidth = 2
      ctx.strokeRect(M, ly + 12, colW, 18)
      const bw = analytics.applications > 0 ? Math.max(count > 0 ? 14 : 0, (count / den) * colW) : 0
      ctx.fillRect(M, ly + 12, bw, 18)
      ly += 76
    }
    let ry = y
    ctx.textAlign = 'left'
    ctx.fillStyle = ink
    ctx.font = '700 20px "JetBrains Mono", monospace'
    ctx.fillText('II. CAUSE HYPOTHESIS (INTERPRETATION)', rx, ry)
    ry += 42
    ctx.font = '400 27px "Old Standard TT", Georgia, serif'
    ry = drawLines(ctx, wrapLines(ctx, report.autopsyHypothesis, colW, 6), rx, ry, 38)
    ctx.fillStyle = muted
    ctx.font = '400 18px "JetBrains Mono", monospace'
    drawLines(ctx, wrapLines(ctx, report.autopsyEvidence, colW, 4), rx, ry + 14, 26)
  } else if (opts.sceneId === 12) {
    // 2027 Career Prescription settled page
    const gap = 36
    const cw = (innerW - gap * 2) / 3
    report.prescriptions.slice(0, 3).forEach((item, idx) => {
      const cx = M + idx * (cw + gap)
      if (idx > 0) {
        ctx.fillStyle = 'rgba(21,21,21,0.3)'
        ctx.fillRect(cx - gap / 2, y - 16, 2, 540)
      }
      let cy = y
      ctx.fillStyle = ink
      ctx.font = '700 19px "JetBrains Mono", monospace'
      ctx.fillText(`MOVE 0${idx + 1} · ${item.title.toUpperCase()}`, cx, cy, cw)
      rule(cy + 12, 2, cx, cx + cw)
      cy += 48
      ctx.font = '400 27px "Old Standard TT", Georgia, serif'
      cy = drawLines(ctx, wrapLines(ctx, item.action, cw, 8), cx, cy, 38)
      ctx.fillStyle = muted
      ctx.font = '400 17px "JetBrains Mono", monospace'
      drawLines(ctx, wrapLines(ctx, item.evidenceMetric, cw, 4), cx, cy + 16, 25)
    })
  } else if (opts.sceneId === 13) {
    // Parallel Editions settled page
    const gap = 36
    const cw = (innerW - gap * 2) / 3
    const strategies = buildParallelStrategies(
      analytics,
      entry.dream_role,
      entry.top_skill,
    )
    strategies.forEach((strat, idx) => {
      const cx = M + idx * (cw + gap)
      if (idx > 0) {
        ctx.fillStyle = 'rgba(21,21,21,0.3)'
        ctx.fillRect(cx - gap / 2, y - 16, 2, 560)
      }
      let cy = y
      ctx.fillStyle = ink
      ctx.font = '400 32px UnifrakturMaguntia, Georgia, serif'
      ctx.fillText('The Rozgar Times', cx, cy, cw)
      cy += 24
      ctx.fillStyle = muted
      ctx.font = '700 15px "JetBrains Mono", monospace'
      ctx.fillText(strat.kicker.toUpperCase(), cx, cy, cw)
      rule(cy + 10, 3, cx, cx + cw)
      cy += 42
      ctx.fillStyle = ink
      ctx.font = '700 26px "Old Standard TT", Georgia, serif'
      cy = drawLines(ctx, wrapLines(ctx, strat.headline, cw, 2), cx, cy, 32)
      cy += 10
      ctx.font = '700 22px "Old Standard TT", Georgia, serif'
      cy = drawLines(ctx, wrapLines(ctx, strat.volumeLabel, cw, 2), cx, cy, 28)
      cy = drawLines(
        ctx,
        wrapLines(ctx, strat.projectedInterviewsRange, cw, 2),
        cx,
        cy + 8,
        28,
      )
      cy = drawLines(
        ctx,
        wrapLines(ctx, strat.projectedOffersRange, cw, 2),
        cx,
        cy + 8,
        28,
      )
      ctx.fillStyle = muted
      ctx.font = '400 16px "JetBrains Mono", monospace'
      drawLines(
        ctx,
        wrapLines(ctx, `Assumptions: ${strat.assumptions}`, cw, 5),
        cx,
        cy + 14,
        23,
      )
    })
  }

  // Footer: QR + Serial + Share URL + Colophon
  const fy = H - 205
  rule(fy, 3)
  const qrImg = await loadImg(opts.qrDataUrl)
  const qrSize = 128
  if (qrImg) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(M, fy + 22, qrSize + 10, qrSize + 10)
    ctx.strokeStyle = ink
    ctx.lineWidth = 2
    ctx.strokeRect(M, fy + 22, qrSize + 10, qrSize + 10)
    ctx.drawImage(qrImg, M + 5, fy + 27, qrSize, qrSize)
  }
  const tx = qrImg ? M + qrSize + 36 : M
  ctx.textAlign = 'left'
  ctx.fillStyle = ink
  ctx.font = '700 19px "JetBrains Mono", monospace'
  ctx.fillText(
    `${opts.editionBadge ?? 'Year-end edition'}  ·  ${sceneTitle}  ·  ${opts.scanUrl}`,
    tx,
    fy + 62,
    W - M - tx,
  )
  ctx.fillStyle = muted
  ctx.font = '400 17px "JetBrains Mono", monospace'
  drawLines(ctx, wrapLines(ctx, opts.colophonText, W - M - tx, 2), tx, fy + 104, 24)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  )
  if (!blob) throw new Error('PNG encoding failed')

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rozgar-times-${opts.slug}-page-${opts.sceneNumber}.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
