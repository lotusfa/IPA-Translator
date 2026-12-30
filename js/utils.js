/**
 * Core Utilities - Shared primitives used by ipa.js and page/ modules.
 * Contains DOM utilities, data loading, and event helpers.
 */

// ============================================
// Data Loading
// ============================================

/**
 * Normalize IPA data from JSON format into a flat lookup object
 * Simply gets the first key from the JSON and uses its array
 * This works universally for all single-key formats: "yue", "en_US", "zh_hans", etc.
 *
 * @param {object} langData - Raw JSON data
 * @returns {object} Flat lookup object: { word: ipa, char: ipa }
 */
export function normalizeIPAData(langData) {
  const normalized = {};

  // Get the first (and typically only) key from the JSON
  // This works for all single-key formats: "yue", "en_US", "zh_hans", etc.
  const firstKey = Object.keys(langData)[0];
  const dataArray = firstKey ? langData[firstKey] : [];

  // Flatten into lookup object
  if (Array.isArray(dataArray)) {
    dataArray.forEach(entry => {
      Object.keys(entry).forEach(key => {
        normalized[key] = entry[key];
      });
    });
  }

  return normalized;
}

/**
 * Load IPA database from JSON file with error handling
 * Simply loads the JSON and normalizes using the first key
 *
 * @param {object} options - Configuration object:
 *   @param {string} options.basePath - Base path to JSON file (e.g., "../json/yue.json")
 *   @param {function} options.onSuccess - Callback with normalized lookup object
 *   @param {function} [options.onError] - Optional error callback
 *
 * Example usage:
 *   loadIPADatabase({ basePath: '../json/yue.json', onSuccess: (data) => { ... } });
 */
export function loadIPADatabase(options) {
  const { basePath, onSuccess, onError } = options;

  var xmlhttp = new XMLHttpRequest();

  xmlhttp.onreadystatechange = function () {
    if (this.readyState == 4 && this.status == 200) {
      let langData;
      try {
        langData = JSON.parse(this.responseText);
      } catch (e) {
        const errorMsg = "Invalid JSON in IPA database";
        console.error(errorMsg, e);
        if (onError) onError(errorMsg);
        return;
      }
      const lookup = normalizeIPAData(langData);
      onSuccess(lookup);
    } else if (this.readyState == 4) {
      const errorMsg = "Failed to load database: " + this.status;
      console.error(errorMsg);
      if (onError) onError(errorMsg);
    }
  };

  xmlhttp.onerror = function () {
    const errorMsg = "Network error loading IPA database";
    console.error(errorMsg);
    if (onError) onError(errorMsg);
  };

  xmlhttp.open("GET", basePath, true);
  xmlhttp.send();
}

// ============================================
// DOM Utilities
// ============================================

/**
 * Safely set DOM element value
 * @param {string} elementId - Element ID
 * @param {string} value - Value to set
 */
export function setElementValue(elementId, value) {
  const el = document.getElementById(elementId);
  if (el) el.value = value;
}

/**
 * Set element value with fade-in animation for smoother visual transition
 * @param {string} elementId - Element ID
 * @param {string} value - Value to set
 * @param {number} animationDuration - Animation duration in ms (default: 300)
 */
export function setElementValueAnimated(elementId, value, animationDuration = 300) {
  const el = document.getElementById(elementId);
  if (!el) return;

  el.value = value;

  // Apply fade-in animation
  el.classList.add('ipa-fade-in');

  // Remove animation class after completion
  setTimeout(() => {
    el.classList.remove('ipa-fade-in');
  }, animationDuration);
}

/**
 * Check if element exists and is checked (for checkboxes/radios)
 * @param {string} elementId - Element ID
 * @returns {boolean} Whether element exists and is checked
 */
export function isElementChecked(elementId) {
  const el = document.getElementById(elementId);
  return el && el.checked;
}

/**
 * Keep Tab inside an open dialog and restore focus when it closes.
 * Returns a release function. Call it from the dialog's close path.
 * @param {HTMLElement} overlay
 * @param {object} [options]
 * @param {function} [options.onClose]
 * @param {HTMLElement} [options.initialFocus]
 * @param {HTMLElement} [options.previouslyFocused]
 */
export function bindDialog(overlay, options = {}) {
  const { onClose, initialFocus, previouslyFocused } = options;
  const returnTo = previouslyFocused || document.activeElement;
  const dialog = overlay.querySelector('[role="dialog"]') || overlay;
  let released = false;

  const focusable = () => [...dialog.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )].filter((el) => {
    if (el.disabled) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });

  const onKey = (e) => {
    if (overlay.style.display === 'none') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (onClose) onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusable();
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !dialog.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  document.addEventListener('keydown', onKey);
  const target = initialFocus || focusable()[0];
  if (target && typeof target.focus === 'function') target.focus();

  return function release() {
    if (released) return;
    released = true;
    document.removeEventListener('keydown', onKey);
    if (returnTo && typeof returnTo.focus === 'function' && document.contains(returnTo)) {
      returnTo.focus();
    }
  };
}
