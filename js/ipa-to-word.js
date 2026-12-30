/**
 * IPA / romanization → word lookup.
 * Inverts a word → IPA dictionary in the browser, using the same format converters
 * as the word → IPA pages.
 */

export function createIPAToWordIndex(options) {
  const {
    formatMapping,
    ipaFormatIds = ['IPA_org', 'IPA_num'],
    accentMap = {},
  } = options;

  const IPA_FORMATS = new Set(ipaFormatIds);
  const TONE_MARKS = /[\u02E5-\u02E9]/g;

  const exactIndex = {};
  const looseIndex = {};
  // IPA keys with the length colon removed. Used only when the normal lookup finds nothing.
  const exactNoColon = {};
  const looseNoColon = {};
  const charUse = new Map();

  function normalizeKey(text) {
    return String(text)
      .normalize('NFC')
      .replace(/\uFF1A/g, ':')
      .replace(/\u02D0/g, ':')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Treat mapped letters as the same only when matching. Displayed spellings stay unchanged.
  function matchingKey(key) {
    for (const [from, to] of Object.entries(accentMap)) key = key.split(from).join(to);
    return key;
  }

  function stripTones(key) {
    return key
      .split(' ')
      .map((syl) => syl.replace(TONE_MARKS, '').replace(/[1-6]+$/g, ''))
      .join(' ')
      .trim();
  }

  function hasTone(key) {
    return key.split(' ').some((syl) => /[\u02E5-\u02E9]/.test(syl) || /[1-6]$/.test(syl));
  }

  function ipaKeyboardVariant(key) {
    return key.replace(/kʷ/g, 'kw');
  }

  function normalizeInput(raw) {
    let text = String(raw).normalize('NFC');
    text = text.replace(/\uFF0F/g, '/');
    text = text.replace(/\/+/g, ' ');
    text = text.replace(/[()（）\[\]【】,，、;；|]/g, ' ');
    return normalizeKey(text);
  }

  function addTo(index, format, key, word, order, spelling) {
    if (!key) return;
    const map = index[format];
    if (!map.has(key)) map.set(key, []);
    const list = map.get(key);
    const existing = list.find((item) => item.word === word);
    if (!existing) list.push({ word, order, spellings: [spelling || key] });
    else if (spelling && !existing.spellings.includes(spelling)) existing.spellings.push(spelling);
  }

  function buildIndexes(lookup) {
    for (const id of Object.keys(formatMapping)) {
      exactIndex[id] = new Map();
      looseIndex[id] = new Map();
      exactNoColon[id] = new Map();
      looseNoColon[id] = new Map();
    }
    Object.entries(lookup).forEach(([word, ipa], order) => {
      if (typeof ipa !== 'string') return;
      const chars = [...word];
      if (chars.length > 1) {
        for (const c of new Set(chars)) charUse.set(c, (charUse.get(c) || 0) + 1);
      }
      for (const [id, formatter] of Object.entries(formatMapping)) {
        const out = formatter(ipa);
        for (const part of String(out).split(', ')) {
          const key = normalizeKey(part.replace(/^\s*\/|\/\s*$/g, ''));
          addTo(exactIndex, id, matchingKey(key), word, order, key);
          addTo(looseIndex, id, matchingKey(stripTones(key)), word, order, key);
          if (IPA_FORMATS.has(id) && key.includes(':')) {
            const bare = key.replace(/:/g, '');
            addTo(exactNoColon, id, matchingKey(bare), word, order, key);
            addTo(looseNoColon, id, matchingKey(stripTones(bare)), word, order, key);
          }
        }
      }
    });
  }

  function score(word) {
    let total = 0;
    for (const c of new Set([...word])) total += charUse.get(c) || 0;
    return total;
  }

  function collect(query, formats, loose, ignoreColon = false) {
    const found = new Map();
    for (const id of formats) {
      const keys = [query];
      if (IPA_FORMATS.has(id)) {
        const variant = ipaKeyboardVariant(query);
        if (variant !== query) keys.push(variant);
      }
      const map = ignoreColon
        ? (loose ? looseNoColon[id] : exactNoColon[id])
        : (loose ? looseIndex[id] : exactIndex[id]);
      if (!map) continue;
      for (const key of keys) {
        const list = map.get(matchingKey(loose ? stripTones(key) : key));
        if (!list) continue;
        for (const item of list) {
          if (!found.has(item.word)) found.set(item.word, { order: item.order, formats: [] });
          const hit = found.get(item.word);
          let formatHit = hit.formats.find((entry) => entry.id === id);
          if (!formatHit) {
            formatHit = { id, spellings: [] };
            hit.formats.push(formatHit);
          }
          for (const spelling of item.spellings || []) {
            if (!formatHit.spellings.includes(spelling)) formatHit.spellings.push(spelling);
          }
        }
      }
    }
    return [...found.entries()]
      .map(([word, hit]) => ({ word, order: hit.order, formats: hit.formats, score: score(word) }))
      .sort((a, b) => b.score - a.score || a.order - b.order);
  }

  function lookupKey(query, formats) {
    const exact = collect(query, formats, false);
    if (exact.length) return { words: exact, loose: false };
    if (!hasTone(query)) {
      const loose = collect(query, formats, true);
      if (loose.length) return { words: loose, loose: true };
    }
    // Missing length colon, e.g. hœŋ for hœ:ŋ. Only if nothing else matched,
    // and only when the query itself has no colon.
    if (!query.includes(':')) {
      const exactBare = collect(query, formats, false, true);
      if (exactBare.length) return { words: exactBare, loose: false };
      if (!hasTone(query)) {
        const looseBare = collect(query, formats, true, true);
        if (looseBare.length) return { words: looseBare, loose: true };
      }
    }
    return { words: [], loose: false };
  }

  function lookup(raw, formats) {
    const query = normalizeInput(raw);
    if (!formats.length) return { state: 'none-checked', candidates: [], query };
    if (!query) return { state: 'empty', candidates: [], query };
    const whole = lookupKey(query, formats);
    if (whole.words.length) {
      return { state: 'ok', candidates: whole.words, query, rest: '', loose: whole.loose };
    }
    const parts = query.split(' ');
    for (let n = parts.length - 1; n >= 1; n--) {
      const prefix = parts.slice(0, n).join(' ');
      const hit = lookupKey(prefix, formats);
      if (hit.words.length) {
        return {
          state: 'ok',
          candidates: hit.words,
          query: prefix,
          rest: parts.slice(n).join(' '),
          loose: hit.loose
        };
      }
    }
    return { state: 'none', candidates: [], query };
  }


  return { build: buildIndexes, lookup };
}
