/**
 * Post-generation safety check (MVP-12, §8.5): flag any draft sharing 12+
 * consecutive words with its source. Plain code, NOT an LLM call. Wired into
 * every path that writes a generated body (generate, regenerate, revert).
 */

export const MIN_OVERLAP_WORDS = 12;

/** Lowercase, unify smart quotes, strip punctuation → comparable word list. */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9\s']/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export type OverlapResult =
  | { flagged: false }
  | { flagged: true; words: number; phrase: string };

export function findVerbatimOverlap(
  draft: string,
  source: string,
  minWords: number = MIN_OVERLAP_WORDS
): OverlapResult {
  const draftWords = normalizeWords(draft);
  const sourceWords = normalizeWords(source);
  if (draftWords.length < minWords || sourceWords.length < minWords) {
    return { flagged: false };
  }

  // Index every minWords-shingle of the source by its start positions.
  const shingles = new Map<string, number[]>();
  for (let i = 0; i + minWords <= sourceWords.length; i++) {
    const key = sourceWords.slice(i, i + minWords).join(" ");
    const positions = shingles.get(key);
    if (positions) positions.push(i);
    else shingles.set(key, [i]);
  }

  // Slide over the draft; on a hit, extend to the longest shared run.
  let best: { start: number; length: number } | null = null;
  for (let i = 0; i + minWords <= draftWords.length; i++) {
    const key = draftWords.slice(i, i + minWords).join(" ");
    const positions = shingles.get(key);
    if (!positions) continue;

    for (const position of positions) {
      let length = minWords;
      while (
        i + length < draftWords.length &&
        position + length < sourceWords.length &&
        draftWords[i + length] === sourceWords[position + length]
      ) {
        length += 1;
      }
      if (!best || length > best.length) best = { start: i, length };
    }
  }

  if (!best) return { flagged: false };
  return {
    flagged: true,
    words: best.length,
    phrase: draftWords.slice(best.start, best.start + best.length).join(" "),
  };
}

/** Ready-to-store column values for the drafts table. */
export function overlapFlag(
  draft: string,
  source: string
): { flagged: boolean; flag_reason: string | null } {
  const result = findVerbatimOverlap(draft, source);
  if (!result.flagged) return { flagged: false, flag_reason: null };
  const phrase =
    result.phrase.length > 140 ? `${result.phrase.slice(0, 139)}…` : result.phrase;
  return {
    flagged: true,
    flag_reason: `Shares ${result.words} consecutive words with the source article: "${phrase}"`,
  };
}
