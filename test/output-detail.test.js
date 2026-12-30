/**
 * Output detail: map a textarea caret or selection back to one word.
 * Run with: node test/output-detail.test.js
 */

import { formatYueJyutping } from '../js/format/yue.format.js';
import { formatAsJSON, formatAsCSV, formatRubyReading, listReadings } from '../js/format-display.js';
import { locateOutputWords, rubyDetailHits, wordAtRange } from '../js/output-detail.js';

const results = { passed: 0, failed: 0 };

function assert(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    results.passed++;
    console.log(`✓ ${name}`);
  } else {
    results.failed++;
    console.log(`✗ ${name}`);
    console.log(`  Expected: ${JSON.stringify(expected)}`);
    console.log(`  Actual:   ${JSON.stringify(actual)}`);
  }
}

const helloIPA = '/nei˩˧ hou˧˥/, /lei˩˧ hou˧˥/';
const goodIPA = '/hou˧˥/';
const pairs = [['你好', helloIPA], ['好', goodIPA]];

const text = '( 你好 /nei5 hou2/, /lei5 hou2/ ) ( 好 /hou2/ )';
const textSpans = locateOutputWords(text, pairs, formatYueJyutping, 'text');

console.log('\n=== Text + IPA ===');
assert('two groups', textSpans.map((s) => s.word), ['你好', '好']);
assert('你好 readings', textSpans[0].readings, ['nei5 hou2', 'lei5 hou2']);
assert('好 reading', textSpans[1].readings, ['hou2']);
assert('readings have no slash', textSpans[0].readings.some((r) => r.includes('/')), false);

const helloSpan = textSpans[0];
assert('click on 你', wordAtRange(textSpans, text.indexOf('你'), text.indexOf('你'))?.word, '你好');
assert('click on the second reading', wordAtRange(textSpans, text.indexOf('lei5'), text.indexOf('lei5'))?.word, '你好');
assert('click on 好 in the second group', wordAtRange(textSpans, text.lastIndexOf('好'), text.lastIndexOf('好'))?.word, '好');
const gap = text.indexOf(') (') + 1;
assert('click in the gap hides', wordAtRange(textSpans, gap, gap), null);

const selStart = text.indexOf('你好');
const selEnd = text.indexOf(')', selStart) + 1;
assert('selection inside 你好', wordAtRange(textSpans, selStart, selEnd)?.word, '你好');
assert('selection covering both groups uses the first', wordAtRange(textSpans, helloSpan.start, textSpans[1].end)?.word, '你好');

console.log('\n=== IPA only ===');
const ipaText = '/nei5 hou2/, /lei5 hou2/ /hou2/';
const ipaSpans = locateOutputWords(ipaText, pairs, formatYueJyutping, 'ipa');
assert('ipa groups', ipaSpans.map((s) => s.word), ['你好', '好']);
assert('click inside first IPA', wordAtRange(ipaSpans, ipaText.indexOf('lei5'), ipaText.indexOf('lei5'))?.word, '你好');
assert('click inside second IPA', wordAtRange(ipaSpans, ipaText.lastIndexOf('hou2'), ipaText.lastIndexOf('hou2'))?.word, '好');

console.log('\n=== JSON and CSV keep every reading ===');
const json = formatAsJSON(pairs, formatYueJyutping);
const jsonSpans = locateOutputWords(json, pairs, formatYueJyutping, 'json');
assert('json words', jsonSpans.map((s) => s.word), ['你好', '好']);
assert('json 你好 readings', jsonSpans[0].readings, ['nei5 hou2', 'lei5 hou2']);
assert('json formatted is the first reading', JSON.parse(json)[0].formatted, 'nei5 hou2');
assert('json formatted has no leading slash', JSON.parse(json)[0].formatted.includes('/'), false);
const wordKey = json.indexOf('"word": "你好"');
assert('click the JSON word field', wordAtRange(jsonSpans, wordKey, wordKey)?.word, '你好');
const formattedKey = json.indexOf('"formatted": "nei5 hou2"');
assert('click the JSON formatted field', wordAtRange(jsonSpans, formattedKey, formattedKey)?.word, '你好');

const csv = formatAsCSV(pairs, formatYueJyutping);
const csvSpans = locateOutputWords(csv, pairs, formatYueJyutping, 'csv');
assert('csv 你好 readings', csvSpans[0].readings, ['nei5 hou2', 'lei5 hou2']);
assert('listReadings matches', listReadings(helloIPA, formatYueJyutping), ['nei5 hou2', 'lei5 hou2']);

console.log('\n=== Ruby annotation stays on the first reading ===');
assert('ruby shows the first reading only', formatRubyReading(helloIPA, formatYueJyutping), 'nei5 hou2');
const rubyHits = rubyDetailHits([['你好', helloIPA], ['，', null], ['好', goodIPA]], formatYueJyutping);
assert('ruby detail keeps every reading', rubyHits[0], { word: '你好', readings: ['nei5 hou2', 'lei5 hou2'] });
assert('unmatched ruby item has no detail', rubyHits[1], null);
assert('second ruby word', rubyHits[2], { word: '好', readings: ['hou2'] });

console.log('\n========================================');
console.log(`Results: ${results.passed} passed, ${results.failed} failed`);
console.log('========================================');
if (results.failed > 0) process.exit(1);
