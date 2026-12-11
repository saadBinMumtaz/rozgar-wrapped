INSERT INTO wrapped_entries (
  slug,
  display_name,
  role,
  dream_role,
  applications,
  interviews,
  rejections,
  offers,
  hardest_month,
  peak_month,
  top_skill,
  persona,
  narrative,
  is_public
)
VALUES (
  'demo',
  'Ayesha',
  'Junior Developer',
  'Product Engineer',
  214,
  19,
  61,
  1,
  'March',
  'October',
  'TypeScript',
  'The Quiet Powerhouse',
  '{
    "persona": "The Quiet Powerhouse",
    "personaLine": "Ayesha turned 214 late-night tabs and rock-solid TypeScript craft into the exact yes that mattered.",
    "numbersLine": "214 applications, 19 interviews, and 1 offer — you treated the search like an engineering problem and solved it.",
    "ratioLine": "61 rejections stung, yet 19 hiring teams wanted you in the room; every no was just clearing space for the right fit.",
    "peakLine": "March tested your patience, but by October your momentum caught fire and everything clicked into place.",
    "letter": "Dear Ayesha, writing to you from the desk of a Product Engineer who still smiles when strict TypeScript catches a bug early. I remember how heavy March felt after another quiet inbox week. Thank you for not folding. Every single one of those 214 applications sharpened how you talk about product trade-offs, and that October breakthrough changed our trajectory. You were never behind — you were building the foundation we stand on today.",
    "nextMove": "In 2027, turn your TypeScript instincts into end-to-end product ownership: ship one user-facing feature from spec to metrics in your first 90 days."
  }'::jsonb,
  true
)
ON CONFLICT (slug) DO NOTHING;
