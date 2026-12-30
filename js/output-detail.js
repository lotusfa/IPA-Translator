/**
 * Map a caret or selection in the output textarea back to one dictionary word.
 * The textarea text is left as the translator produced it.
 */

import { formatDisplayedIPA, listReadings } from './format-display.js';

/**
 * @param {string} text - Current textarea contents
 * @param {Array<[string, string|null]>} pairs - Matched [word, ipa] pairs, in order
 * @param {function|null} formatter
 * @param {'text'|'ipa'|'json'|'csv'} mode
 * @returns {{ start: number, end: number, word: string, readings: string[] }[]}
 */
export function locateOutputWords(text, pairs, formatter, mode) {
  if (!text || !pairs) return [];
  if (mode === 'json') return locateJSON(text, pairs, formatter);
  if (mode === 'csv') return locateCSV(text, pairs, formatter);
  if (mode === 'ipa') return locateIPA(text, pairs, formatter);
  return locateText(text, pairs, formatter);
}

/**
 * Word covering a caret, or the first word a range overlaps.
 * A caret at `end` (just after the group) does not belong to that group.
 */
export function wordAtRange(spans, start, end) {
  if (!spans || start == null || end == null) return null;
  const a = Math.min(start, end);
  const b = Math.max(start, end);
  if (a === b) return spans.find((span) => a >= span.start && a < span.end) || null;
  return spans.find((span) => a < span.end && b > span.start) || null;
}

/**
 * One detail hit per ruby item, aligned with the pair index.
 * Null when that item has no dictionary reading. The annotation still
 * shows only the first reading; this list is for the detail row.
 */
export function rubyDetailHits(pairs, formatter) {
  if (!pairs) return [];
  return pairs.map(([word, ipa]) => {
    if (!word || ipa == null) return null;
    return { word, readings: listReadings(ipa, formatter) };
  });
}

function entry(start, end, word, ipa, formatter) {
  return { start, end, word, readings: listReadings(ipa, formatter) };
}

function locateText(text, pairs, formatter) {
  const spans = [];
  let from = 0;
  for (const [word, ipa] of pairs) {
    if (!word) continue;
    const wordAt = text.indexOf(word, from);
    if (wordAt === -1) continue;
    if (ipa == null) {
      from = wordAt + word.length;
      continue;
    }
    const open = text.lastIndexOf('(', wordAt);
    const start = open >= from ? open : wordAt;
    const close = text.indexOf(')', wordAt);
    const end = close === -1 ? wordAt + word.length : close + 1;
    spans.push(entry(start, end, word, ipa, formatter));
    from = end;
  }
  return spans;
}

function locateIPA(text, pairs, formatter) {
  const spans = [];
  let from = 0;
  for (const [word, ipa] of pairs) {
    if (!ipa) continue;
    const needle = formatDisplayedIPA(ipa, formatter);
    if (!needle) continue;
    const start = text.indexOf(needle, from);
    if (start === -1) continue;
    const end = start + needle.length;
    spans.push(entry(start, end, word, ipa, formatter));
    from = end;
  }
  return spans;
}

function locateJSON(text, pairs, formatter) {
  const spans = [];
  let from = 0;
  for (const [word, ipa] of pairs) {
    if (ipa == null) continue;
    const needle = `"word": ${JSON.stringify(word)}`;
    const wordAt = text.indexOf(needle, from);
    if (wordAt === -1) continue;
    const open = text.lastIndexOf('{', wordAt);
    const close = text.indexOf('}', wordAt);
    if (open === -1 || close === -1) continue;
    spans.push(entry(open, close + 1, word, ipa, formatter));
    from = close + 1;
  }
  return spans;
}

function locateCSV(text, pairs, formatter) {
  const lines = text.split('\n');
  if (lines.length < 2) return [];
  const spans = [];
  let offset = lines[0].length + 1;
  const matched = pairs.filter((pair) => pair[1] != null);
  for (let i = 0; i < matched.length && i + 1 < lines.length; i++) {
    const line = lines[i + 1];
    const [word, ipa] = matched[i];
    if (line) spans.push(entry(offset, offset + line.length, word, ipa, formatter));
    offset += line.length + 1;
  }
  return spans;
}
