import type { ReactNode } from 'react'
import {
  L,
  MONTHS_FULL,
  MONTHS_SHORT,
  PAGE_W,
  SECTIONS,
  calendarBox,
  fitSize,
  fmt,
  gridCell,
  plural,
  wrapText,
  type TimesModel,
} from './layout'

const INK = '#151515'
const PAPER = '#e6e4df'
const URDU_STACK =
  "'Noto Nastaliq Urdu','Jameel Noori Nastaleeq','Segoe UI',Tahoma,serif"

interface TProps {
  x: number
  y: number
  size: number
  children: ReactNode
  weight?: number
  family?: string
  anchor?: 'start' | 'middle' | 'end'
  fill?: string
  spacing?: number
  italic?: boolean
}

function T({
  x,
  y,
  size,
  children,
  weight,
  family,
  anchor = 'middle',
  fill,
  spacing,
  italic,
}: TProps) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      textAnchor={anchor}
      fontWeight={weight}
      fontFamily={family}
      fill={fill}
      letterSpacing={spacing}
      fontStyle={italic ? 'italic' : undefined}
    >
      {children}
    </text>
  )
}

function Rule({ y, h = 3 }: { y: number; h?: number }) {
  return <rect x={45} y={y} width={1110} height={h} fill={INK} />
}

/** Tally marks grouped in fives with a diagonal cross-stroke, capped at 40. */
function tallyPath(count: number, x: number, y: number): string {
  const n = Math.min(Math.max(0, count), 40)
  const groups = Math.ceil(n / 5)
  const parts: string[] = []

  for (let g = 0; g < groups; g++) {
    const row = Math.floor(g / 4)
    const col = g % 4
    const gx = x + col * 52
    const gy = y + row * 30
    const inGroup = Math.min(5, n - g * 5)

    for (let k = 0; k < Math.min(4, inGroup); k++) {
      parts.push(`M${gx + k * 9} ${gy}v20`)
    }
    if (inGroup === 5) {
      parts.push(`M${gx - 4} ${gy + 19}L${gx + 31} ${gy + 1}`)
    }
  }
  return parts.join(' ')
}

function pickUnique(candidates: string[], used: Set<string>): string {
  for (const line of candidates) {
    if (!used.has(line)) {
      used.add(line)
      return line
    }
  }
  return candidates[0] ?? 'On the record.'
}

function monthSubtitle(
  p: number,
  q: number,
  n: number,
  model: TimesModel,
  used: Set<string>,
  isFirstCallback: boolean,
): string {
  const rate = p > 0 ? Math.round((q / p) * 100) : 0
  if (model.best === n) {
    return pickUnique(
      [`Peak return: ${rate}% callback rate.`, `Year high: ${fmt(q)} calls.`],
      used,
    )
  }
  if (model.hardest === n) {
    return pickUnique(
      [
        q === 0 ? `${fmt(p)} sent, zero replies.` : `Slowest month (${fmt(p)} sent).`,
        'Lowest return on the ledger.',
      ],
      used,
    )
  }
  if (isFirstCallback) {
    return pickUnique(
      [`First callback (${fmt(p)} sent).`, `First interview call of 2026.`],
      used,
    )
  }
  if (q >= 3) {
    return pickUnique(
      [
        `${fmt(q)} callbacks (${rate}% return).`,
        `${fmt(p)} filed, ${fmt(q)} calls.`,
      ],
      used,
    )
  }
  if (q === 2) {
    return pickUnique(
      [
        `2 callbacks from ${fmt(p)} sent.`,
        `${rate}% reply rate on ${fmt(p)} filed.`,
        `Two shortlists logged.`,
        `${fmt(p)} dispatched, 2 calls.`,
      ],
      used,
    )
  }
  if (q === 1) {
    return pickUnique(
      [
        `1 interview from ${fmt(p)} filed.`,
        `${rate}% callback rate.`,
        `One reply on ${fmt(p)} sent.`,
        `Year-end call (${fmt(p)} sent).`,
        `Single callback recorded.`,
      ],
      used,
    )
  }
  if (p >= 1) {
    return pickUnique(
      [
        `${fmt(p)} filed, 0 callbacks.`,
        `No replies on ${fmt(p)} sent.`,
        `${fmt(p)} out, quiet inbox.`,
      ],
      used,
    )
  }
  return pickUnique(['No applications logged.', 'Off the ledger.'], used)
}

function MonthlyAds({ model }: { model: TimesModel }) {
  const monthly = model.monthly
  if (!monthly) return null
  const usedSubtitles = new Set<string>()
  const firstInterviewMonth = monthly.findIndex(([, q]) => q > 0)
  return (
    <>
      {monthly.map(([p, q], n) => {
        const c = gridCell(n)
        const subtitle = monthSubtitle(
          p,
          q,
          n,
          model,
          usedSubtitles,
          n === firstInterviewMonth,
        )
        return (
          <g key={n} data-month={n}>
            <rect
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              fill="none"
              stroke="#333"
            />
            <T x={c.x + 135} y={c.y + 42} size={30} weight={700}>
              {MONTHS_FULL[n]}
            </T>
            <T x={c.x + 135} y={c.y + 72} size={16} italic>
              {subtitle}
            </T>
            <T x={c.x + 135} y={c.y + 100} size={17}>
              {fmt(p)} {plural(p, 'application', 'applications')} sent
            </T>
            <path
              d={tallyPath(p, c.x + 34, c.y + 124)}
              stroke="#222"
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
            />
            <T x={c.x + 135} y={c.y + 214} size={20} weight={700}>
              {plural(q, 'Interview call', 'Interview calls')}: {fmt(q)}
            </T>
          </g>
        )
      })}
    </>
  )
}

function Section({
  rect,
  title,
  children,
}: {
  rect: { x: number; y: number; w: number; h: number }
  title: string
  children: ReactNode
}) {
  return (
    <g>
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.h}
        fill="none"
        stroke="#333"
      />
      <T
        x={rect.x + rect.w / 2}
        y={rect.y + 38}
        size={22}
        weight={700}
        spacing={3}
      >
        {title}
      </T>
      <rect x={rect.x + 20} y={rect.y + 52} width={rect.w - 40} height={1.5} />
      {children}
    </g>
  )
}

function FieldSections({ model }: { model: TimesModel }) {
  const { entry } = model
  const a = entry.applications
  const v = entry.interviews
  const r = entry.rejections
  const o = entry.offers
  const S = SECTIONS
  const cx = (rect: { x: number; w: number }) => rect.x + rect.w / 2

  const dream = entry.dream_role?.trim() || ''
  const role = entry.role?.trim() || ''
  const skill = entry.top_skill?.trim() || ''
  const hardest = entry.hardest_month?.trim() || ''
  const peak = entry.peak_month?.trim() || ''

  const cal = S.calendar
  return (
    <>
      <Section rect={S.totals} title="THE YEAR'S TALLY">
        <T x={cx(S.totals)} y={S.totals.y + 100} size={25}>
          {fmt(a)} {plural(a, 'application', 'applications')} sent
        </T>
        <T x={cx(S.totals)} y={S.totals.y + 140} size={25}>
          {fmt(v)} {plural(v, 'interview call', 'interview calls')}
        </T>
        <T x={cx(S.totals)} y={S.totals.y + 180} size={25}>
          {fmt(r)} {plural(r, 'rejection', 'rejections')}
        </T>
        <T x={cx(S.totals)} y={S.totals.y + 220} size={25} weight={700}>
          {fmt(o)} {plural(o, 'offer', 'offers')}
        </T>
      </Section>

      <Section rect={S.position} title="POSITION SOUGHT">
        <T
          x={cx(S.position)}
          y={S.position.y + 130}
          size={fitSize(dream || 'x', 46, 500, 0.58)}
          weight={700}
        >
          {dream || 'Dream role not stated'}
        </T>
        <T x={cx(S.position)} y={S.position.y + 185} size={21} italic>
          {role ? `Currently: ${role}` : 'Currently: not stated'}
        </T>
      </Section>

      <Section rect={S.hardest} title="HARDEST MONTH">
        <T
          x={cx(S.hardest)}
          y={S.hardest.y + 135}
          size={fitSize(hardest || 'Not recorded', 40, 230, 0.55)}
          weight={700}
        >
          {hardest || 'Not recorded'}
        </T>
        <T x={cx(S.hardest)} y={S.hardest.y + 190} size={17} italic>
          The one that tested nerve.
        </T>
      </Section>

      <Section rect={S.peak} title="PEAK MONTH">
        <T
          x={cx(S.peak)}
          y={S.peak.y + 135}
          size={fitSize(peak || 'Not recorded', 40, 230, 0.55)}
          weight={700}
        >
          {peak || 'Not recorded'}
        </T>
        <T x={cx(S.peak)} y={S.peak.y + 190} size={17} italic>
          The one that paid back.
        </T>
      </Section>

      <Section rect={S.skill} title="SKILL OFFERED">
        <T
          x={cx(S.skill)}
          y={S.skill.y + 135}
          size={fitSize(skill || 'Not recorded', 46, 500, 0.58)}
          weight={700}
        >
          {skill || 'Not recorded'}
        </T>
        <T x={cx(S.skill)} y={S.skill.y + 190} size={19} italic>
          The tool leaned on all year.
        </T>
      </Section>

      <g>
        <rect
          x={cal.x}
          y={cal.y}
          width={cal.w}
          height={cal.h}
          fill="none"
          stroke="#333"
        />
        <T x={cal.x + cal.w / 2} y={cal.y + 38} size={22} weight={700} spacing={3}>
          THE YEAR AT A GLANCE
        </T>
        {MONTHS_SHORT.map((m, n) => {
          const b = calendarBox(n)
          const isHard = model.hardest === n
          const isPeak = model.best === n
          return (
            <g key={m}>
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                fill="none"
                stroke={INK}
                strokeWidth={isPeak ? 4 : 1.5}
              />
              {isPeak && (
                <rect
                  x={b.x + 6}
                  y={b.y + 6}
                  width={b.w - 12}
                  height={b.h - 12}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.5}
                />
              )}
              <T x={b.x + b.w / 2} y={b.y + 47} size={22} weight={700}>
                {m}
              </T>
              {isHard && (
                <path
                  d={`M${b.x + 4} ${b.y + b.h - 4}L${b.x + b.w - 4} ${b.y + 4}`}
                  stroke={INK}
                  strokeWidth={3}
                />
              )}
              {isHard && (
                <T x={b.x + b.w / 2} y={b.y + b.h + 22} size={14} weight={700}>
                  HARDEST
                </T>
              )}
              {isPeak && (
                <T x={b.x + b.w / 2} y={b.y + b.h + 22} size={14} weight={700}>
                  PEAK
                </T>
              )}
            </g>
          )
        })}
        <T x={cal.x + 20} y={cal.y + 200} size={18} anchor="start" weight={700}>
          {plural(v, 'Interview call', 'Interview calls')}: {fmt(v)}
        </T>
        <path
          d={tallyPath(v, cal.x + 260, cal.y + 184)}
          stroke="#222"
          strokeWidth={2}
          fill="none"
        />
      </g>
    </>
  )
}

export type ChartRevealStage = 'idle' | 'bars' | 'complete'

function MarketReport({
  model,
  liveChartStage,
}: {
  model: TimesModel
  liveChartStage?: ChartRevealStage
}) {
  const { monthly, entry } = model
  const base = L.chartBase
  const H = L.chartH
  const isLive = liveChartStage !== undefined
  const showBars = !isLive || liveChartStage === 'bars' || liveChartStage === 'complete'
  const showLabels = !isLive || liveChartStage === 'complete'
  const grid = [0, 1, 2, 3, 4].map((g) => (
    <path
      key={g}
      d={`M80 ${base - g * 55}H1140`}
      stroke="#999"
      strokeDasharray="2 6"
      fill="none"
    />
  ))

  if (monthly) {
    const mp = Math.max(1, ...monthly.map((d) => d[0]))
    const mq = Math.max(1, ...monthly.map((d) => d[1]))
    const interviewLinePath = monthly
      .map(
        (d, n) =>
          `${n === 0 ? 'M' : 'L'}${100 + n * 91} ${base - (d[1] / mq) * H}`,
      )
      .join(' ')
    return (
      <g>
        <defs>
          <pattern
            id="newsprint-hatch"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#e6e4df" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="#151515"
              strokeWidth="1.6"
              strokeOpacity="0.45"
            />
          </pattern>
        </defs>
        <T x={600} y={L.chartTitle} size={40} weight={700}>
          Market Report
        </T>
        {grid}
        {!isLive && (
          <path
            d={`M80 ${base - H}V${base}H1140`}
            stroke={INK}
            strokeWidth={2}
            fill="none"
          />
        )}
        <g
          className={`chart-bars-group ${showBars ? 'chart-bars-shown' : 'chart-bars-hidden'}`}
          style={{ transformOrigin: `600px ${base}px` }}
        >
          {monthly.map((d, n) => {
            const barH = (d[0] / mp) * H
            return (
              <rect
                key={n}
                x={80 + n * 91}
                y={base - barH}
                width={40}
                height={barH}
                fill="url(#newsprint-hatch)"
                stroke={INK}
                strokeWidth={1.5}
              />
            )
          })}
        </g>
        {!isLive && (
          <>
            <path
              d={interviewLinePath}
              stroke={INK}
              strokeWidth={2.4}
              fill="none"
              opacity={0.78}
            />
            {monthly.map((d, n) => (
              <circle
                key={`pt-${n}`}
                cx={100 + n * 91}
                cy={base - (d[1] / mq) * H}
                r={4.2}
                fill={INK}
              />
            ))}
          </>
        )}
        <g
          className={`chart-labels-group ${showLabels ? 'chart-labels-shown' : 'chart-labels-hidden'}`}
        >
          <T x={72} y={base + 5} size={14} anchor="end">
            0
          </T>
          <T x={72} y={base - H / 2 + 5} size={14} anchor="end">
            {fmt(Math.round(mp / 2))}
          </T>
          <T x={72} y={base - H + 5} size={14} anchor="end">
            {fmt(mp)}
          </T>
          <T x={1148} y={base - H + 5} size={14} anchor="start">
            {fmt(mq)} calls
          </T>
          {monthly.map((d, n) => {
            const barH = (d[0] / mp) * H
            return (
              <g key={`lbl-${n}`}>
                <T x={100 + n * 91} y={base - barH - 8} size={14} weight={700}>
                  {fmt(d[0])}
                </T>
                <T x={100 + n * 91} y={base + 25} size={18}>
                  {MONTHS_SHORT[n]}
                </T>
              </g>
            )
          })}
          <T x={600} y={base + 62} size={19}>
            Fig. 1. Hatched bars: applications (max {fmt(mp)}). Inked line:
            interview calls (max {fmt(mq)}).
          </T>
        </g>
      </g>
    )
  }

  const bars = [
    { label: 'Applications', n: entry.applications },
    { label: 'Interview calls', n: entry.interviews },
    { label: 'Rejections', n: entry.rejections },
    { label: 'Offers', n: entry.offers },
  ]
  const top = Math.max(1, ...bars.map((b) => b.n))
  return (
    <g>
      <defs>
        <pattern
          id="newsprint-hatch-totals"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="#e6e4df" />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="8"
            stroke="#151515"
            strokeWidth="1.6"
            strokeOpacity="0.45"
          />
        </pattern>
      </defs>
      <T x={600} y={L.chartTitle} size={40} weight={700}>
        Market Report
      </T>
      {grid}
      {!isLive && (
        <path
          d={`M80 ${base - H}V${base}H1140`}
          stroke={INK}
          strokeWidth={2}
          fill="none"
        />
      )}
      <g
        className={`chart-bars-group ${showBars ? 'chart-bars-shown' : 'chart-bars-hidden'}`}
        style={{ transformOrigin: `600px ${base}px` }}
      >
        {bars.map((b, k) => {
          const h = Math.max(b.n > 0 ? 4 : 0, (b.n / top) * H)
          const x = 150 + k * 240
          return (
            <rect
              key={b.label}
              x={x}
              y={base - h}
              width={120}
              height={h}
              fill="url(#newsprint-hatch-totals)"
              stroke={INK}
              strokeWidth={1.5}
            />
          )
        })}
      </g>
      <g
        className={`chart-labels-group ${showLabels ? 'chart-labels-shown' : 'chart-labels-hidden'}`}
      >
        <T x={72} y={base + 5} size={14} anchor="end">
          0
        </T>
        <T x={72} y={base - H / 2 + 5} size={14} anchor="end">
          {fmt(Math.round(top / 2))}
        </T>
        <T x={72} y={base - H + 5} size={14} anchor="end">
          {fmt(top)}
        </T>
        {bars.map((b, k) => {
          const h = Math.max(b.n > 0 ? 4 : 0, (b.n / top) * H)
          const x = 150 + k * 240
          return (
            <g key={`tlbl-${b.label}`}>
              <T x={x + 60} y={base - h - 10} size={22} weight={700}>
                {fmt(b.n)}
              </T>
              <T x={x + 60} y={base + 25} size={18}>
                {b.label}
              </T>
            </g>
          )
        })}
        <T x={600} y={base + 62} size={19}>
          Fig. 1. The year in totals: applications, interview calls, rejections
          and offers.
        </T>
      </g>
    </g>
  )
}

export default function NewspaperPage({
  model,
  liveChartStage,
}: {
  model: TimesModel
  liveChartStage?: ChartRevealStage
}) {
  const { entry, narrative } = model
  const a = entry.applications
  const v = entry.interviews

  const headline = `${fmt(a)} ${plural(a, 'APPLICATION', 'APPLICATIONS')} SENT`
  const sub = `${fmt(v)} ${plural(v, 'interview call answers', 'interview calls answer')} back`
  const editionLabel =
    model.slug === 'demo'
      ? 'Sample edition.'
      : model.editionNumber
        ? `Edition No. ${model.editionNumber}.`
        : 'Year-end edition.'
  const dateline = `Lahore, December 2026. ${editionLabel}${model.sample ? ' Sample figures.' : ''} By ${entry.display_name}.`
  const colophon = model.usedFallback
    ? 'House style copy applied. Archived in Netlify Database.'
    : 'Persona and letter generated via Netlify AI Gateway. Archived in Netlify Database.'
  const persona = narrative.persona.toUpperCase()
  const urdu = narrative.urduLine?.trim() || ''
  const slotText = narrative.personaLine.trim()
  const editorLines = wrapText(narrative.letter, 78)

  const bottom = L.pageBottom - 25
  const marks = [
    [25, model.pageTop + 25],
    [1175, model.pageTop + 25],
    [25, bottom],
    [1175, bottom],
  ]

  return (
    <g id="times-page">
      <rect
        x={0}
        y={model.pageTop}
        width={PAGE_W}
        height={model.pageHeight}
        fill={PAPER}
      />

      {model.photo && (
        <g>
          <image
            href={model.photo}
            x={L.photo.x}
            y={L.photo.y}
            width={L.photo.w}
            height={L.photo.h}
          />
          <rect
            x={L.photo.x}
            y={L.photo.y}
            width={L.photo.w}
            height={L.photo.h}
            fill="none"
            stroke="#222"
            strokeWidth={3}
          />
          <T x={600} y={-25} size={22} italic>
            Our correspondent, photographed for this edition.
          </T>
        </g>
      )}

      {marks.map(([x, y]) => (
        <g key={`${x}-${y}`} stroke="#222" fill="none">
          <path d={`M${x - 18} ${y}h36M${x} ${y - 18}v36`} />
          <circle cx={x} cy={y} r={9} />
        </g>
      ))}

      <T
        x={600}
        y={L.masthead}
        size={110}
        family="'UnifrakturMaguntia', serif"
        weight={400}
      >
        The Rozgar Times
      </T>
      <Rule y={L.rule1} h={6} />
      <T x={600} y={L.dateline} size={fitSize(dateline, 22, 1100, 0.5)}>
        {dateline}
      </T>
      <Rule y={L.rule2} />

      <T x={600} y={L.headline} size={fitSize(headline, 78, 1110, 0.7)} weight={700}>
        {headline}
      </T>
      <T x={600} y={L.sub} size={fitSize(sub, 46, 1110, 0.52)}>
        {sub}
      </T>
      <Rule y={L.rulePersonaTop} />

      <T x={600} y={L.personaLabel} size={17} spacing={5}>
        PERSONA OF THE YEAR
      </T>
      <T x={600} y={L.persona} size={fitSize(persona, 54, 1100, 0.7)} weight={700}>
        {persona}
      </T>
      {urdu ? (
        <text
          x={600}
          y={L.slot}
          fontSize={fitSize(urdu, 30, 1000, 0.5)}
          textAnchor="middle"
          direction="rtl"
          fontFamily={URDU_STACK}
          {...{ lang: 'ur' }}
        >
          {urdu}
        </text>
      ) : (
        <T x={600} y={L.slot} size={fitSize(slotText, 21, 1100, 0.5)} italic>
          {slotText}
        </T>
      )}
      <Rule y={L.rule3} />

      <T x={600} y={L.sectionTitle} size={34} weight={700}>
        Situations Sought
      </T>
      {model.monthly ? <MonthlyAds model={model} /> : <FieldSections model={model} />}

      <Rule y={L.rule4} h={6} />
      <MarketReport model={model} liveChartStage={liveChartStage} />
      <Rule y={L.rule5} h={6} />

      <T x={600} y={L.editorTitle} size={34} weight={700}>
        From the Editor
      </T>
      {editorLines.map((line, i) => (
        <T key={i} x={600} y={L.editorLine1 + i * L.editorStep} size={23}>
          {line}
        </T>
      ))}

      <rect
        x={L.adBox.x}
        y={L.adBox.y}
        width={L.adBox.w}
        height={L.adBox.h}
        fill="none"
        stroke="#333"
        strokeDasharray="8 6"
      />

      <T
        x={600}
        y={L.pageBottom - 16}
        size={13}
        family="'Courier New', Courier, monospace"
        spacing={0.8}
        fill="#3a3a3a"
      >
        {colophon}
      </T>
    </g>
  )
}
