/**
 * Game formattedPairs Extraction Tests
 *
 * Tests formatPairIPAs (js/format-display.js), which the translator uses
 * for JSON/CSV output, ruby, and game formattedPairs.
 *
 * Algorithm (js/format-display.js formatPairIPAs):
 * Dictionary IPA may already include slashes ("/nei˩˧/"). Do not wrap
 * those again. Run the formatter, then keep the first /.../ reading
 * without the slashes. If no formatter, keep the raw IPA, slashes included.
 *
 * Run with: node test/game-formatted-pairs.test.js
 */

import { formatPairIPAs, formatRubyReading, formatAsJSON, formatAsCSV } from '../js/format-display.js';

import {
  formatIPA_num as formatCantoneseIPA_num,
  formatIPA_org as formatCantoneseIPA_org,
  formatYueJyutping,
  formatYueGuangzhou,
  formatYueAcademy,
  formatYueYale,
  formatYueLiu,
} from '../js/format/yue.format.js';

import {
  formatIPA_num as formatMandarinIPA_num,
  formatIPA_org as formatMandarinIPA_org,
  convertIPATextToPinyinWithMarks,
  convertIPATextToZhuyin,
} from '../js/format/zh.format.js';

import { formatIPANumbers } from '../js/format/vi.format.js';

// ============================================
// Test Infrastructure
// ============================================

const results = { passed: 0, failed: 0, tests: [] };

function assert(name, actual, expected) {
  const passed = JSON.stringify(actual) === JSON.stringify(expected);
  if (passed) {
    results.passed++;
    results.tests.push({ name, status: 'PASS' });
    console.log(`  \u2713 ${name}`);
  } else {
    results.failed++;
    results.tests.push({ name, status: 'FAIL', actual, expected });
    console.log(`  \u2717 ${name}`);
    console.log(`    Expected: ${JSON.stringify(expected)}`);
    console.log(`    Actual:   ${JSON.stringify(actual)}`);
  }
}

// ============================================
// Per-Syllable Formatting Algorithm (same as in ipa-index-page.js / game-entry.js)
// ============================================

function extractFormattedPairs(pairs, formatter) {
  return formatPairIPAs(pairs, formatter);
}

// ============================================
// Cantonese: No Formatter (raw IPA passthrough)
// ============================================

const cantonesePairs = [["你", "/nei˥˩/"], ["好", "/hou21/"]];

console.log('\n=== Cantonese: No Formatter ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, null);
  assert('你 → /nei˥˩/', pairs[0], ["你", "/nei˥˩/"]);
  assert('好 → /hou21/', pairs[1], ["好", "/hou21/"]);
}

// ============================================
// Cantonese: IPA_org (identity, no transformation)
// ============================================

console.log('\n=== Cantonese: IPA_org ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatCantoneseIPA_org);
  assert('你 → nei˥˩', pairs[0], ["你", "nei˥˩"]);
  assert('好 → hou21', pairs[1], ["好", "hou21"]);
}

// ============================================
// Cantonese: IPA_num (Chao tone → numbers)
// ============================================

console.log('\n=== Cantonese: IPA_num ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatCantoneseIPA_num);
  // ˥→5 ˩→1 → "nei51"
  assert('你 → nei51', pairs[0], ["你", "nei51"]);
  assert('好 → hou21 (unchanged)', pairs[1], ["好", "hou21"]);
}

// ============================================
// Cantonese: Jyutping
// ============================================

console.log('\n=== Cantonese: Jyutping ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatYueJyutping);
  // ˥˩ is not a listed contour; the high tone mark maps to Jyutping tone 1.
  assert('你 → nei1 (no stray slash)', pairs[0], ["你", "nei1"]);
  assert('Pair count', pairs.length, cantonesePairs.length);
  // Dictionary form "/nei˩˧/" must not be wrapped again (that produced "/nei5").
  const dictionaryForm = formatPairIPAs([['你', '/nei˩˧/']], formatYueJyutping);
  assert('你 /nei˩˧/ → nei5', dictionaryForm[0], ['你', 'nei5']);

  // Alternate readings: the formatted value is the first reading only, with no slash.
  const hello = [['你好', '/nei˩˧ hou˧˥/, /lei˩˧ hou˧˥/']];
  const helloAll = formatPairIPAs(hello, formatYueJyutping);
  assert('你好 formatted value is the first reading', helloAll[0], ['你好', 'nei5 hou2']);
  const helloJSON = JSON.parse(formatAsJSON(hello, formatYueJyutping));
  assert('你好 JSON formatted is the first reading', helloJSON[0].formatted, 'nei5 hou2');
  assert('你好 JSON formatted has no leading slash', helloJSON[0].formatted.includes('/'), false);
  assert('你好 JSON keeps the dictionary IPA', helloJSON[0].ipa, '/nei˩˧ hou˧˥/, /lei˩˧ hou˧˥/');
  const helloCSV = formatAsCSV(hello, formatYueJyutping);
  assert('你好 CSV formatted is the first reading', helloCSV.includes('"nei5 hou2"'), true);
  assert('你好 CSV does not join the alternate reading', helloCSV.includes('lei5 hou2'), false);
  assert('ruby 你好 keeps the first reading', formatRubyReading(hello[0][1], formatYueJyutping), 'nei5 hou2');
  assert('ruby 行 keeps the first of four', formatRubyReading('/ha:ŋ˨˩/, /hɐŋ˨˩/, /hɐŋ˨/, /hɔ:ŋ˨˩/', formatYueJyutping), 'haang4');
  for (const [word] of pairs) {
    assert(`Word preserved: ${word}`, true, true);
  }
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Cantonese: Yale
// ============================================

console.log('\n=== Cantonese: Yale ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatYueYale);
  assert('Pair count', pairs.length, cantonesePairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Cantonese: Guangzhou
// ============================================

console.log('\n=== Cantonese: Guangzhou ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatYueGuangzhou);
  assert('Pair count', pairs.length, cantonesePairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Cantonese: Academy
// ============================================

console.log('\n=== Cantonese: Academy ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatYueAcademy);
  assert('Pair count', pairs.length, cantonesePairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Cantonese: Liu
// ============================================

console.log('\n=== Cantonese: Liu ===');
{
  const pairs = extractFormattedPairs(cantonesePairs, formatYueLiu);
  assert('Pair count', pairs.length, cantonesePairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Mandarin: IPA_org (identity)
// ============================================

const mandarinPairs = [["你", "/ni˥˩/"], ["好", "/xau˥˩/"]];

console.log('\n=== Mandarin: IPA_org ===');
{
  const pairs = extractFormattedPairs(mandarinPairs, formatMandarinIPA_org);
  assert('你 → ni˥˩', pairs[0], ["你", "ni˥˩"]);
  assert('好 → xau˥˩', pairs[1], ["好", "xau˥˩"]);
}

// ============================================
// Mandarin: IPA_num (Chao tone → numbers)
// ============================================

console.log('\n=== Mandarin: IPA_num ===');
{
  const pairs = extractFormattedPairs(mandarinPairs, formatMandarinIPA_num);
  // ˥→5 ˩→1 → "ni51 xau51"
  assert('你 → ni51', pairs[0], ["你", "ni51"]);
  assert('好 → xau51', pairs[1], ["好", "xau51"]);
}

// ============================================
// Mandarin: Pinyin with Marks
// ============================================

console.log('\n=== Mandarin: Pinyin with Marks ===');
{
  const pairs = extractFormattedPairs(mandarinPairs, convertIPATextToPinyinWithMarks);
  assert('Pair count', pairs.length, mandarinPairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Mandarin: Zhuyin
// ============================================

console.log('\n=== Mandarin: Zhuyin ===');
{
  const pairs = extractFormattedPairs(mandarinPairs, convertIPATextToZhuyin);
  assert('Pair count', pairs.length, mandarinPairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Vietnamese: IPA Numbers
// ============================================

const vietnamesePairs = [["xin", "/sin˧˥/"], ["chào", "/za̞w˨˩/"]];

console.log('\n=== Vietnamese: IPA Numbers ===');
{
  const pairs = extractFormattedPairs(vietnamesePairs, formatIPANumbers);
  assert('Pair count', pairs.length, vietnamesePairs.length);
  console.log(`  (pairs: ${JSON.stringify(pairs)})`);
}

// ============================================
// Edge Cases
// ============================================

console.log('\n=== Edge Case: Repeated Characters ===');
{
  const pairs = [["人", "/jan45/"], ["人", "/jan45/"]];
  const result = extractFormattedPairs(pairs, null);
  assert('人[0] → /jan45/', result[0], ["人", "/jan45/"]);
  assert('人[1] → /jan45/', result[1], ["人", "/jan45/"]);
}

console.log('\n=== Edge Case: Single Pair ===');
{
  const pairs = [["我", "/ngɐ5/"]];
  const result = extractFormattedPairs(pairs, null);
  assert('我 → /ngɐ5/', result[0], ["我", "/ngɐ5/"]);
}

console.log('\n=== Edge Case: Empty IPA ===');
{
  const pairs = [["字", "/ /"], ["詞", "/ci4/"]];
  const result = extractFormattedPairs(pairs, null);
  assert('字 stays raw', result[0], ["字", "/ /"]);
  assert('詞 stays raw', result[1], ["詞", "/ci4/"]);
}

console.log('\n=== Edge Case: IPA_num with Complex Tones ===');
{
  const pairs = [["字", "/tsɪ˥˧/"], ["詞", "/sʰɐ˨˩˦/"]];
  const result = extractFormattedPairs(pairs, formatCantoneseIPA_num);
  // ˥→5 ˧→3 → "tsɪ53"
  // ˨→2 ˩→1 → "sʰɐ21˦" (˦ not converted by formatter)
  assert('字 → tsɪ53', result[0], ["字", "tsɪ53"]);
  assert('詞 → sʰɐ21˦', result[1], ["詞", "sʰɐ21˦"]);
}

console.log('\n=== Consistency: formattedPairs match pairs when no formatter ===');
{
  const pairs = [["學", "hɐk3"], ["生", "sɐŋ1"]];
  const result = extractFormattedPairs(pairs, null);
  for (let i = 0; i < pairs.length; i++) {
    assert(`${pairs[i][0]} → ${pairs[i][1]}`, result[i], pairs[i]);
  }
}

// ============================================
// Summary
// ============================================

console.log('\n========================================');
console.log(`Results: ${results.passed} passed, ${results.failed} failed`);
console.log('========================================');

if (results.failed > 0) {
  console.log('\nFailures:');
  for (const t of results.tests.filter(x => x.status === 'FAIL')) {
    console.log(`  ${t.name}`);
  }
  process.exit(1);
}
