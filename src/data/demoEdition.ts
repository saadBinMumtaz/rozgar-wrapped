import type { WrappedResponse } from '../types/wrapped'
import { DEMO_MONTHLY } from './demoMonthly'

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
    persona: 'The Quiet Powerhouse',
    monthly_data: DEMO_MONTHLY,
    is_public: true,
    narrative: {
      persona: 'The Quiet Powerhouse',
      personaLine:
        'Ayesha turned 214 late-night tabs and rock-solid TypeScript craft into the exact yes that mattered.',
      numbersLine:
        '214 applications, 19 interviews, and 1 offer — you treated the search like an engineering problem and solved it.',
      ratioLine:
        '61 rejections stung, yet 19 hiring teams wanted you in the room; every no was just clearing space for the right fit.',
      peakLine:
        'March tested your patience, but by October your momentum caught fire and everything clicked into place.',
      letter:
        'Dear Ayesha, writing to you from the desk of a Product Engineer who still smiles when strict TypeScript catches a bug early. I remember how heavy March felt after another quiet inbox week. Thank you for not folding. Every single one of those 214 applications sharpened how you talk about product trade-offs, and that October breakthrough changed our trajectory. You were never behind — you were building the foundation we stand on today.',
      nextMove:
        'In 2027, turn your TypeScript instincts into end-to-end product ownership: ship one user-facing feature from spec to metrics in your first 90 days.',
    },
  },
  narrative: {
    persona: 'The Quiet Powerhouse',
    personaLine:
      'Ayesha turned 214 late-night tabs and rock-solid TypeScript craft into the exact yes that mattered.',
    numbersLine:
      '214 applications, 19 interviews, and 1 offer — you treated the search like an engineering problem and solved it.',
    ratioLine:
      '61 rejections stung, yet 19 hiring teams wanted you in the room; every no was just clearing space for the right fit.',
    peakLine:
      'March tested your patience, but by October your momentum caught fire and everything clicked into place.',
    letter:
      'Dear Ayesha, writing to you from the desk of a Product Engineer who still smiles when strict TypeScript catches a bug early. I remember how heavy March felt after another quiet inbox week. Thank you for not folding. Every single one of those 214 applications sharpened how you talk about product trade-offs, and that October breakthrough changed our trajectory. You were never behind — you were building the foundation we stand on today.',
    nextMove:
      'In 2027, turn your TypeScript instincts into end-to-end product ownership: ship one user-facing feature from spec to metrics in your first 90 days.',
  },
}
