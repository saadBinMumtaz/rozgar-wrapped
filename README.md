# The Rozgar Times — Rozgar Wrapped 2026

Speak or write your 2026 job hunt in Urdu or English and receive a front-page broadsheet edition, an animated fountain-pen reading, and a printable share sheet.

- **Live site:** https://rozgar-wrapped.netlify.app
- **Track:** Built for Netlify Unwrapped — Track 2

---

## 30-Second Judge Path

1. **Wait by the door (3D intro)** — On first visit (or via **Refold** in the footer), a bundled Three.js door scene plays: footsteps approach, the brass `LETTERS` flap lifts, three shoves push *The Rozgar Times* through the slot, it lands with a dust puff, and clicking the paper unfolds it into the settled broadsheet (with **Skip intro** and **Mute** in the corners).
2. **Read sample edition (30 seconds, no form needed)** — Click **Read sample edition** (`/w/demo`). It loads immediately from bundled sample data (zero Database dependency), autoplays muted visuals through the front page, Career X-Ray, Application Autopsy, 2027 Prescription, Parallel Editions, paper-plane fold, and one-screen classified end sheet.
3. **Print yours** — Click **Print yours** (`/create`). Voice (English/Urdu) and monthly CSV upload sit right at the top, required fields only on the first screen, optional details folded, and **Link only** visibility selected by default (with local owner-key deletion). Submitting streams real Press Room stages (`Deterministic Analytics` → `Netlify AI Gateway · gpt-5.4-mini` → `Netlify Database` → `/w/<slug>`).
4. **Share & Print A4** — Copy the permanent `/w/<slug>` link, scan the canonical QR code (`/w/<slug>?scan=1`), download the 2480px PNG front page (embedded fonts), or click **Print this edition** for a clean one-page A4 ink-on-white print view.

---

## How Netlify Primitives Are Load-Bearing

| Primitive | What it powers in the app | What breaks if removed |
| --- | --- | --- |
| **Netlify AI Gateway** (`gpt-5.4-mini` via `new OpenAI()`) | Receives the deterministically computed **Career Analytics Evidence Object** (`netlify/functions/_analytics.ts`) and generates each edition's persona title, Urdu line, headlines, 60–85 word future-self letter, Career X-Ray interpretation, Application Autopsy hypothesis, and 2027 Career Prescription. Every AI percentage is validated against computed metrics (rejecting invented metrics with data-backed fallbacks). Streams real stage progress from `netlify/functions/generate.ts` and falls back honestly (`"The editor used the house style"`) if upstream fails. | Editions lose personalized editorial copy, Urdu lines, future-self letters, and validated career interpretations, falling back to deterministic house-style copy. |
| **Netlify Database** (Postgres via `@netlify/database`) | Stores saved editions, optional 12-month figures, and the validated `careerReport` (`wrapped_entries`), serves the cleaned public gallery (`gallery.ts`) and live archive ledger (`stats.ts`) excluding demo/QA slugs, computes gap-free `Edition No. X` serials and archive cohort percentiles (`get-wrapped.ts`), backs permanent `/w/<slug>` share links, QR scans, and SVG social posters (`og.ts`), and caches live remote job classifieds with timestamps (`job_classifieds_cache` in `jobs.ts`). | Reader editions and career prescriptions cannot be archived or reopened via shared URLs/QR codes; serial numbers, archive ledger totals, recent editions, and cohort percentiles disappear; job classifieds lose persistent fallback caching. |

---

## Architecture & Data Flow

```text
[1. Data Input (/create)]
  Letter to the Editor (form + Web Speech API en-US/ur-PK + browser CSV upload + optional local halftone photo)
        │
        ▼ POST /.netlify/functions/generate (NDJSON stream)
[2. Deterministic Analytics → AI Gateway → Validated Report → Database]
  computeCareerAnalytics() (response/interview/offer/silence rates, best/slowest month, trend, funnel)
    → emit "Setting the type & computing career analytics"
    → emit "The editor is writing your persona & career brief" → Netlify AI Gateway (gpt-5.4-mini + Evidence Object)
    → validateAndBuildCareerReport() (rejects invented percentages, attaches deterministic evidence lines)
    → (if AI fails) emit "The editor used the house style"
    → emit "Archiving your edition"                            → Netlify Database (INSERT wrapped_entries + CTE serial + percentile)
    → emit "Off the press" + result payload
        │
        ▼ navigate to /w/<slug>
[3. Shareable Newspaper Story (TimesStage + NewspaperPage SVG + CareerIntelPages)]
  - Animated fountain-pen front page (headline, persona, totals, chronological months, Market Report chart, letter, stamp)
  - Career X-Ray (observed facts table, labelled interpretation, entered-field skill alignment)
  - Application Autopsy (observed funnel, silence rate, month pattern, non-blaming hypothesis)
  - 2027 Career Prescription (3 evidence-tied moves persisted in Database)
  - Parallel Editions (observed reality vs clearly labelled simulation ranges, not predictions)
  - 3D paper-plane fold → Classified End Sheet & Share
        │
        ▼
[4. Share & Live Classifieds]
  - Copy permanent link (/w/<slug>)
  - Download front page PNG (2480px with embedded UnifrakturMaguntia, Old Standard TT, Reenie Beanie)
  - Print this edition (clean one-page A4 ink-on-white stylesheet)
  - QR code → /w/<slug>?scan=1 (ScanChoice screen)
  - Fitting remote job classifieds ← GET /.netlify/functions/jobs (Remotive & RemoteOK, cached in Netlify Database; sample bundled for /w/demo)
  - Social poster SVG              ← GET /.netlify/functions/og?slug=<slug>
```

### Browser-Side Capabilities (Zero Extra Packages)
- **Monthly CSV upload:** Parses `month, applications, interviews` (`offers`, `replies` optional) in the browser with a downloadable template, 12-row limit, per-row validation errors, and live total updates.
- **Voice input:** Uses the browser Web Speech API (`en-US` and `ur-PK`); degrades cleanly to typing when unsupported.
- **Offline sample edition:** `/w/demo` renders from bundled sample data in `src/data/demoEdition.ts` with no Database call required.

---

## Honesty & Data Integrity

- **Sample edition labelled:** `/w/demo` is explicitly marked `Sample edition` and `Sample figures`, and never displays a fake serial number or archive percentile.
- **No invented numbers:** If a reader does not enter monthly figures, the newspaper shows real totals and skips the monthly film scenes instead of fabricating monthly bars.
- **Real job listings only:** `netlify/functions/jobs.ts` fetches open remote roles from Remotive or RemoteOK, caches them in Netlify Database with the source name and cached date, and links every listing to its original source. If both upstream APIs and cache are unavailable, the section stays hidden.
- **Honest archive standing:** Percentiles (`"More applications than X% of editions in the archive."`) are computed in SQL only when 10 or more public editions exist. Below 10, editions show `"Edition No. X of Y in the archive so far."`
- **Honest fallback:** If Netlify AI Gateway is unreachable, the Press Room and colophon state that house-style fallback copy was used.

---

## Local Development

```bash
npm install
netlify link
netlify dev
```

`netlify dev` serves the Vite frontend alongside `/.netlify/functions/*` on `http://localhost:8888`.

### Environment Variables (Injected Automatically by Netlify)
Do not commit secrets or `.env` files. When linked to a Netlify site with AI Gateway and Database enabled, Netlify injects these at runtime:

- `OPENAI_API_KEY` and `OPENAI_BASE_URL` — injected by **Netlify AI Gateway** (`new OpenAI()` is called with no arguments, model `gpt-5.4-mini`).
- `NETLIFY_DB_URL` (with `NETLIFY_DATABASE_URL` / `DATABASE_URL` fallback) — injected by **Netlify Database** (read by `@netlify/database` via `netlify/functions/_db.ts`).

---

## Credits & Licence

- **Typography:** `UnifrakturMaguntia`, `Old Standard TT`, and `Reenie Beanie` (Google Fonts).
- **Audio:** Synthesized in-browser via the Web Audio API (no external audio files; starts only after user interaction).
- **Licence:** MIT.
