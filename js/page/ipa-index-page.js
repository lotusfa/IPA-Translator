/**
 * IPA Translation Page Initialization
 * FOR: index.html pages only (translation UI)
 */

import { loadIPADatabase, normalizeIPAData, isElementChecked, setElementValue, setElementValueAnimated, bindDialog } from '../utils.js';
import { formatPairIPAs, formatRubyReading, formatAsJSON, formatAsCSV } from '../format-display.js';
import { locateOutputWords, rubyDetailHits, wordAtRange } from '../output-detail.js';
import { initDetailSpeakButton, initSpeakButton } from '../tts.js';
import { getShareModal, parseShareFromUrl, clearShareParams, copyToClipboard } from '../share.js';
import { isKnownLanguage } from '../agent-lang-config.js';
import { svgShare, svgGlobe, svgGamepad, svgCopy, svgTick, svgDownArrow, svgLang, svgFullscreen, svgExitFullscreen } from '../svg.js';
import { trackFeature, loadDisplayFormat, saveDisplayFormat, restoreRomanization, saveRomanization } from '../usage-prefs.js';
import { initDarkMode, initLanguageButtons, generateLanguageButtons, initResponsiveTextareaRows, initLocaleSelector } from './page-shared.js';

export function initIPAIndexPage(options) {
  const {
    databasePath,
    process,
    inputId = 'cWords_tBox',
    outputId = 'IPA_tBox',
    withWordsId = 'wf_c_words',
    allowWordSearchId = 'allow_words_search',
    applyPhonologyId = 'apply_phonology',
    variantRadioSelector = 'input[name="inlineRadioOptions"]',
    formatRadioSelector = null,
    darkModeToggleId = 'dark-mode-toggle',
    langButtonsContainerId = 'lang-buttons-container',
    speakButtonId = 'speak-btn',
    outputFormatter = null,
    maxWordLength = 6,
    maxPhraseLength = 5,
    enableLanguageButtons = true,
    enableResponsiveTextarea = true,
    enableSpeakButton = true,
    mobileRows = 5,
    desktopRows = 10,
    formatMapping = null,
    getLanguage = null,
    variantMapping = null,
    withWordsCheckboxId = null,
    ttsLanguage = null,
    gameLabel = null,
    enableGameButton = true,
    enableShareButton = true,
    languageSelectorId = null,
    footerToolsContainerId = null,
    toolsConfig = null,
    locale = null,
    defaultLocale = null,
    onVariantAutoDetect = null,
    ipaToWord = null,
  } = options;

  const defaultFormatLabels = { textAndIpa: '(Text /ipa/)', onlyIpa: 'Only /ipa/' };
  const L = locale ? { ...defaultFormatLabels, ...locale } : defaultFormatLabels;

  if (!databasePath) throw new Error('initIPAIndexPage: "databasePath" is required');
  if (!process) throw new Error('initIPAIndexPage: "process" is required');

  let IPA_DB = {};
  let currentFormat = restoreRomanization(formatRadioSelector);
  let debounceTimer = null;
  let dbGeneration = 0;
  let databaseReady = false;
  let displayFormat = loadDisplayFormat();
  let detailSpans = [];
  let rubyDetails = [];

  const getVariant = () => {
    if (!variantRadioSelector) return null;
    const radio = document.querySelector(`${variantRadioSelector}:checked`);
    return radio ? radio.id : null;
  };

  const getFormat = () => {
    if (!formatRadioSelector) return null;
    const radio = document.querySelector(`${formatRadioSelector}:checked`);
    return radio ? radio.id : null;
  };

  const getDatabasePath = () => {
    if (databasePath.includes('${variant}')) {
      const variant = getVariant();
      const mappedVariant = options.variantMapping && variant ? options.variantMapping[variant] : variant;
      return databasePath.replace('${variant}', mappedVariant || 'default');
    }
    return databasePath;
  };

  const getFormatter = () => {
    if (formatMapping && currentFormat && formatMapping[currentFormat]) {
      return formatMapping[currentFormat];
    }
    return outputFormatter;
  };

  const iconMap = { share: svgShare, globe: svgGlobe, gamepad: svgGamepad, lang: svgLang };
  const resolveSpeakLanguage = getLanguage || (ttsLanguage ? () => ttsLanguage : () => null);

  const getWithWords = () => {
    const effectiveId = withWordsCheckboxId || withWordsId;
    if (!effectiveId) return true;
    const el = document.getElementById(effectiveId);
    return el ? el.checked : true; // default true when checkbox doesn't exist
  };

  const getAllowWordSearch = () => {
    return allowWordSearchId ? isElementChecked(allowWordSearchId) : false;
  };

  const getApplyPhonology = () => {
    return applyPhonologyId ? isElementChecked(applyPhonologyId) : false;
  };

  const getRubyOutputId = () => outputId.replace('tBox', 'ruby');

  const setOutputMode = (mode) => {
    const textareaEl = document.getElementById(outputId);
    const rubyEl = document.getElementById(getRubyOutputId());
    if (mode === 'ruby') {
      if (textareaEl) textareaEl.style.display = 'none';
      if (rubyEl) rubyEl.style.display = 'block';
    } else {
      if (textareaEl) textareaEl.style.display = '';
      if (rubyEl) rubyEl.style.display = 'none';
    }
  };

  function escapeHTML(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function generateRubyHTML(pairs, formatter) {
    let html = '';
    for (let i = 0; i < pairs.length; i++) {
      const [word, ipa] = pairs[i];
      if (ipa == null) {
        html += `<span class="ruby-item"><span class="ruby-unmatched">${escapeHTML(word)}</span></span>`;
      } else {
        const displayIPA = formatRubyReading(ipa, formatter);
        html += `<span class="ruby-item" data-detail="${i}"><ruby>${escapeHTML(word)}<rt>${escapeHTML(displayIPA)}</rt></ruby></span>`;
      }
    }
    return html;
  }

  function buildPairsData() {
    const input = document.getElementById(inputId)?.value || '';
    const withWords = getWithWords();
    const allowWordSearch = getAllowWordSearch();
    const applyPhonology = getApplyPhonology();

    const { pairs } = process({
      input,
      lookupTable: IPA_DB,
      withWords,
      allowWordSearch,
      applyPhonology,
      maxWordLength,
      maxPhraseLength,
      pairsOnly: true
    });

    const formatter = getFormatter();
    return { pairs, formattedPairs: formatPairIPAs(pairs, formatter) };
  }

  let detailBox = null;
  let detailWordEl = null;
  let detailReadingsEl = null;

  function detailMode() {
    if (displayFormat === 'json') return 'json';
    if (displayFormat === 'csv') return 'csv';
    if (displayFormat === 'ipa') return 'ipa';
    return 'text';
  }

  function hideOutputDetail() {
    if (detailBox) detailBox.classList.remove('is-open');
  }

  function refreshOutputDetail(text) {
    hideOutputDetail();
    if (displayFormat !== 'ruby') rubyDetails = [];
    if (!text || displayFormat === 'ruby') {
      detailSpans = [];
      return;
    }
    const { pairs } = buildPairsData();
    detailSpans = locateOutputWords(text, pairs, getFormatter(), detailMode());
  }

  function fullscreenDetailAnchor() {
    if (!fullscreenModal || fullscreenModal.overlay.style.display === 'none') return null;
    return fullscreenModal.contentEl;
  }

  function placeOutputDetail() {
    if (!detailBox) return;
    const fullscreenEl = fullscreenDetailAnchor();
    if (fullscreenEl) {
      fullscreenEl.insertAdjacentElement('afterend', detailBox);
      return;
    }
    const outputEl = document.getElementById(outputId);
    const rubyEl = document.getElementById(getRubyOutputId());
    const anchor = displayFormat === 'ruby' && rubyEl ? rubyEl : outputEl;
    if (anchor) anchor.insertAdjacentElement('afterend', detailBox);
  }

  function rangeInNode(node) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.anchorNode || !node.contains(sel.anchorNode)) return null;
    if (!node.contains(sel.focusNode)) return null;
    const range = sel.getRangeAt(0);
    const before = document.createRange();
    before.selectNodeContents(node);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    return { start, end: start + range.toString().length };
  }

  function showFullscreenTextDetail() {
    const pre = fullscreenModal?.contentEl;
    if (!pre || pre.classList.contains('fullscreen-ruby')) return;
    const span = rangeInNode(pre);
    const hit = span ? wordAtRange(detailSpans, span.start, span.end) : null;
    if (!hit) {
      hideOutputDetail();
      return;
    }
    showOutputDetail(hit);
  }

  function showFullscreenRubyDetail(event) {
    const pre = fullscreenModal?.contentEl;
    if (!pre) return;
    const item = event.target.closest?.('.ruby-item');
    const index = item && pre.contains(item) ? item.dataset.detail : undefined;
    const hit = index == null ? null : rubyDetails[Number(index)];
    if (!hit) {
      hideOutputDetail();
      return;
    }
    showOutputDetail(hit);
  }

  function showOutputDetail(hit) {
    if (!detailBox) return;
    if (!detailBox.classList.contains('is-open')) trackFeature('detail_open', displayFormat || 'text');
    placeOutputDetail();
    detailWordEl.textContent = hit.word;
    detailReadingsEl.replaceChildren();
    for (const reading of hit.readings) {
      const li = document.createElement('li');
      li.textContent = reading;
      detailReadingsEl.appendChild(li);
    }
    detailBox.classList.add('is-open');
  }

  function showDetailForSelection() {
    const outputEl = document.getElementById(outputId);
    if (!outputEl || outputEl.style.display === 'none') return;
    const hit = wordAtRange(detailSpans, outputEl.selectionStart, outputEl.selectionEnd);
    if (!hit) {
      hideOutputDetail();
      return;
    }
    showOutputDetail(hit);
  }

  function initOutputDetail() {
    const outputEl = document.getElementById(outputId);
    if (!outputEl || outputEl.dataset.detailReady) return;
    outputEl.disabled = false;
    outputEl.readOnly = true;
    outputEl.dataset.detailReady = '1';

    detailBox = document.createElement('div');
    detailBox.className = 'output-detail';
    const speakLabel = document.getElementById(speakButtonId)?.getAttribute('aria-label') || 'Read word aloud';
    const speakControl = enableSpeakButton
      ? `<button type="button" class="btn-icon output-detail-speak" aria-label="${escapeHTML(speakLabel)}" style="display:none"></button>`
      : '';
    detailBox.innerHTML = `
      <span class="output-detail-word"></span>
      ${speakControl}
      <ul class="output-detail-readings"></ul>
      <button type="button" class="output-detail-close" aria-label="Close">&times;</button>`;
    outputEl.insertAdjacentElement('afterend', detailBox);
    detailWordEl = detailBox.querySelector('.output-detail-word');
    detailReadingsEl = detailBox.querySelector('.output-detail-readings');
    if (enableSpeakButton) {
      initDetailSpeakButton(detailBox.querySelector('.output-detail-speak'), {
        getText: () => detailWordEl.textContent,
        getLanguage: resolveSpeakLanguage
      });
      detailBox.querySelector('.output-detail-speak')?.addEventListener('click', () => trackFeature('speak', 'detail'));
    }

    detailBox.querySelector('.output-detail-close').addEventListener('click', hideOutputDetail);

    const onSelect = () => showDetailForSelection();
    outputEl.addEventListener('click', onSelect);
    outputEl.addEventListener('keyup', onSelect);

    const rubyEl = document.getElementById(getRubyOutputId());
    if (rubyEl && !rubyEl.dataset.detailReady) {
      rubyEl.dataset.detailReady = '1';
      rubyEl.addEventListener('click', (event) => {
        if (displayFormat !== 'ruby') return;
        const item = event.target.closest?.('.ruby-item');
        const index = item && rubyEl.contains(item) ? item.dataset.detail : undefined;
        const hit = index == null ? null : rubyDetails[Number(index)];
        if (!hit) {
          hideOutputDetail();
          return;
        }
        showOutputDetail(hit);
      });
    }
  }

  const translate = () => {
    const inputEl = document.getElementById(inputId);
    const outputEl = document.getElementById(outputId);
    if (!inputEl || !outputEl) return;

    const input = inputEl.value;
    if (!input) {
      setElementValue(outputId, '');
      setOutputMode('textarea');
      const rubyEl = document.getElementById(getRubyOutputId());
      if (rubyEl) rubyEl.innerHTML = '';
      rubyDetails = [];
      refreshOutputDetail('');
      return;
    }
    if (input.length > 10000) {
      setElementValue(outputId, 'Input too long (max 10,000 characters)');
      return;
    }
    setElementValue(outputId, 'loading....');

    const withWords = getWithWords();
    const allowWordSearch = getAllowWordSearch();
    const applyPhonology = getApplyPhonology();
    const formatter = getFormatter();

    setOutputMode('textarea');

    if (displayFormat === 'ipa') {
      let ipaResult = process({
        input,
        lookupTable: IPA_DB,
        withWords: false,
        allowWordSearch,
        applyPhonology,
        maxWordLength,
        maxPhraseLength
      });
      if (formatter) ipaResult = formatter(ipaResult);
      setElementValueAnimated(outputId, ipaResult);
      refreshOutputDetail(ipaResult);
    } else if (displayFormat === 'json') {
      const { pairs } = buildPairsData();
      const jsonText = formatAsJSON(pairs, formatter);
      setElementValueAnimated(outputId, jsonText);
      refreshOutputDetail(jsonText);
    } else if (displayFormat === 'csv') {
      const { pairs } = buildPairsData();
      const csvText = formatAsCSV(pairs, formatter);
      setElementValueAnimated(outputId, csvText);
      refreshOutputDetail(csvText);
    } else if (displayFormat === 'ruby') {
      const { pairs } = process({
        input,
        lookupTable: IPA_DB,
        withWords,
        allowWordSearch,
        applyPhonology,
        maxWordLength,
        maxPhraseLength,
        pairsOnly: true,
        includeUnmatched: true
      });
      setOutputMode('ruby');
      const rubyEl = document.getElementById(getRubyOutputId());
      rubyDetails = rubyDetailHits(pairs, formatter);
      if (rubyEl) {
        rubyEl.innerHTML = generateRubyHTML(pairs, formatter);
      }
      refreshOutputDetail('');
    } else {
      let result = process({
        input,
        lookupTable: IPA_DB,
        withWords,
        allowWordSearch,
        applyPhonology,
        maxWordLength,
        maxPhraseLength
      });
      if (formatter) result = formatter(result);
      setElementValueAnimated(outputId, result);
      refreshOutputDetail(result);
    }

    if (enableShareButton) {
      const shareBtn = document.getElementById('share-btn');
      if (shareBtn) shareBtn.style.display = 'inline-flex';
    }

    if (footerToolsContainerId) {
      const container = document.getElementById(footerToolsContainerId);
      if (container) {
        container.querySelectorAll('[data-visible="after-translate"]').forEach(el => {
          el.style.display = 'flex';
        });
      }
    }
  };

  const loadDatabase = () => {
    const generation = ++dbGeneration;
    const inputEl = document.getElementById(inputId);
    if (inputEl && inputEl.value && !ipaToWord) {
      setElementValue(outputId, 'loading....');
    }
    loadIPADatabase({
      basePath: getDatabasePath(),
      onSuccess: (lookup) => {
        if (generation !== dbGeneration) return;
        IPA_DB = lookup;
        databaseReady = true;
        if (ipaToWord) {
          if (footerToolsContainerId) {
            const container = document.getElementById(footerToolsContainerId);
            if (container) {
              container.querySelectorAll('[data-visible="after-translate"]').forEach(el => {
                el.style.display = 'flex';
              });
            }
          }
          const shareBtn = document.getElementById('share-btn');
          if (shareBtn && enableShareButton) shareBtn.style.display = 'inline-flex';
          ipaToWord.onReady(lookup);
        } else {
          translate();
        }
      },
      onError: (err) => {
        if (generation !== dbGeneration) return;
        console.error('Failed to load database:', err);
        setElementValue(outputId, 'Error loading database');
      }
    });
  };

  const debouncedTranslate = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(translate, 50);
  };

  const setupEventListeners = () => {
    const inputEl = document.getElementById(inputId);
    if (inputEl) {
      inputEl.addEventListener('input', () => {
        if (onVariantAutoDetect) onVariantAutoDetect();
        if (ipaToWord) {
          ipaToWord.onInput();
          return;
        }
        debouncedTranslate();
      });
      inputEl.addEventListener('focus', function () { this.select(); });
    }

    if (variantRadioSelector) {
      document.querySelectorAll(variantRadioSelector).forEach(el => {
        el.addEventListener('change', () => { loadDatabase(); });
      });
    }

    if (formatRadioSelector) {
      document.querySelectorAll(formatRadioSelector).forEach(el => {
        el.addEventListener('change', () => {
          currentFormat = getFormat();
          if (ipaToWord) {
            ipaToWord.onInput();
            return;
          }
          saveRomanization(currentFormat);
          trackFeature('romanization', currentFormat);
          translate();
        });
      });
    }

    if (withWordsId) {
      const withWordsEl = document.getElementById(withWordsId);
      if (withWordsEl) withWordsEl.addEventListener('change', translate);
    }

    if (allowWordSearchId) {
      const allowWordSearchEl = document.getElementById(allowWordSearchId);
      if (allowWordSearchEl) allowWordSearchEl.addEventListener('change', translate);
    }

    if (applyPhonologyId) {
      const applyPhonologyEl = document.getElementById(applyPhonologyId);
      if (applyPhonologyEl) applyPhonologyEl.addEventListener('change', translate);
    }
  };

  // Initialize shared UI components
  initDarkMode(darkModeToggleId);

  if (enableLanguageButtons && !languageSelectorId) {
    initLanguageButtons({ containerId: langButtonsContainerId, configPath: '../config/languages.json' });
  }

  // Render footer tool labels from locale data
  function renderFooterTools(localeCode, localeData) {
    if (!footerToolsContainerId || !toolsConfig) return;
    const container = document.getElementById(footerToolsContainerId);
    if (!container) return;

    toolsConfig.forEach((tool, i) => {
      const btn = container.children[i];
      if (!btn) return;
      const span = btn.querySelector('span');
      if (!span) return;

      if (tool.type === 'link') {
        // Keep hardcoded label (language-specific, e.g. "IPA France")
        return;
      }
      const key = `tools_${tool.type}`;
      span.textContent = (localeData && localeData[key]) || tool.label;
    });
  }

  // Format button and dropdown locale-aware update (scope vars for renderFormatControls)
  let formatBtnEl = null;
  let formatDropdown = null;
  var formatLabels = { '': L.textAndIpa, ruby: L.ruby || 'Ruby', ipa: L.onlyIpa, json: 'JSON', csv: 'CSV' };

  // Initialize locale selector (footer dropdown) — callbacks wired after format button setup

  // Language selector modal (shared by header button and footer tools)
  let langModal = null;

  const getLangModal = () => {
    if (!langModal) {
      const overlay = document.createElement('div');
      overlay.className = 'lang-modal-overlay';
      overlay.innerHTML = `
        <div class="lang-modal" role="dialog" aria-modal="true">
          <button class="lang-modal-close" aria-label="Close">&times;</button>
          <h3 data-i18n="home_select_language">Select a Language</h3>
          <ul class="lang-modal-list" id="lang-modal-list"></ul>
        </div>`;
      document.body.appendChild(overlay);

      const closeBtn = overlay.querySelector('.lang-modal-close');
      let releaseFocus = () => {};
      const close = () => {
        if (overlay.style.display === 'none') return;
        overlay.style.display = 'none';
        releaseFocus();
      };
      const open = () => {
        const previouslyFocused = document.activeElement;
        overlay.style.display = 'flex';
        releaseFocus = bindDialog(overlay, {
          onClose: close,
          initialFocus: closeBtn,
          previouslyFocused
        });
      };

      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) close();
      });

      langModal = { overlay, close, open };
    }
    return langModal;
  };

  const openLangModal = () => {
    const modal = getLangModal();
    generateLanguageButtons({
      containerId: 'lang-modal-list',
      configPath: '../config/languages.json',
      wrapperTag: 'div'
    });
    if (applyTranslations) applyTranslations(currentLocale);
    modal.open();
  };

  // Fullscreen output modal
  let fullscreenModal = null;

  const getFullscreenModal = () => {
    if (!fullscreenModal) {
      const overlay = document.createElement('div');
      overlay.className = 'fullscreen-overlay';
      overlay.innerHTML = `
        <div class="fullscreen-content" role="dialog" aria-modal="true">
          <button class="fullscreen-close" aria-label="Close">&times;</button>
          <pre class="fullscreen-text"></pre>
        </div>`;
      document.body.appendChild(overlay);

      const closeBtn = overlay.querySelector('.fullscreen-close');
      const contentEl = overlay.querySelector('.fullscreen-text');
      let releaseFocus = () => {};
      const close = () => {
        if (overlay.style.display === 'none') return;
        const detailInside = detailBox && overlay.contains(detailBox);
        overlay.style.display = 'none';
        if (detailInside) {
          hideOutputDetail();
          placeOutputDetail();
        }
        releaseFocus();
      };
      const open = () => {
        const previouslyFocused = document.activeElement;
        overlay.style.display = 'flex';
        releaseFocus = bindDialog(overlay, {
          onClose: close,
          initialFocus: closeBtn,
          previouslyFocused
        });
      };

      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) close();
      });
      contentEl.addEventListener('click', (event) => {
        if (contentEl.classList.contains('fullscreen-ruby')) {
          showFullscreenRubyDetail(event);
          return;
        }
        showFullscreenTextDetail();
      });
      contentEl.addEventListener('mouseup', () => {
        if (contentEl.classList.contains('fullscreen-ruby')) return;
        showFullscreenTextDetail();
      });

      fullscreenModal = { overlay, contentEl, close, open };
    }
    return fullscreenModal;
  };

  if (languageSelectorId) {
    const selectorBtn = document.getElementById(languageSelectorId);
    if (selectorBtn) {
      selectorBtn.addEventListener('click', openLangModal);
    }
  }

  if (enableResponsiveTextarea) {
    initResponsiveTextareaRows({ mobileRows, desktopRows });
  }

  if (enableSpeakButton) {
    initSpeakButton({
      buttonId: speakButtonId,
      inputId: inputId,
      getLanguage: resolveSpeakLanguage
    });
    document.getElementById(speakButtonId)?.addEventListener('click', () => trackFeature('speak', 'input'));
  }

  initOutputDetail();

  const directionSwitch = document.getElementById('direction-switch');
  if (directionSwitch && !ipaToWord) {
    directionSwitch.addEventListener('click', () => trackFeature('direction_switch', 'word_to_ipa'));
  }

  // Output controls — copy button and display format dropdown
  const outputControls = document.getElementById('output-controls');
  if (outputControls) {
    const copyBtn = document.getElementById('copy-output-btn');
    if (copyBtn) {
      copyBtn.innerHTML = svgCopy;
      copyBtn.addEventListener('click', () => {
        let textToCopy = '';
        if (displayFormat === 'ruby') {
          textToCopy = document.getElementById(inputId)?.value || '';
        } else {
          textToCopy = document.getElementById(outputId)?.value || '';
        }
        trackFeature('copy', displayFormat || 'text');
        copyToClipboard(textToCopy).then((ok) => {
          if (!ok) {
            copyBtn.setAttribute('aria-label', 'Copy failed');
            setTimeout(() => copyBtn.setAttribute('aria-label', 'Copy'), 1500);
            return;
          }
          copyBtn.innerHTML = svgTick;
          setTimeout(() => { copyBtn.innerHTML = svgCopy; }, 1500);
        });
      });
    }

      formatBtnEl = document.getElementById('display-format-btn');
    if (formatBtnEl) {
      formatLabels = { '': L.textAndIpa, ruby: L.ruby || 'Ruby', ipa: L.onlyIpa, json: 'JSON', csv: 'CSV' };
      formatBtnEl.innerHTML = `${formatLabels[displayFormat] || L.textAndIpa} ${svgDownArrow}`;
      formatBtnEl.setAttribute('aria-haspopup', 'menu');
      formatBtnEl.setAttribute('aria-controls', 'display-format-menu');

      formatDropdown = {
        el: null,
        open: false,
        show() {
          if (!this.el) {
            this.el = document.createElement('div');
            this.el.id = 'display-format-menu';
            this.el.className = 'format-dropdown';
            this.el.setAttribute('role', 'menu');
            this.el.style.display = 'none';
            this.el.innerHTML = Object.entries(formatLabels).map(([val, label]) =>
              `<button type="button" role="menuitem" class="format-dropdown-menu-item" value="${val}">${escapeHTML(label)}</button>`
            ).join('');
            this.el.querySelectorAll('.format-dropdown-menu-item').forEach(item => {
              item.addEventListener('click', () => {
                displayFormat = item.value;
                saveDisplayFormat(displayFormat);
                trackFeature('display_format', displayFormat || 'text');
                formatBtnEl.innerHTML = `${formatLabels[item.value]} ${svgDownArrow}`;
                formatDropdown.hide();
                translate();
              });
            });
            outputControls.appendChild(this.el);
          }
          this.open = true;
          formatBtnEl.setAttribute('aria-expanded', 'true');
          this.el.style.display = 'block';
        },
        hide() {
          this.open = false;
          formatBtnEl.removeAttribute('aria-expanded');
          if (this.el) this.el.style.display = 'none';
        }
      };

      formatBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        formatDropdown.open ? formatDropdown.hide() : formatDropdown.show();
      });

      document.addEventListener('click', (e) => {
        if (formatDropdown.open && !formatBtnEl.contains(e.target) && !formatDropdown.el?.contains(e.target)) {
          formatDropdown.hide();
        }
      });
    }

    // Fullscreen button
    const sep = document.createElement('span');
    sep.className = 'output-sep';
    sep.textContent = '•';
    outputControls.appendChild(sep);

    const fullscreenBtn = document.createElement('button');
    fullscreenBtn.id = 'fullscreen-btn';
    fullscreenBtn.className = 'btn-icon';
    fullscreenBtn.setAttribute('aria-label', 'Fullscreen');
    fullscreenBtn.innerHTML = svgFullscreen;
    outputControls.appendChild(fullscreenBtn);

    fullscreenBtn.addEventListener('click', () => {
      let output = '';
      let isRuby = false;
      if (displayFormat === 'ruby') {
        const rubyEl = document.getElementById(getRubyOutputId());
        output = rubyEl ? rubyEl.innerHTML : '';
        isRuby = true;
      } else {
        output = document.getElementById(outputId)?.value || '';
      }
      if (!output) return;
      trackFeature('fullscreen', displayFormat || 'text');
      const modal = getFullscreenModal();
      if (isRuby) {
        modal.contentEl.classList.add('fullscreen-ruby');
        modal.contentEl.innerHTML = output;
      } else {
        modal.contentEl.classList.remove('fullscreen-ruby');
        modal.contentEl.textContent = output;
      }
      modal.open();
    });

  }

  // Format controls locale-aware update
  function renderFormatControls(localeCode, localeData) {
    if (!formatBtnEl) return;
    const labels = localeData || {};
    formatLabels = { '': labels.textAndIpa || L.textAndIpa, ruby: labels.ruby || L.ruby || 'Ruby', ipa: labels.onlyIpa || L.onlyIpa, json: 'JSON', csv: 'CSV' };

    // Update button text (preserve SVG arrow)
    const btnText = Array.from(formatBtnEl.childNodes).find(n => n.nodeType === Node.TEXT_NODE);
    if (btnText) {
      btnText.textContent = formatLabels[displayFormat || ''] + ' ';
    }

    // Update dropdown items if dropdown has been created
    if (formatDropdown && formatDropdown.el) {
      formatDropdown.el.querySelectorAll('.format-dropdown-menu-item').forEach(item => {
        const label = formatLabels[item.value];
        if (item.value === '') {
          const t = Array.from(item.childNodes).find(n => n.nodeType === Node.TEXT_NODE);
          if (t) t.textContent = label + ' ';
        } else {
          item.textContent = label;
        }
      });
    }
  }

  // Wire locale selector with combined callback
  let currentLocale = localStorage.getItem('ipa_locale') || defaultLocale || 'english';
  let applyTranslations = null;
  if (defaultLocale) {
    applyTranslations = initLocaleSelector({
      defaultLocale,
      onLocaleChange: (code, data) => {
        currentLocale = code || defaultLocale;
        renderFooterTools(code, data);
        renderFormatControls(code, data);
      }
    });
  }

  // Language selector button — inject SVG arrow
  if (languageSelectorId) {
    const selBtn = document.getElementById(languageSelectorId);
    if (selBtn) {
      const text = selBtn.textContent.trim();
      if (text.includes('▾')) {
        selBtn.innerHTML = text.replace('▾', '') + svgDownArrow;
      }
    }
  }

  // Share button (opens modal with share, export, and game options)
  // Shared click handler for share button (output label or footer tools)
  const shareButtonClick = (e) => {
    if (e) e.stopPropagation();
    const input = document.getElementById(inputId)?.value || '';
    if (!input.trim()) return;
    trackFeature('share');

    const { pairs, formattedPairs } = buildPairsData();

    const shareData = {
      page: 'translator',
      lang: gameLabel || '',
      text: input,
      format: currentFormat || '',
      pairs,
      formattedPairs,
    };

    const opts = { getShareData: () => shareData, showExport: true };

    getShareModal().show(opts);
  };

  const gameButtonClick = () => {
    const input = document.getElementById(inputId)?.value || '';
    if (!input.trim()) return;

    const { pairs, formattedPairs } = buildPairsData();
    const validPairs = pairs.filter(([, ipa]) => ipa != null);
    if (validPairs.length < 2) return;

    localStorage.setItem('ipa_game_data', JSON.stringify({
      text: input,
      pairs: validPairs,
      formattedPairs,
      language: gameLabel || '',
      format: currentFormat || '',
      ttsLanguage: ttsLanguage || (getLanguage ? getLanguage() : ''),
    }));

    window.location.href = '../game/index.html';
  };

  // Footer tools — per-language config from main.js
  if (footerToolsContainerId && toolsConfig) {
    const container = document.getElementById(footerToolsContainerId);
    if (container) {
      let html = '';

      toolsConfig.forEach(tool => {
        const icon = iconMap[tool.icon] || '';
        const visible = tool.visible === 'after-translate';
        const hiddenStyle = visible ? 'style="display:none"' : '';

        if (tool.type === 'link') {
          html += `<button id="${tool.id}" class="share-circle-btn" data-href="${tool.href}" ${hiddenStyle}>${icon}<span>${tool.label}</span></button>`;
        } else if (tool.type === 'share' && enableShareButton) {
          html += `<button id="${tool.id}" class="share-circle-btn" data-visible="${tool.visible}" ${hiddenStyle}>${icon}<span>${tool.label}</span></button>`;
        } else if (tool.type === 'game' && enableGameButton) {
          html += `<button id="${tool.id}" class="share-circle-btn" data-visible="${tool.visible}" ${hiddenStyle}>${icon}<span>${tool.label}</span></button>`;
        } else if (tool.type === 'lang') {
          html += `<button id="${tool.id}" class="share-circle-btn">${icon}<span>${tool.label}</span></button>`;
        }
      });

      container.innerHTML = html;

      // Handle link-type buttons (data-href)
      container.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-href]');
        if (btn) {
          e.preventDefault();
          window.location.href = btn.dataset.href;
        }
      });

      // Wire up handlers by ID
      const shareBtn = document.getElementById('share-btn');
      if (shareBtn) shareBtn.addEventListener('click', shareButtonClick);

      const gameBtn = document.getElementById('game-btn');
      if (gameBtn) gameBtn.addEventListener('click', gameButtonClick);

      const langBtn = document.getElementById('lang-btn');
      if (langBtn) langBtn.addEventListener('click', openLangModal);
    }
  }

  // Share button on output label (legacy — only if no footer tools and share is enabled)
  if (enableShareButton && !footerToolsContainerId) {
    const outputEl = document.getElementById(outputId);
    if (outputEl) {
      const outputLabel = outputEl.closest('.form-group')?.querySelector('label');
      if (outputLabel) {
        const shareBtn = document.createElement('button');
        shareBtn.id = 'share-btn';
        shareBtn.className = 'btn-icon';
        shareBtn.setAttribute('aria-label', 'Share');
        shareBtn.innerHTML = svgShare;
        shareBtn.style.display = 'none';
        outputLabel.appendChild(shareBtn);
        shareBtn.addEventListener('click', shareButtonClick);
      }
    }
  }

  // Parse shared URL data
  (async () => {
    const raw = await parseShareFromUrl();
    if (!raw || raw.page !== 'translator') return;

    if (raw.lang && raw.lang !== gameLabel) {
      if (isKnownLanguage(raw.lang)) {
        const params = new URLSearchParams(window.location.search);
        const b64 = params.get('d');
        if (b64) {
          window.location.href = `../${raw.lang}/index.html?d=${b64}`;
          return;
        }
      }
      clearShareParams();
      return;
    }

    clearShareParams();

    let applied = false;
    if (raw.text) {
      const inputEl = document.getElementById(inputId);
      if (inputEl) {
        inputEl.value = raw.text;
        applied = true;
      }
    }

    if (typeof raw.format === 'string' && raw.format && formatRadioSelector) {
      const formatRadio = document.querySelector(`${formatRadioSelector}[id="${CSS.escape(raw.format)}"]`);
      if (formatRadio) {
        formatRadio.checked = true;
        currentFormat = raw.format;
        saveRomanization(raw.format);
        applied = true;
      }
    }

    // The dictionary request may already have finished (empty input) or not
    // started yet. Translate now when it has; otherwise loadDatabase will.
    if (applied && databaseReady) translate();
  })();

  setupEventListeners();
  loadDatabase();

  return {
    translate,
    destroy: () => { clearTimeout(debounceTimer); }
  };
}
