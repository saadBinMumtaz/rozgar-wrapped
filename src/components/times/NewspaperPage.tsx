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

/** Vertical tally marks, two rows of up to 20, capped at 40. */
function tallyPath(count: number, x: number, y: number): string {
  let d = ''
  const n = Math.min(Math.max(0, count), 40)
  for (let k = 0; k < n; k++) {
    d += `M${x + (k % 20) * 10} ${y + Math.floor(k / 20) * 30}v20`
  }
  return d
}

function MonthlyAds({ model }: { model: TimesModel }) {
  const monthly = model.monthly
  if (!monthly) return null
  return (
    <>
      {monthly.map(([p, q], n) => {
        const c = gridCell(n)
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
            <T x={c.x + 135} y={c.y + 74} size={17}>
              WANTED: one fair chance.
            </T>
            <T x={c.x + 135} y={c.y + 102} size={17}>
              {fmt(p)} {plural(p, 'application', 'applications')} sent
            </T>
            <path
              d={tallyPath(p, c.x + 40, c.y + 128)}
              stroke="#222"
              strokeWidth={2}
              fill="none"
            />
            <T x={c.x + 135} y={c.y + 212} size={20} weight={700}>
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

function MarketReport({ model }: { model: TimesModel }) {
  const { monthly, entry } = model
  const base = L.chartBase
  const H = L.chartH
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
    const line = monthly
      .map(
        (d, n) =>
          `${n ? 'L' : 'M'}${100 + n * 91} ${base - (d[1] / mq) * H}`,
      )
      .join('')
    return (
      <g>
        <T x={600} y={L.chartTitle} size={40} weight={700}>
          Market Report
        </T>
        {grid}
        {monthly.map((d, n) => (
          <g key={n}>
            <rect
              x={80 + n * 91}
              y={base - (d[0] / mp) * H}
              width={40}
              height={(d[0] / mp) * H}
              fill="#b4b2ad"
            />
            <T x={100 + n * 91} y={base + 25} size={18}>
              {MONTHS_SHORT[n]}
            </T>
          </g>
        ))}
        <path d={line} fill="none" stroke={INK} strokeWidth={2.5} />
        <T x={600} y={base + 62} size={19}>
          Fig. 1. Grey bars are applications. The inked line is interview calls.
        </T>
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
      <T x={600} y={L.chartTitle} size={40} weight={700}>
        Market Report
      </T>
      {grid}
      {bars.map((b, k) => {
        const h = Math.max(b.n > 0 ? 3 : 0, (b.n / top) * H)
        const x = 150 + k * 240
        return (
          <g key={b.label}>
            <rect x={x} y={base - h} width={120} height={h} fill="#b4b2ad" />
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
  )
}

export default function NewspaperPage({ model }: { model: TimesModel }) {
  const { entry, narrative } = model
  const a = entry.applications
  const v = entry.interviews

  const headline = `${fmt(a)} ${plural(a, 'APPLICATION', 'APPLICATIONS')} SENT`
  const sub = `${fmt(v)} ${plural(v, 'interview call answers', 'interview calls answer')} back`
  const dateline = `Lahore, December 2026. Year-end edition.${model.sample ? ' Sample figures.' : ''} By ${entry.display_name}.`
  const persona = narrative.persona.toUpperCase()
  const urdu = narrative.urduLine?.trim() || ''
  const slotText = narrative.personaLine.trim()
  const slotShort =
    slotText.length > 96 ? `${slotText.slice(0, 93).trimEnd()}…` : slotText
  const editorLines = wrapText(narrative.letter, 88, 3)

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

      <T x={600} y={L.masthead} size={110} family="UnifrakturMaguntia">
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
      <Rule y={430} />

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
        <T x={600} y={L.slot} size={fitSize(slotShort, 21, 1100, 0.5)} italic>
          {slotShort}
        </T>
      )}
      <Rule y={L.rule3} />

      <T x={600} y={L.sectionTitle} size={34} weight={700}>
        Situations Sought
      </T>
      {model.monthly ? <MonthlyAds model={model} /> : <FieldSections model={model} />}

      <Rule y={L.rule4} h={6} />
      <MarketReport model={model} />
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
    </g>
  )
}
