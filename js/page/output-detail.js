/**
 * Output detail row.
 * Same row as the word-to-IPA page: word, speaker, readings, and close.
 * Extracted from that page so the reverse page can reuse the same code and layout.
 */

import { initDetailSpeakButton } from '../tts.js';

export function createOutputDetail(options = {}) {
  const {
    outputId = 'IPA_tBox',
    speakButtonId = 'speak-btn',
    enableSpeakButton = true,
    language = null,
    getLanguage = null,
  } = options;

  const outputEl = document.getElementById(outputId);
  let detailBox = null;
  let detailWordEl = null;
  let detailReadingsEl = null;

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hideOutputDetail() {
    if (detailBox) detailBox.classList.remove('is-open');
  }


  function showOutputDetail(hit) {
    if (!detailBox) return;
    detailWordEl.textContent = hit.word;
    detailReadingsEl.replaceChildren();
    for (const reading of hit.readings) {
      const li = document.createElement('li');
      li.textContent = reading;
      detailReadingsEl.appendChild(li);
    }
    detailBox.classList.add('is-open');
  }


  function initOutputDetail() {
    const outputEl = document.getElementById(outputId);
    if (!outputEl || outputEl.dataset.detailReady) return;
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
        getLanguage,
        language
      });
    }

    detailBox.querySelector('.output-detail-close').addEventListener('click', hideOutputDetail);
  }

  if (outputEl) initOutputDetail();

  return {
    show: showOutputDetail,
    hide: hideOutputDetail,
  };
}
