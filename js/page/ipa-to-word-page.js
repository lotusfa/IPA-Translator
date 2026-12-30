/**
 * IPA → word page initialization.
 * Reuses initIPAIndexPage for dictionary loading and the shared page controls
 * (dark mode, locale, language dialog, speaker, copy, display menu, fullscreen,
 * share, game, footer tools). The ipaToWord option keeps that setup from running
 * the forward translation.
 */

import { initIPAIndexPage } from './ipa-index-page.js';
import { svgInfo } from '../svg.js';
import { createIPAToWordIndex } from '../ipa-to-word.js';
import { createOutputDetail } from './output-detail.js';
import { trackFeature } from '../usage-prefs.js';

export function initIPAToWordPage(options) {
  const {
    formatMapping,
    formatNames = {},
    accentMap = {},
    ipaFormatIds,
    labels,
    formatSelector = 'input[name="format"]',
    inputId = 'cWords_tBox',
    outputId = 'IPA_tBox',
    listId = 'candidate-list',
    noteId = 'candidate-note',
    numberSelectId = 'number_select',
    ...pageOptions
  } = options;

  const inputEl = document.getElementById(inputId);
  const outputEl = document.getElementById(outputId);
  const listEl = document.getElementById(listId);
  const noteEl = document.getElementById(noteId);
  const numberSelectEl = document.getElementById(numberSelectId);
  const numberSelectDelayEl = document.getElementById('number_select_delay');
  const checks = [...document.querySelectorAll(formatSelector)];

  const index = createIPAToWordIndex({ formatMapping, accentMap, ipaFormatIds });
  let ready = false;
  let current = { state: 'empty', candidates: [], rest: '' };

  function checkedFormats() {
    return checks.filter((c) => c.checked).map((c) => c.id);
  }

  function describeCandidate(candidate) {
    const groups = [];
    for (const format of candidate.formats) {
      const spelling = format.spellings.map((item) => '/' + item + '/').join(', ');
      const name = formatNames[format.id] || format.id;
      const group = groups.find((item) => item.spelling === spelling);
      if (group) group.names.push(name);
      else groups.push({ spelling, names: [name] });
    }
    return groups.map((group) => group.names.join('、') + ' ' + group.spelling).join(' · ');
  }

  function candidateReadings(candidate) {
    const groups = [];
    for (const format of candidate.formats) {
      const spelling = format.spellings.map((item) => '/' + item + '/').join(', ');
      const name = formatNames[format.id] || format.id;
      const group = groups.find((item) => item.spelling === spelling);
      if (group) group.names.push(name);
      else groups.push({ spelling, names: [name] });
    }
    return groups.map((group) => group.names.join('、') + ' ' + group.spelling);
  }


  let expandedIndex = -1;

  function toggleCandidateDetail(index, button) {
    const candidate = current.candidates[index];
    if (!candidate) return;
    if (expandedIndex === index) {
      expandedIndex = -1;
      button.setAttribute('aria-expanded', 'false');
      detail.hide();
      return;
    }
    expandedIndex = index;
    listEl.querySelectorAll('button[aria-expanded]').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
    button.setAttribute('aria-expanded', 'true');
    detail.show({ word: candidate.word, readings: candidateReadings(candidate) });
  }

  function renderNote() {
    const bits = [];
    if (current.rest) bits.push(labels.partial.replace('{query}', current.query).replace('{rest}', current.rest));
    noteEl.textContent = bits.join(' · ');
  }

  function render() {
    listEl.replaceChildren();
    if (!ready) {
      noteEl.textContent = labels.loading;
      return;
    }
    current = index.lookup(inputEl.value, checkedFormats());
    if (current.state === 'none-checked') {
      noteEl.textContent = labels.noneChecked;
      return;
    }
    if (current.state === 'empty') {
      noteEl.textContent = '';
      return;
    }
    if (current.state === 'none') {
      noteEl.textContent = labels.none;
      return;
    }
    expandedIndex = -1;
    renderNote();
    current.candidates.forEach((word, i) => {
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.style.cursor = 'pointer';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1) + ' ';
      li.append(num, document.createTextNode(word.word));
      const detail = describeCandidate(word);
      if (detail) {
        const info = document.createElement('button');
        info.type = 'button';
        info.className = 'btn-icon';
        info.innerHTML = svgInfo;
        info.title = labels.detail;
        info.setAttribute('aria-label', word.word + ' ' + labels.detail);
        info.setAttribute('aria-expanded', 'false');
        info.addEventListener('click', (event) => {
          event.stopPropagation();
          toggleCandidateDetail(i, info);
        });
        li.appendChild(info);
      }
      li.addEventListener('click', () => choose(i));
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose(i);
        }
      });
      listEl.appendChild(li);
    });
  }

  function choose(index) {
    clearDigitBuffer();
    if (!current || current.state !== 'ok') return;
    const candidate = current.candidates[index];
    const word = candidate && candidate.word;
    if (!word) return;
    outputEl.value += word;
    trackFeature('ipa_to_word_select');
    inputEl.value = current.rest || '';
    lastSeenInput = inputEl.value;
    detail.show({ word: candidate.word, readings: candidateReadings(candidate) });
    render();
    inputEl.focus();
  }

  // Checked: digits select a candidate and are not typed. Unchecked: digits stay tones.
  // Consecutive digits are buffered so 30 selects candidate 30, not 3 then 0.
  const DEFAULT_NUMBER_SELECT_DELAY = 100;
  let digitBuffer = '';
  let digitTimer = null;
  let unmatchedDigit = null;
  let lastSeenInput = inputEl.value;

  function clearDigitBuffer() {
    digitBuffer = '';
    if (digitTimer) {
      clearTimeout(digitTimer);
      digitTimer = null;
    }
  }

  function commitDigitBuffer() {
    const text = digitBuffer;
    clearDigitBuffer();
    if (!text || !numberSelectEl.checked || current.state !== 'ok') return;
    const n = Number(text);
    if (!Number.isInteger(n) || n < 1 || n > current.candidates.length) return;
    choose(n - 1);
  }

  function numberSelectDelay() {
    const value = numberSelectDelayEl ? numberSelectDelayEl.value.trim() : '';
    const ms = Number(value);
    if (!value || !Number.isFinite(ms) || ms < 0 || ms > 2147483647) return DEFAULT_NUMBER_SELECT_DELAY;
    return ms;
  }

  function queueDigit(digit) {
    digitBuffer += digit;
    if (digitTimer) clearTimeout(digitTimer);
    digitTimer = setTimeout(commitDigitBuffer, numberSelectDelay());
  }

  // One key press can fire both keydown and beforeinput, in either order.
  function handleDigitEvent(type, digit) {
    const now = performance.now();
    if (unmatchedDigit && unmatchedDigit.type !== type && unmatchedDigit.digit === digit && now - unmatchedDigit.at < 1000) {
      unmatchedDigit = null;
      return;
    }
    unmatchedDigit = { type, digit, at: now };
    queueDigit(digit);
  }

  function selectByDigit(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return false;
    if (!/^[1-9]$/.test(e.key)) return false;
    if (current.state !== 'ok') return false;
    const index = Number(e.key) - 1;
    if (index >= current.candidates.length) return false;
    e.preventDefault();
    choose(index);
    return true;
  }

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      if (digitBuffer) {
        e.preventDefault();
        commitDigitBuffer();
        return;
      }
      if (current.state === 'ok' && current.candidates.length) {
        e.preventDefault();
        choose(0);
      }
      return;
    }
    if (numberSelectEl.checked && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && /^[0-9]$/.test(e.key)) {
      e.preventDefault();
      handleDigitEvent('keydown', e.key);
      return;
    }
    unmatchedDigit = null;
    if (digitBuffer && e.key !== 'Shift' && e.key !== 'Meta' && e.key !== 'Control' && e.key !== 'Alt') {
      clearDigitBuffer();
    }
  });

  // keydown preventDefault does not always stop the following text insertion.
  inputEl.addEventListener('beforeinput', (e) => {
    if (!numberSelectEl.checked || e.isComposing) return;
    if (e.inputType !== 'insertText' || !e.data || !/^[0-9]+$/.test(e.data)) return;
    e.preventDefault();
    handleDigitEvent('beforeinput', e.data);
  });

  inputEl.addEventListener('input', () => {
    if (digitBuffer && !numberSelectEl.checked) clearDigitBuffer();
  });

  document.addEventListener('keydown', (e) => {
    if (numberSelectEl.checked) return;
    if (document.activeElement === inputEl) return;
    const tag = e.target && e.target.tagName;
    if ((tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') ) return;
    selectByDigit(e);
  });

  checks.forEach((c) => c.addEventListener('change', () => {
    clearDigitBuffer();
    render();
  }));
  numberSelectEl.addEventListener('change', () => {
    clearDigitBuffer();
    inputEl.focus();
  });

  const detail = createOutputDetail({
    outputId,
    language: pageOptions.ttsLanguage || null
  });

  initIPAIndexPage({
    ...pageOptions,
    formatMapping,
    formatRadioSelector: formatSelector,
    ipaToWord: {
      onReady: (lookup) => {
        index.build(lookup);
        ready = true;
        render();
      },
      onInput: () => {
        // Non-digit typing changes the query, so a pending number is no longer meant for the old list.
        // Safari can fire input after a prevented digit without changing the text.
        // Only a real text change from non-digit editing cancels a pending number.
        const changed = inputEl.value !== lastSeenInput;
        lastSeenInput = inputEl.value;
        if (changed && digitBuffer && !/[0-9]$/.test(inputEl.value)) clearDigitBuffer();
        render();
      }
    }
  });

  // Keep the reverse output editable so chosen text can be deleted.
  outputEl.readOnly = false;
  outputEl.disabled = false;

  const directionSwitch = document.getElementById('direction-switch');
  if (directionSwitch) {
    directionSwitch.addEventListener('click', () => trackFeature('direction_switch', 'ipa_to_word'));
  }

  // Land in the input so typing can start without clicking.
  inputEl.focus();

  // Tab into the input or the output should put the caret at the end, so deleting starts from the end.
  // A mouse click should keep the caret where the user clicked.
  let caretToEndOnFocus = false;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') caretToEndOnFocus = true;
  }, true);
  document.addEventListener('pointerdown', () => {
    caretToEndOnFocus = false;
  }, true);
  function moveCaretToEndOnTab(el) {
    el.addEventListener('focus', () => {
      if (!caretToEndOnFocus) return;
      caretToEndOnFocus = false;
      const end = el.value.length;
      el.setSelectionRange(end, end);
      requestAnimationFrame(() => {
        if (document.activeElement === el) el.setSelectionRange(el.value.length, el.value.length);
      });
    });
  }
  moveCaretToEndOnTab(inputEl);
  moveCaretToEndOnTab(outputEl);
}
