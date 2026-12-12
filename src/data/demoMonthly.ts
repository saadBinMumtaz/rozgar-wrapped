import type { MonthlyPair } from '../types/wrapped'

/**
 * Sample monthly figures for the demo entry only (slug "demo").
 * They sum to the demo entry totals (214 applications, 19 interviews) and
 * are always labelled "Sample figures" wherever they are shown.
 * March is the hardest month, October the peak month.
 */
export const DEMO_MONTHLY: MonthlyPair[] = [
  [12, 0], // Jan
  [15, 1], // Feb
  [9, 0], // Mar
  [14, 1], // Apr
  [17, 1], // May
  [20, 2], // Jun
  [18, 1], // Jul
  [22, 2], // Aug
  [26, 3], // Sep
  [31, 5], // Oct
  [17, 2], // Nov
  [13, 1], // Dec
]
