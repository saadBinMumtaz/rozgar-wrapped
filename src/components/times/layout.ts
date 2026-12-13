import { DEMO_MONTHLY } from '../../data/demoMonthly'
import type {
  MonthlyPair,
  WrappedEntry,
  WrappedNarrative,
} from '../../types/wrapped'
import { getPhotoFor } from '../../utils/halftone'

export const PAGE_W = 1200
export const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
export const MONTHS_SHORT = MONTHS_FULL.map((m) => m.slice(0, 3))

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Fixed vertical layout of the printed page, in page units. */
export const L = {
  masthead: 135,
  rule1: 165,
  dateline: 200,
  rule2: 218,
  headline: 320,
  sub: 394,
  rulePersonaTop: 426,
  personaLabel: 458,
  persona: 512,
  slot: 552,
  rule3: 578,
  sectionTitle: 628,
  gridTop: 656,
  cellW: 270,
  cellH: 235,
  colStep: 280,
  rowStep: 250,
  rule4: 1412,
  chartTitle: 1466,
  chartBase: 1746,
  chartH: 220,
  rule5: 1830,
  editorTitle: 1882,
  editorLine1: 1924,
  editorStep: 32,
  adBox: { x: 290, y: 2165, w: 620, h: 225 } as Rect,
  pageBottom: 2450,
  photo: { x: 100, y: -490, w: 1000, h: 430 } as Rect,
  photoExtra: 520,
}

export function gridCell(n: number): Rect {
  return {
    x: 45 + (n % 4) * L.colStep,
    y: L.gridTop + Math.floor(n / 4) * L.rowStep,
    w: L.cellW,
    h: L.cellH,
  }
}

/** Sections shown instead of monthly ads when the user entered no monthly data. */
export const SECTIONS = {
  totals: { x: 45, y: L.gridTop, w: 550, h: L.cellH } as Rect,
  position: { x: 605, y: L.gridTop, w: 550, h: L.cellH } as Rect,
  hardest: { x: 45, y: L.gridTop + L.rowStep, w: L.cellW, h: L.cellH } as Rect,
  peak: { x: 325, y: L.gridTop + L.rowStep, w: L.cellW, h: L.cellH } as Rect,
  skill: { x: 605, y: L.gridTop + L.rowStep, w: 550, h: L.cellH } as Rect,
  calendar: {
    x: 45,
    y: L.gridTop + 2 * L.rowStep,
    w: 1110,
    h: L.cellH,
  } as Rect,
}

/** Month box inside the printed calendar strip (no-monthly mode). */
export function calendarBox(n: number): Rect {
  const step = 1070 / 12
  return {
    x: 65 + n * step + 2,
    y: SECTIONS.calendar.y + 66,
    w: step - 4,
    h: 78,
  }
}

export function monthIndex(name: string | null | undefined): number | null {
  if (!name) return null
  const key = name.trim().slice(0, 3).toLowerCase()
  const idx = MONTHS_SHORT.findIndex((m) => m.toLowerCase() === key)
  return idx >= 0 ? idx : null
}

export interface TimesModel {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  monthly: MonthlyPair[] | null
  sample: boolean
  photo: string
  firstName: string
  best: number | null
  hardest: number | null
  pageTop: number
  pageHeight: number
  editionNumber: number | null
  usedFallback: boolean
  /** Rect of a month on the page for camera and pen targeting. */
  monthRect: (n: number) => Rect
}

function validMonthly(value: unknown): MonthlyPair[] | null {
  if (!Array.isArray(value) || value.length !== 12) return null
  const out: MonthlyPair[] = []
  for (const pair of value) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      typeof pair[0] !== 'number' ||
      typeof pair[1] !== 'number'
    ) {
      return null
    }
    out.push([pair[0], pair[1]])
  }
  return out
}

export function buildModel(
  entry: WrappedEntry,
  narrative: WrappedNarrative,
  slug: string,
  options?: {
    editionNumber?: number | null
    usedFallback?: boolean
  },
): TimesModel {
  let monthly = validMonthly(entry.monthly_data)
  let sample = slug === 'demo'
  if (!monthly && slug === 'demo') {
    monthly = DEMO_MONTHLY
    sample = true
  }

  let best = monthIndex(entry.peak_month)
  let hardest = monthIndex(entry.hardest_month)

  if (monthly) {
    const active = monthly
      .map((_, n) => n)
      .filter((n) => monthly[n][0] || monthly[n][1])
      .sort(
        (a, b) =>
          monthly[b][1] - monthly[a][1] || monthly[b][0] - monthly[a][0],
      )
    if (best === null && active.length) best = active[0]
    if (hardest === null && active.length) hardest = active[active.length - 1]
  }

  const photo = getPhotoFor(slug)
  const pageTop = photo ? -L.photoExtra : 0
  const monthRect = (n: number): Rect =>
    monthly ? gridCell(n) : calendarBox(n)

  return {
    entry,
    narrative,
    slug,
    monthly,
    sample,
    photo,
    firstName: entry.display_name.trim().split(/\s+/)[0] || 'The candidate',
    best,
    hardest,
    pageTop,
    pageHeight: L.pageBottom - pageTop,
    editionNumber: slug === 'demo' ? null : (options?.editionNumber ?? null),
    usedFallback: Boolean(options?.usedFallback),
    monthRect,
  }
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

export function fmt(n: number): string {
  return n.toLocaleString('en-US')
}

/** Largest font size that keeps `text` inside `width`, capped at `max`. */
export function fitSize(
  text: string,
  max: number,
  width: number,
  factor: number,
): number {
  return Math.max(11, Math.min(max, width / Math.max(1, text.length * factor)))
}

export function wrapText(
  text: string,
  maxChars: number,
  maxLines?: number,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ')
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const next = line ? `${line} ${w}` : w
    if (next.length > maxChars && line) {
      lines.push(line)
      line = w
      if (maxLines && lines.length >= maxLines) {
        return lines
      }
    } else {
      line = next
    }
  }
  if (line && (!maxLines || lines.length < maxLines)) {
    lines.push(line)
  }
  return lines
}

/** ViewBox that frames `rect` inside a viewport of the given aspect (w/h). */
export function frameBox(
  rect: Rect,
  aspect: number,
  pad = 1.0,
): [number, number, number, number] {
  const needW = rect.w * pad
  const needH = rect.h * pad
  const w = Math.max(needW, needH * aspect)
  const h = w / aspect
  return [rect.x + rect.w / 2 - w / 2, rect.y + rect.h / 2 - h / 2, w, h]
}
