import type { CareerReport, WrappedEntry } from '../../types/wrapped'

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
