import type { CareerReport, WrappedEntry } from '../../types/wrapped'
import { buildParallelStrategies } from '../../utils/careerAnalytics'

export interface CareerIntelPageProps {
  entry: WrappedEntry
  report: CareerReport
  editionBadge: string | null
  usedFallback?: boolean
}

function fmtPct(v: number | null): string {
  return v === null ? '—' : `${v}%`
}

export function CareerXrayPage({
  entry,
  report,
  editionBadge,
  usedFallback,
}: CareerIntelPageProps) {
  const { analytics } = report
  const interpLabel =
    usedFallback || !report.validatedByModel
      ? 'House-style interpretation (computed data)'
      : 'AI interpretation (evidence-validated · gpt-5.4-mini)'

  const bestMonthText = analytics.bestMonthByReturn
    ? analytics.bestMonthByReturn.source === 'monthly_data'
      ? `${analytics.bestMonthByReturn.month} (${analytics.bestMonthByReturn.returnRatePct}% return)`
      : `${analytics.bestMonthByReturn.month} (you marked)`
    : 'Not specified'

  const slowestMonthText = analytics.slowestMonth
    ? analytics.slowestMonth.source === 'monthly_data'
      ? `${analytics.slowestMonth.month} (${analytics.slowestMonth.interviews}/${analytics.slowestMonth.applications})`
      : `${analytics.slowestMonth.month} (you marked)`
    : 'Not specified'

  return (
    <div
      className="times-contact times-contact-paper-wrap times-intel-wrap"
      role="region"
      aria-label="Career X-ray newspaper page"
    >
      <article className="times-classified-sheet broadsheet-paper-surface times-intel-sheet">
        <header className="times-classified-header times-intel-header">
          <div className="times-classified-meta-row">
            <span>The Rozgar Times · Career Intelligence Desk</span>
            <span>{editionBadge ?? 'Year-end edition'}</span>
          </div>
          <div className="times-intel-title-row">
            <h2 className="times-classified-headline">
              Career X-Ray: Facts Before Commentary
            </h2>
            <p className="times-classified-byline">
              <strong>{entry.display_name}</strong>
              {entry.role ? ` · ${entry.role}` : ''}
              {entry.dream_role ? ` → ${entry.dream_role}` : ''}
            </p>
          </div>
        </header>

        <div className="times-intel-grid">
          <section
            className="times-intel-col"
            aria-label="Observed facts table"
          >
            <h3 className="times-classified-kicker">
              I. Observed Facts (Deterministic Ledger)
            </h3>
            <table className="times-intel-table">
              <tbody>
                <tr>
                  <th scope="row">Applications sent</th>
                  <td>{analytics.applications.toLocaleString()}</td>
                </tr>
                <tr>
                  <th scope="row">Observed response rate</th>
                  <td>
                    {fmtPct(analytics.responseRatePct)} ({analytics.responseCount})
                  </td>
                </tr>
                <tr>
                  <th scope="row">Interview rate</th>
                  <td>
                    {fmtPct(analytics.interviewRatePct)} ({analytics.interviews})
                  </td>
                </tr>
                <tr>
                  <th scope="row">Offer rate (of interviews)</th>
                  <td>
                    {fmtPct(analytics.offerRatePct)} ({analytics.offers})
                  </td>
                </tr>
                <tr>
                  <th scope="row">Best month by return</th>
                  <td>{bestMonthText}</td>
                </tr>
                <tr>
                  <th scope="row">Slowest month</th>
                  <td>{slowestMonthText}</td>
                </tr>
                <tr>
                  <th scope="row">Monthly trend</th>
                  <td>{analytics.monthlyTrend.replace(/_/g, ' ')}</td>
                </tr>
              </tbody>
            </table>
            <p className="times-intel-evidence">{analytics.monthlyTrendDetail}</p>
          </section>

          <section
            className="times-intel-col"
            aria-label="Interpretations and role alignment"
          >
            <div className="times-intel-block">
              <h3 className="times-classified-kicker">
                II. Editorial Reading · {interpLabel}
              </h3>
              <p className="times-intel-prose">{report.xrayInterpretation}</p>
              <p className="times-intel-evidence">{report.xrayEvidence}</p>
            </div>

            <div className="times-intel-block times-intel-block-ruled">
              <h3 className="times-classified-kicker">
                III. Role &amp; Skill Alignment (Entered Fields Only)
              </h3>
              <p className="times-intel-prose">{report.skillGapNote}</p>
              <p className="times-intel-evidence">{report.skillGapEvidence}</p>
            </div>
          </section>
        </div>

        <footer className="times-classified-colophon">
          Observed metrics computed deterministically before AI · Every
          interpretation carries its source evidence line.
        </footer>
      </article>
    </div>
  )
}

export function ApplicationAutopsyPage({
  entry,
  report,
  editionBadge,
  usedFallback,
}: CareerIntelPageProps) {
  const { analytics } = report
  const apps = Math.max(1, analytics.applications)
  const funnelRows = [
    {
      label: 'Applications dispatched',
      count: analytics.applications,
      pct: analytics.applications > 0 ? 100 : 0,
    },
    {
      label: 'Logged responses (interviews + rejections)',
      count: analytics.responseCount,
      pct: analytics.responseRatePct ?? 0,
    },
    {
      label: 'Live interviews reached',
      count: analytics.interviews,
      pct: analytics.interviewRatePct ?? 0,
    },
    {
      label: 'Offers closed',
      count: analytics.offers,
      pct: analytics.offerPerAppPct ?? 0,
    },
  ]

  const interpLabel =
    usedFallback || !report.validatedByModel
      ? 'Interpretation (computed data · non-blaming)'
      : 'Interpretation (evidence-validated · non-blaming)'

  return (
    <div
      className="times-contact times-contact-paper-wrap times-intel-wrap"
      role="region"
      aria-label="Application autopsy newspaper page"
    >
      <article className="times-classified-sheet broadsheet-paper-surface times-intel-sheet">
        <header className="times-classified-header times-intel-header">
          <div className="times-classified-meta-row">
            <span>The Rozgar Times · Application Autopsy</span>
            <span>{editionBadge ?? 'Year-end edition'}</span>
          </div>
          <div className="times-intel-title-row">
            <h2 className="times-classified-headline">
              Where Applications Stopped Moving
            </h2>
            <p className="times-classified-byline">
              <strong>{entry.display_name}</strong> · Silence rate:{' '}
              <strong>{fmtPct(analytics.silenceRatePct)}</strong> (
              {analytics.noResponseCount.toLocaleString()} unanswered of{' '}
              {analytics.applications.toLocaleString()})
            </p>
          </div>
        </header>

        <div className="times-intel-grid">
          <section className="times-intel-col" aria-label="Application funnel">
            <h3 className="times-classified-kicker">
              I. Observed Funnel Ledger
            </h3>
            <ul className="times-autopsy-funnel">
              {funnelRows.map((row) => {
                const widthPct =
                  analytics.applications > 0
                    ? Math.max(
                        row.count > 0 ? 4 : 0,
                        Math.min(100, (row.count / apps) * 100),
                      )
                    : 0
                return (
                  <li key={row.label} className="times-autopsy-row">
                    <div className="times-autopsy-row-head">
                      <span>{row.label}</span>
                      <strong>
                        {row.count.toLocaleString()} ({row.pct}%)
                      </strong>
                    </div>
                    <div className="times-autopsy-track" aria-hidden="true">
                      <span
                        className="times-autopsy-bar"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="times-intel-evidence">
              {analytics.funnel.biggestDropDetail}
            </p>
          </section>

          <section
            className="times-intel-col"
            aria-label="Month pattern and cause hypothesis"
          >
            <div className="times-intel-block">
              <h3 className="times-classified-kicker">II. Month Pattern</h3>
              <p className="times-intel-prose">{analytics.monthlyTrendDetail}</p>
              <p className="times-intel-evidence">
                Silence: {analytics.noResponseCount} unanswered (
                {fmtPct(analytics.silenceRatePct)}) · Rejections:{' '}
                {analytics.rejections}
              </p>
            </div>

            <div className="times-intel-block times-intel-block-ruled">
              <h3 className="times-classified-kicker">
                III. Primary Cause Hypothesis · {interpLabel}
              </h3>
              <p className="times-intel-prose">{report.autopsyHypothesis}</p>
              <p className="times-intel-evidence">{report.autopsyEvidence}</p>
            </div>
          </section>
        </div>

        <footer className="times-classified-colophon">
          Funnel counts are observed facts · Cause hypothesis is an editorial
          interpretation of market filtering, never a judgement on effort.
        </footer>
      </article>
    </div>
  )
}

export function CareerPrescriptionPage({
  entry,
  report,
  editionBadge,
  usedFallback,
}: CareerIntelPageProps) {
  const sourceLabel =
    usedFallback || !report.validatedByModel
      ? 'House-style prescription (computed from your 2026 ledger)'
      : 'Evidence-validated prescription (gpt-5.4-mini · archived in Netlify Database)'

  return (
    <div
      className="times-contact times-contact-paper-wrap times-intel-wrap"
      role="region"
      aria-label="2027 Career Prescription newspaper page"
    >
      <article className="times-classified-sheet broadsheet-paper-surface times-intel-sheet">
        <header className="times-classified-header times-intel-header">
          <div className="times-classified-meta-row">
            <span>The Rozgar Times · 2027 Editorial Desk</span>
            <span>{editionBadge ?? 'Year-end edition'}</span>
          </div>
          <div className="times-intel-title-row">
            <h2 className="times-classified-headline">
              2027 Career Prescription: Three Moves From Your Ledger
            </h2>
            <p className="times-classified-byline">
              <strong>{entry.display_name}</strong>
              {entry.dream_role ? ` · Target: ${entry.dream_role}` : ''}
              {entry.top_skill ? ` · Anchored on ${entry.top_skill}` : ''}
            </p>
          </div>
        </header>

        <ol className="times-intel-three-cols" aria-label="Three next moves">
          {report.prescriptions.slice(0, 3).map((item, idx) => (
            <li key={item.category} className="times-intel-col-item">
              <span className="times-intel-col-num">
                Move 0{idx + 1} · {item.title}
              </span>
              <p className="times-intel-prose">{item.action}</p>
              <p className="times-intel-evidence">{item.evidenceMetric}</p>
            </li>
          ))}
        </ol>

        <footer className="times-classified-colophon">
          {sourceLabel} · Revisit anytime via this edition&apos;s share link.
        </footer>
      </article>
    </div>
  )
}

export function ParallelUniversePage({
  entry,
  report,
  editionBadge,
}: CareerIntelPageProps) {
  const strategies = buildParallelStrategies(
    report.analytics,
    entry.dream_role,
    entry.top_skill,
  )

  return (
    <div
      className="times-contact times-contact-paper-wrap times-intel-wrap"
      role="region"
      aria-label="Parallel universe strategies newspaper page"
    >
      <article className="times-classified-sheet broadsheet-paper-surface times-intel-sheet">
        <header className="times-classified-header times-intel-header">
          <div className="times-classified-meta-row">
            <span>The Rozgar Times · Alternate Editions</span>
            <span>{editionBadge ?? 'Year-end edition'}</span>
          </div>
          <div className="times-intel-title-row">
            <h2 className="times-classified-headline">
              Parallel Editions: Three Ways 2026 Could Have Run
            </h2>
            <p className="times-classified-byline">
              Edition A records observed reality · Editions B &amp; C are
              illustrative simulation ranges, <strong>not predictions</strong> —
              no outcome is guaranteed.
            </p>
          </div>
        </header>

        <div
          className="times-intel-three-cols"
          aria-label="Three alternate newspaper front pages"
        >
          {strategies.map((strat) => (
            <section
              key={strat.id}
              className={`times-intel-col-item times-parallel-col ${
                strat.isActual ? 'times-parallel-actual' : ''
              }`}
            >
              <div className="times-parallel-mini-masthead">
                <span className="times-parallel-masthead-title">
                  The Rozgar Times
                </span>
                <span className="times-parallel-kicker">{strat.kicker}</span>
              </div>
              <h3 className="times-parallel-headline">{strat.headline}</h3>
              <dl className="times-parallel-dl">
                <div>
                  <dt>Dispatch</dt>
                  <dd>{strat.volumeLabel}</dd>
                </div>
                <div>
                  <dt>Interviews</dt>
                  <dd>{strat.projectedInterviewsRange}</dd>
                </div>
                <div>
                  <dt>Offers</dt>
                  <dd>{strat.projectedOffersRange}</dd>
                </div>
              </dl>
              <p className="times-intel-evidence">
                <strong>Assumptions:</strong> {strat.assumptions}
              </p>
              <p className="times-parallel-note">{strat.note}</p>
            </section>
          ))}
        </div>

        <footer className="times-classified-colophon">
          Simulation ranges use transparent multipliers over your observed 2026
          rate · Not a forecast or guarantee of hiring outcomes.
        </footer>
      </article>
    </div>
  )
}

export interface CareerReportPrintSheetProps extends CareerIntelPageProps {
  scanUrl: string
  qrDataUrl: string
  colophonText: string
}

/**
 * Print-only A4 broadsheet supplement rendered for `Print career report PDF`.
 * Hidden on screen; shown only when `body.printing-career-report` is active during `@media print`.
 */
export function CareerReportPrintSheet({
  entry,
  report,
  editionBadge,
  usedFallback,
  scanUrl,
  qrDataUrl,
  colophonText,
}: CareerReportPrintSheetProps) {
  const { analytics } = report
  const strategies = buildParallelStrategies(
    analytics,
    entry.dream_role,
    entry.top_skill,
  )
  const apps = Math.max(1, analytics.applications)
  const funnelRows = [
    {
      label: 'Applications dispatched',
      count: analytics.applications,
      pct: analytics.applications > 0 ? 100 : 0,
    },
    {
      label: 'Logged responses',
      count: analytics.responseCount,
      pct: analytics.responseRatePct ?? 0,
    },
    {
      label: 'Live interviews reached',
      count: analytics.interviews,
      pct: analytics.interviewRatePct ?? 0,
    },
    {
      label: 'Offers closed',
      count: analytics.offers,
      pct: analytics.offerPerAppPct ?? 0,
    },
  ]

  return (
    <section
      className="times-career-print-sheet"
      aria-hidden="true"
    >
      <header className="times-career-print-header">
        <div className="times-classified-meta-row">
          <span>LAHORE, DECEMBER 2026 · CAREER INTELLIGENCE SUPPLEMENT</span>
          <span>{editionBadge ?? 'Year-end edition'}</span>
        </div>
        <h1 className="times-career-print-masthead">The Rozgar Times</h1>
        <p className="times-classified-byline">
          <strong>{entry.display_name}</strong>
          {entry.role ? ` · ${entry.role}` : ''}
          {entry.dream_role ? ` → ${entry.dream_role}` : ''}
          {entry.top_skill ? ` · Skill: ${entry.top_skill}` : ''}
        </p>
      </header>

      <div className="times-career-print-section">
        <h2 className="times-classified-kicker">
          I. Career X-Ray — Observed Facts &amp;{' '}
          {usedFallback || !report.validatedByModel
            ? 'House-style Interpretation'
            : 'AI Interpretation (gpt-5.4-mini)'}
        </h2>
        <div className="times-intel-grid">
          <table className="times-intel-table">
            <tbody>
              <tr>
                <th scope="row">Applications sent</th>
                <td>{analytics.applications.toLocaleString()}</td>
              </tr>
              <tr>
                <th scope="row">Observed response rate</th>
                <td>
                  {fmtPct(analytics.responseRatePct)} ({analytics.responseCount})
                </td>
              </tr>
              <tr>
                <th scope="row">Interview rate</th>
                <td>
                  {fmtPct(analytics.interviewRatePct)} ({analytics.interviews})
                </td>
              </tr>
              <tr>
                <th scope="row">Offer rate (of interviews)</th>
                <td>
                  {fmtPct(analytics.offerRatePct)} ({analytics.offers})
                </td>
              </tr>
              <tr>
                <th scope="row">Silence rate</th>
                <td>
                  {fmtPct(analytics.silenceRatePct)} ({analytics.noResponseCount})
                </td>
              </tr>
            </tbody>
          </table>
          <div>
            <p className="times-intel-prose">{report.xrayInterpretation}</p>
            <p className="times-intel-evidence">{report.xrayEvidence}</p>
            <p className="times-intel-prose" style={{ marginTop: '6px' }}>
              {report.skillGapNote}
            </p>
            <p className="times-intel-evidence">{report.skillGapEvidence}</p>
          </div>
        </div>
      </div>

      <div className="times-career-print-section">
        <h2 className="times-classified-kicker">
          II. Application Autopsy — Observed Funnel &amp; Non-Blaming Hypothesis
        </h2>
        <div className="times-intel-grid">
          <ul className="times-autopsy-funnel">
            {funnelRows.map((row) => (
              <li key={row.label} className="times-autopsy-row">
                <div className="times-autopsy-row-head">
                  <span>{row.label}</span>
                  <strong>
                    {row.count.toLocaleString()} ({row.pct}%)
                  </strong>
                </div>
                <div className="times-autopsy-track">
                  <span
                    className="times-autopsy-bar"
                    style={{
                      width: `${
                        analytics.applications > 0
                          ? Math.max(
                              row.count > 0 ? 4 : 0,
                              Math.min(100, (row.count / apps) * 100),
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div>
            <p className="times-intel-prose">{report.autopsyHypothesis}</p>
            <p className="times-intel-evidence">{report.autopsyEvidence}</p>
          </div>
        </div>
      </div>

      <div className="times-career-print-section">
        <h2 className="times-classified-kicker">
          III. 2027 Career Prescription — Three Evidence-Tied Moves
        </h2>
        <ol className="times-intel-three-cols">
          {report.prescriptions.slice(0, 3).map((item, idx) => (
            <li key={item.category} className="times-intel-col-item">
              <span className="times-intel-col-num">
                Move 0{idx + 1} · {item.title}
              </span>
              <p className="times-intel-prose">{item.action}</p>
              <p className="times-intel-evidence">{item.evidenceMetric}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="times-career-print-section">
        <h2 className="times-classified-kicker">
          IV. Parallel Editions — Reality vs Illustrative Simulations (Not Predictions)
        </h2>
        <div className="times-intel-three-cols">
          {strategies.map((strat) => (
            <div key={strat.id} className="times-intel-col-item">
              <span className="times-parallel-kicker">{strat.kicker}</span>
              <strong className="times-parallel-headline">{strat.headline}</strong>
              <p className="times-intel-prose">
                {strat.volumeLabel} · {strat.projectedInterviewsRange} ·{' '}
                {strat.projectedOffersRange}
              </p>
              <p className="times-intel-evidence">
                Assumptions: {strat.assumptions}
              </p>
            </div>
          ))}
        </div>
      </div>

      <footer className="times-career-print-footer">
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="Edition QR code"
            className="times-career-print-qr"
          />
        )}
        <div>
          <p className="times-intel-evidence">
            {editionBadge ?? 'Year-end edition'} · {scanUrl}
          </p>
          <p className="times-intel-evidence">{colophonText}</p>
        </div>
      </footer>
    </section>
  )
}
