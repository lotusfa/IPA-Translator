/**
 * Display format utilities for IPA translation output.
 * Pure functions — no DOM dependency. Reusable by agent.html and ipa-index-page.js.
 */

/**
 * Dictionary IPA is often already delimited, e.g. "/nei˩˧/".
 * Wrapping that again makes "//nei˩˧//", and a lazy /(.+?)/ capture
 * then keeps a stray leading slash ("/nei5").
 */
function prepareIPAForFormatter(ipa) {
  const text = String(ipa);
  if (text.includes('/')) return text;
  return `/${text}/`;
}

/**
 * Pull the text inside /.../ pairs. Slashes are delimiters, not IPA.
 * firstOnly keeps the first reading. Dictionary entries list alternatives as
 * "/reading1/, /reading2/", and a reading may itself contain spaces.
 */
function extractFormattedIPA(formatted, firstOnly = false) {
  const parts = [];
  const re = /\/([^/]+)\//g;
  let match;
  while ((match = re.exec(formatted)) !== null) {
    parts.push(match[1]);
    if (firstOnly) break;
  }
  return parts.length ? parts.join(' ') : formatted;
}

/** IPA as it appears in the output, including slash delimiters. */
export function formatDisplayedIPA(ipa, formatter) {
  if (!ipa) return '';
  const prepared = prepareIPAForFormatter(ipa);
  return formatter ? formatter(prepared) : prepared;
}

/** Every pronunciation in a dictionary value, without slash delimiters. */
export function listReadings(ipa, formatter) {
  if (!ipa) return [];
  const parts = [];
  const re = /\/([^/]+)\//g;
  const source = formatDisplayedIPA(ipa, formatter);
  let match;
  while ((match = re.exec(source)) !== null) parts.push(match[1]);
  return parts.length ? parts : [String(ipa)];
}

/**
 * One ruby annotation: the first pronunciation, without slash delimiters.
 * "/nei˩˧ hou˧˥/, /lei˩˧ hou˧˥/" → "nei5 hou2" under Jyutping.
 */
export function formatRubyReading(ipa, formatter) {
  if (!ipa) return ipa;
  const source = formatter ? formatter(prepareIPAForFormatter(ipa)) : String(ipa);
  return extractFormattedIPA(source, true);
}

/**
 * Apply a formatter function to each pair's IPA value.
 * Runs the formatter on slash-delimited IPA and keeps the first reading,
 * without slash delimiters. Alternate readings stay out of this value.
 * When there is no formatter, pairs are returned unchanged.
 */
export function formatPairIPAs(pairs, formatter) {
  if (!formatter) return pairs;
  return pairs.map(([word, ipa]) => {
    if (!ipa) return [word, ipa];
    const formatted = formatter(prepareIPAForFormatter(ipa));
    return [word, extractFormattedIPA(formatted, true)];
  });
}

/**
 * Format pairs as a JSON array of {word, ipa, formatted} objects.
 */
export function formatAsJSON(pairs, formatter) {
  const formattedPairs = formatPairIPAs(pairs, formatter);
  const output = pairs.map(([word, ipa], i) => ({
    word,
    ipa: ipa || '',
    formatted: (formattedPairs[i] || [])[1] || ''
  }));
  return JSON.stringify(output, null, 2);
}

/**
 * Format pairs as CSV with header row.
 */
export function formatAsCSV(pairs, formatter) {
  const formattedPairs = formatPairIPAs(pairs, formatter);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = ['"word","ipa","formatted"'];
  for (let i = 0; i < pairs.length; i++) {
    const [word, ipa] = pairs[i];
    rows.push([q(word), q(ipa || ''), q((formattedPairs[i] || [])[1] || '')].join(','));
  }
  return rows.join('\n');
}

/**
 * Strip HTML tags from formatted text output.
 */
export function stripHTML(text) {
  return text.replace(/<[^>]+>/g, '');
}
