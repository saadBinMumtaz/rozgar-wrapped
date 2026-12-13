export function pluralLabel(
  count: number,
  singular: string,
  plural?: string,
): string {
  return count === 1 ? singular : (plural ?? `${singular}S`)
}

const AN_ACRONYMS = /^(ai|ml|nlp|sre|seo|hr|it|ios|mba|rpa|erp|llm|sql|html|xml|sdk|api)\b/i
const A_EXCEPTIONS = /^(uni|use|user|uk|eu|euro|one|once|ui|ux|ubiquit|util|utop)/i
const AN_SILENT_H = /^(hour|hourly|honest|honor|honour|heir|herb)/i

/** Returns "an" or "a" matching the spoken sound of the following word. */
export function indefiniteArticle(phrase: string): 'a' | 'an' {
  const firstWord = phrase.trim().replace(/^[^a-zA-Z0-9]+/, '').split(/[\s/-]+/)[0] ?? ''
  if (!firstWord) return 'a'
  if (AN_ACRONYMS.test(firstWord) || AN_SILENT_H.test(firstWord)) return 'an'
  if (A_EXCEPTIONS.test(firstWord)) return 'a'
  return /^[aeiou]/i.test(firstWord) ? 'an' : 'a'
}
