const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const

const MONTH_SHORTS = MONTH_NAMES.map((m) => m.slice(0, 3))

export const MONTHLY_CSV_TEMPLATE = [
  'month,applications,interviews',
  'January,12,0',
  'February,15,1',
  'March,9,0',
  'April,14,1',
  'May,17,1',
  'June,20,2',
  'July,18,1',
  'August,22,2',
  'September,26,3',
  'October,31,5',
  'November,17,2',
  'December,13,1',
].join('\n')

export interface MonthlyCsvSuccess {
  ok: true
  rows: Array<[string, string]>
  totalApplications: number
  totalInterviews: number
  totalOffers: number | null
  rowsLoaded: number
}

export interface MonthlyCsvFailure {
  ok: false
  errors: string[]
}

export type MonthlyCsvResult = MonthlyCsvSuccess | MonthlyCsvFailure

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function parseMonthToken(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return null

  if (/^\d{1,2}$/.test(trimmed)) {
    const num = Number(trimmed)
    if (num >= 1 && num <= 12) return num - 1
    return null
  }

  const fullIdx = MONTH_NAMES.indexOf(trimmed as (typeof MONTH_NAMES)[number])
  if (fullIdx >= 0) return fullIdx

  const shortIdx = MONTH_SHORTS.indexOf(trimmed)
  if (shortIdx >= 0) return shortIdx

  return null
}

function parseWholeNumber(
  raw: string,
  required: boolean,
): { value: number | null; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    if (required) return { value: null, error: 'is required (missing value)' }
    return { value: null }
  }
  if (/^-/.test(trimmed)) {
    return { value: null, error: `"${trimmed}" cannot be negative` }
  }
  if (/^\d+\.\d+$/.test(trimmed)) {
    return { value: null, error: `"${trimmed}" must be a whole number (no decimals)` }
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: `"${trimmed}" must be a non-negative whole number` }
  }
  const n = Number(trimmed)
  if (!Number.isSafeInteger(n) || n < 0 || n > 100000) {
    return { value: null, error: `"${trimmed}" exceeds maximum of 100,000` }
  }
  return { value: n }
}

export function parseMonthlyCsv(rawText: string): MonthlyCsvResult {
  const cleaned = rawText.replace(/^\uFEFF/, '')
  const rawLines = cleaned.split(/\r?\n/)

  const nonEmpty: Array<{ lineNum: number; cells: string[] }> = []
  for (let i = 0; i < rawLines.length; i++) {
    if (rawLines[i].trim() === '') continue
    nonEmpty.push({ lineNum: i + 1, cells: splitCsvLine(rawLines[i]) })
  }

  if (nonEmpty.length === 0) {
    return { ok: false, errors: ['CSV file is empty.'] }
  }

  let monthCol = 0
  let appsCol = 1
  let intsCol = 2
  let offersCol: number | null = 3
  let repliesCol: number | null = 4
  let startIdx = 0

  const firstCellsLower = nonEmpty[0].cells.map((c) => c.toLowerCase())
  const looksLikeHeader =
    firstCellsLower.includes('month') ||
    firstCellsLower.includes('applications') ||
    firstCellsLower.includes('interviews')

  if (looksLikeHeader) {
    startIdx = 1
    monthCol = firstCellsLower.indexOf('month')
    appsCol = firstCellsLower.indexOf('applications')
    intsCol = firstCellsLower.indexOf('interviews')
    const foundOffers = firstCellsLower.indexOf('offers')
    const foundReplies = firstCellsLower.indexOf('replies')
    offersCol = foundOffers >= 0 ? foundOffers : null
    repliesCol = foundReplies >= 0 ? foundReplies : null

    const missing: string[] = []
    if (monthCol < 0) missing.push('month')
    if (appsCol < 0) missing.push('applications')
    if (intsCol < 0) missing.push('interviews')
    if (missing.length > 0) {
      return {
        ok: false,
        errors: [
          `Header row is missing required column(s): ${missing.join(', ')}.`,
        ],
      }
    }
  }

  const dataRows = nonEmpty.slice(startIdx)
  if (dataRows.length === 0) {
    return { ok: false, errors: ['No monthly data rows found below the header.'] }
  }

  const errors: string[] = []
  if (dataRows.length > 12) {
    errors.push(
      `Found ${dataRows.length} data rows; at most 12 monthly rows are allowed.`,
    )
  }

  const out: Array<[string, string]> = Array.from({ length: 12 }, () => ['', ''])
  const seenMonths = new Set<number>()
  let totalApplications = 0
  let totalInterviews = 0
  let totalOffers = 0
  let hasOffers = false

  for (const row of dataRows) {
    const monthRaw = row.cells[monthCol] ?? ''
    const monthIdx = parseMonthToken(monthRaw)
    if (monthIdx === null) {
      errors.push(
        `Row ${row.lineNum}: invalid month "${monthRaw || '(blank)'}". Use month name (Jan/January) or 1–12.`,
      )
      continue
    }

    if (seenMonths.has(monthIdx)) {
      errors.push(`Row ${row.lineNum}: duplicate month "${monthRaw}".`)
      continue
    }
    seenMonths.add(monthIdx)

    const apps = parseWholeNumber(row.cells[appsCol] ?? '', true)
    if (apps.error) {
      errors.push(`Row ${row.lineNum}: applications ${apps.error}.`)
    }

    const ints = parseWholeNumber(row.cells[intsCol] ?? '', true)
    if (ints.error) {
      errors.push(`Row ${row.lineNum}: interviews ${ints.error}.`)
    }

    if (offersCol !== null && row.cells[offersCol] !== undefined) {
      const offs = parseWholeNumber(row.cells[offersCol], false)
      if (offs.error) {
        errors.push(`Row ${row.lineNum}: offers ${offs.error}.`)
      } else if (offs.value !== null) {
        hasOffers = true
        totalOffers += offs.value
      }
    }

    if (repliesCol !== null && row.cells[repliesCol] !== undefined) {
      const reps = parseWholeNumber(row.cells[repliesCol], false)
      if (reps.error) {
        errors.push(`Row ${row.lineNum}: replies ${reps.error}.`)
      }
    }

    if (apps.value !== null && ints.value !== null) {
      out[monthIdx] = [String(apps.value), String(ints.value)]
      totalApplications += apps.value
      totalInterviews += ints.value
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    rows: out,
    totalApplications,
    totalInterviews,
    totalOffers: hasOffers ? totalOffers : null,
    rowsLoaded: dataRows.length,
  }
}
