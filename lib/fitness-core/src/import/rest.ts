/**
 * The rest between rounds written in a workout's text, in seconds: "Rest 1 min", "Resting 1:30 between each round",
 * "rest 90 seconds", "Rest 2 minutes 30 seconds", "rest for 3 minutes". Undefined when no timed rest is written
 * ("rest as needed" has none). `lineStart`: only a rest at the start of a line counts.
 */
export function restSecIn(text: string, lineStart = false): number | undefined {
  const re = new RegExp(`${lineStart ? '(?:^|\\n)\\s*' : '\\b'}rest(?:ing)?(?: for)?:?\\s+(?:(\\d+):(\\d\\d)\\b|(\\d+(?:\\.\\d+)?)\\s*(minutes?|mins?|seconds?|secs?|m|s)\\b(?:,?\\s*(?:and\\s+)?(\\d+)\\s*(?:seconds?|secs?|s)\\b)?)`, 'i');
  const m = text.match(re);
  if (!m) return undefined;
  if (m[1]) return Number(m[1]) * 60 + Number(m[2]);
  const n = Number(m[3]), unit = m[4]!.toLowerCase();
  const sec = unit.startsWith('m') ? n * 60 + Number(m[5] ?? 0) : n;
  return sec > 0 ? Math.round(sec) : undefined;
}
