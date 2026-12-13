import type { JobClassifiedsResponse, WrappedResponse } from '../types/wrapped'
import { DEMO_MONTHLY } from './demoMonthly'

export const DEMO_SAMPLE_JOBS: JobClassifiedsResponse = {
  source: 'Sample classifieds',
  cachedAt: '2026-12-12T00:00:00.000Z',
  isSample: true,
  listings: [
    {
      title: 'Junior Product Engineer (TypeScript)',
      company: 'Sample Press Works',
      location: 'Worldwide · Remote',
      url: 'https://remotive.com/remote-jobs/software-dev',
      source: 'Sample · Remotive format',
      postedAt: '2026-12-10',
      fitReason: 'Fits: Engineering track · junior/entry level · uses TypeScript',
    },
    {
      title: 'Associate Frontend Developer',
      company: 'Sample Foundry Studio',
      location: 'Remote · Anywhere',
      url: 'https://remoteok.com/remote-dev-jobs',
      source: 'Sample · RemoteOK format',
      postedAt: '2026-12-08',
      fitReason: 'Fits: Engineering track · junior/entry level · open remote',
    },
  ],
}

/**
 * Bundled sample edition for /w/demo and /demo so the sample loads instantly
 * with zero Database or Netlify Function dependency.
 * Matches the seeded demo entry figures (214 applications, 19 interviews, 61 rejections, 1 offer).
 */
export const DEMO_EDITION: WrappedResponse = {
  slug: 'demo',
  editionNumber: null,
  archiveTotal: null,
  archivePercentile: null,
  usedFallback: false,
  entry: {
    slug: 'demo',
    display_name: 'Ayesha',
    role: 'Junior Developer',
    dream_role: 'Product Engineer',
    applications: 214,
    interviews: 19,
    rejections: 61,
    offers: 1,
    hardest_month: 'March',
    peak_month: 'October',
    top_skill: 'TypeScript',
    persona: 'October Closer',
    monthly_data: DEMO_MONTHLY,
    is_public: true,
    narrative: {
      persona: 'October Closer',
      personaLine:
        'Ayesha (Junior Developer, Lahore) sent 214 applications, converted 19 interviews (9% rate), and closed 1 offer.',
      numbersLine:
        '214 applications sent. 19 interviews booked. 61 rejections logged. 1 offer signed.',
      ratioLine:
        '61 rejections against 19 interviews — roughly one callback for every 11 applications.',
      peakLine:
        'March dropped to 9 applications and 0 callbacks; October peaked at 31 applications and 5 interviews.',
      letter:
        'Dear Ayesha, from the Product Engineer desk in 2027: your 2026 ledger records 214 applications, 19 interviews, and 61 rejections before the offer landed. March was the quietest month at 9 dispatches and zero calls. October turned the year with 31 applications and 5 interviews built on TypeScript delivery. Keep shipping measurable features.',
      nextMove:
        'In Q1 2027, own one end-to-end TypeScript feature from spec to production metrics inside your first 90 days.',
    },
  },
  narrative: {
    persona: 'October Closer',
    personaLine:
      'Ayesha (Junior Developer, Lahore) sent 214 applications, converted 19 interviews (9% rate), and closed 1 offer.',
    numbersLine:
      '214 applications sent. 19 interviews booked. 61 rejections logged. 1 offer signed.',
    ratioLine:
      '61 rejections against 19 interviews — roughly one callback for every 11 applications.',
    peakLine:
      'March dropped to 9 applications and 0 callbacks; October peaked at 31 applications and 5 interviews.',
    letter:
      'Dear Ayesha, from the Product Engineer desk in 2027: your 2026 ledger records 214 applications, 19 interviews, and 61 rejections before the offer landed. March was the quietest month at 9 dispatches and zero calls. October turned the year with 31 applications and 5 interviews built on TypeScript delivery. Keep shipping measurable features.',
    nextMove:
      'In Q1 2027, own one end-to-end TypeScript feature from spec to production metrics inside your first 90 days.',
  },
}
