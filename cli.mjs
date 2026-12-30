#!/usr/bin/env node
/**
 * Offline CLI for IPA Translator.
 * Reuses js/agent conversion stack; loads JSON from disk (no browser).
 *
 * Usage:
 *   ./cli.sh --language cantonese "你好"
 *   node cli.mjs -l english -v US hello
 *   echo "你好" | ./cli.sh -l cantonese -f Jyutping
 *   ./cli.sh -l mandarin -v hans -f Pinyin -i in.txt -o out.txt
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  LANGUAGES,
  resolveDatabasePath,
  getValidFormats,
  getValidVariants,
} from './js/agent-lang-config.js';
import { normalizeIPAData } from './js/utils.js';
import {
  processTextCharBased,
  processTextLongestMatch,
  processKhmerText,
  processKorean,
} from './js/ipa.js';
import { formatAsJSON, formatAsCSV, stripHTML } from './js/format-display.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROCESSORS = {
  charBased: processTextCharBased,
  longestMatch: processTextLongestMatch,
  khmer: processKhmerText,
  korean: processKorean,
};
const DISPLAY = new Set(['normal', 'ipa', 'json', 'csv']);

function usage(code = 0) {
  const langs = Object.entries(LANGUAGES)
    .map(([code, lang]) => {
      const variants = lang.variants ? Object.keys(lang.variants).join(',') : '-';
      const formats = lang.formats ? Object.keys(lang.formats).join(',') : '-';
      return `  ${code.padEnd(12)} variants=[${variants}] formats=[${formats}]`;
    })
    .join('\n');
  process.stdout.write(`IPA Translator CLI — offline text → IPA / romanization

Usage:
  ./cli.sh [options] [text...]
  echo TEXT | ./cli.sh [options]
  ./cli.sh [options] -i FILE [-o FILE]

Options:
  --language, -l     Language code (required), e.g. cantonese, english
  --format, -f       Output format key (Jyutping, Pinyin, …). Omit for raw IPA
  --variant, -v      Language variant (uses language default when omitted)
  --display, -D      normal | ipa | json | csv (default: ipa)
  --input, -i FILE   Read UTF-8 text from file
  --output, -o FILE  Write result to file
  --help, -h         Show this help

Languages:
${langs}

Examples:
  ./cli.sh -l cantonese "你好"
  ./cli.sh -l cantonese -f Jyutping "你好"
  ./cli.sh -l mandarin -v hans -f Pinyin "你好"
  ./cli.sh -l english -v UK "hello world"
  printf '%s' '你好' | ./cli.sh -l cantonese -D json
`);
  process.exit(code);
}

function parseArgs(argv) {
  const opts = {
    language: null,
    format: null,
    variant: null,
    display: 'ipa',
    inputFile: null,
    outputFile: null,
    positional: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--help' || a === '-h') usage(0);
    else if (a === '--language' || a === '-l') opts.language = next();
    else if (a === '--format' || a === '-f') opts.format = next();
    else if (a === '--variant' || a === '-v') opts.variant = next();
    else if (a === '--display' || a === '-D') opts.display = String(next() || '').toLowerCase();
    else if (a === '--input' || a === '-i') opts.inputFile = next();
    else if (a === '--output' || a === '-o') opts.outputFile = next();
    else if (a.startsWith('-')) {
      process.stderr.write(`Error: unknown option ${a}\n`);
      usage(1);
    } else opts.positional.push(a);
  }
  return opts;
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

function resolveLanguageCode(code) {
  if (!code) return null;
  if (LANGUAGES[code]) return code;
  const lower = code.toLowerCase();
  if (LANGUAGES[lower]) return lower;
  return Object.keys(LANGUAGES).find((k) => k.toLowerCase() === lower) || null;
}

async function loadFormatter(lang, formatKey) {
  if (!formatKey) return null;
  if (!lang.formats) throw new Error(`Language does not support formats.`);
  if (!(formatKey in lang.formats)) {
    throw new Error(
      `Unknown format "${formatKey}". Valid: ${Object.keys(lang.formats).join(', ')}`,
    );
  }
  const formatRef = lang.formats[formatKey];
  if (!formatRef) return null; // identity / raw IPA
  const [moduleName, exportName] = formatRef.split(':');
  const modUrl = pathToFileURL(join(__dirname, 'js', 'format', moduleName)).href;
  const mod = await import(modUrl);
  if (typeof mod[exportName] !== 'function') {
    throw new Error(`Formatter export not found: ${moduleName}:${exportName}`);
  }
  return mod[exportName];
}

async function convert({ language, format, variant, display, input }) {
  const langCode = resolveLanguageCode(language);
  if (!langCode) {
    throw new Error(
      `Unknown language "${language}". Valid: ${Object.keys(LANGUAGES).join(', ')}`,
    );
  }
  const lang = LANGUAGES[langCode];
  if (!DISPLAY.has(display)) {
    throw new Error(`Invalid display "${display}". Valid: normal, ipa, json, csv`);
  }
  if (variant != null) {
    const valid = getValidVariants(langCode);
    if (!valid.length) throw new Error(`Language "${langCode}" does not have variants.`);
    if (!valid.includes(variant)) {
      throw new Error(`Unknown variant "${variant}". Valid: ${valid.join(', ')}`);
    }
  }
  if (format != null) getValidFormats(langCode); // validate via loadFormatter

  const dbRel = resolveDatabasePath(langCode, variant);
  if (!dbRel) throw new Error(`Failed to resolve database path for ${langCode}.`);
  const dbAbs = resolve(__dirname, dbRel);
  if (!existsSync(dbAbs)) throw new Error(`IPA database missing: ${dbAbs}`);
  const jsonData = JSON.parse(readFileSync(dbAbs, 'utf8'));
  const lookupTable = normalizeIPAData(jsonData);
  const processor = PROCESSORS[lang.processor];
  if (!processor) throw new Error(`Unknown processor "${lang.processor}" for ${langCode}.`);

  const formatter = await loadFormatter(lang, format);
  const procOpts = {
    input,
    lookupTable,
    allowWordSearch: lang.allowWordSearch || false,
  };
  if (lang.maxWordLength) procOpts.maxWordLength = lang.maxWordLength;

  if (display === 'json' || display === 'csv') {
    const { pairs } = processor({ ...procOpts, pairsOnly: true });
    return display === 'json'
      ? formatAsJSON(pairs, formatter)
      : formatAsCSV(pairs, formatter);
  }
  procOpts.withWords = display === 'normal';
  let result = processor(procOpts);
  if (formatter) result = formatter(result);
  return stripHTML(result);
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.language) {
  process.stderr.write('Error: --language / -l is required.\n');
  usage(1);
}

let input = '';
if (opts.inputFile) {
  if (!existsSync(opts.inputFile)) {
    process.stderr.write(`Error: input file not found: ${opts.inputFile}\n`);
    process.exit(1);
  }
  input = readFileSync(opts.inputFile, 'utf8');
} else if (opts.positional.length) {
  input = opts.positional.join(' ');
} else {
  input = await readStdin();
}
if (!input) {
  process.stderr.write('Error: no input. Pass text, -i FILE, or pipe stdin.\n');
  usage(1);
}

let out;
try {
  out = await convert({
    language: opts.language,
    format: opts.format,
    variant: opts.variant,
    display: opts.display,
    input,
  });
} catch (e) {
  process.stderr.write(`Error: ${e.message}\n`);
  process.exit(1);
}

if (opts.outputFile) {
  writeFileSync(opts.outputFile, out, 'utf8');
} else {
  process.stdout.write(out);
  if (!out.endsWith('\n')) process.stdout.write('\n');
}
