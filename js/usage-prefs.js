/**
 * Anonymous usage events and remembered display choices.
 * Events go only through the Google tag already on the page, and carry only
 * the feature name, the language folder, and a fixed mode name.
 * Remembered choices stay in this browser's localStorage.
 */

const DISPLAY_FORMATS = ['', 'ruby', 'ipa', 'json', 'csv'];

function pageLanguage() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts.length && parts[parts.length - 1].includes('.')) parts.pop();
  return parts[parts.length - 1] || 'home';
}

function trackingOptedOut() {
  const dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
  return dnt === '1' || dnt === 'yes' || navigator.globalPrivacyControl === true;
}

/** Send "ipa_feature_use" with { feature, language, mode? }. Does nothing without gtag or when opted out. */
export function trackFeature(feature, mode) {
  try {
    if (typeof window.gtag !== 'function' || trackingOptedOut()) return;
    const params = { feature, language: pageLanguage() };
    if (typeof mode === 'string' && mode) params.mode = mode;
    window.gtag('event', 'ipa_feature_use', params);
  } catch (e) {
    // Analytics must never affect the page.
  }
}

function readChoice(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function writeChoice(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {
    // Storage unavailable: behave as before.
  }
}

const displayKey = () => 'ipa_display_format:' + pageLanguage();
const romanKey = () => 'ipa_romanization:' + pageLanguage();

/** Saved display format for this language page, or '' (the default). */
export function loadDisplayFormat() {
  const saved = readChoice(displayKey());
  return DISPLAY_FORMATS.includes(saved) ? saved : '';
}

export function saveDisplayFormat(value) {
  if (DISPLAY_FORMATS.includes(value)) writeChoice(displayKey(), value);
}

/** Check the saved romanization radio, if it still exists. Returns its id or null. */
export function restoreRomanization(selector) {
  if (!selector) return null;
  const saved = readChoice(romanKey());
  if (!saved) return null;
  const radio = document.querySelector(selector + '[id="' + CSS.escape(saved) + '"]');
  if (!radio) return null;
  radio.checked = true;
  return saved;
}

export function saveRomanization(id) {
  if (id) writeChoice(romanKey(), id);
}

