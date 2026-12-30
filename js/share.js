/**
 * Share Module — compress/encode data into shareable URLs and render share buttons.
 * Used by: game/game.js, js/page/ipa-index-page.js (translation pages)
 */

import { svgShare, svgCopy, svgTick, svgDownload } from './svg.js';
import { bindDialog } from './utils.js';

async function readStreamChunks(reader) {
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

// ============================================
// Encoding / Decoding
// ============================================

export async function compressAndEncode(data) {
  const json = JSON.stringify(data);
  if ('CompressionStream' in globalThis) {
    const stream = new CompressionStream('deflate');
    const writer = stream.writable.getWriter();
    writer.write(new TextEncoder().encode(json));
    writer.close();
    const bytes = await readStreamChunks(stream.readable.getReader());
    return btoa(String.fromCharCode(...bytes));
  }
  return btoa(unescape(encodeURIComponent(json)));
}

export async function decodeAndDecompress(b64) {
  try {
    const json = atob(b64);
    if ('CompressionStream' in globalThis) {
      const bytes = Uint8Array.from(json, c => c.charCodeAt(0));
      const stream = new DecompressionStream('deflate');
      const writer = stream.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const decompressed = await readStreamChunks(stream.readable.getReader());
      return JSON.parse(new TextDecoder().decode(decompressed));
    }
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch {
    return null;
  }
}

// ============================================
// URL Helpers
// ============================================

export function parseShareFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const b64 = params.get('d');
  if (!b64) return null;
  return decodeAndDecompress(b64);
}

export function clearShareParams() {
  const url = new URL(window.location.href);
  url.searchParams.delete('d');
  window.history.replaceState({}, '', url);
}

// ============================================
// Clipboard
// ============================================

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

// ============================================
// Share Modal
// ============================================

let shareModalInstance = null;

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function getShareModal() {
  if (!shareModalInstance) {
    shareModalInstance = buildShareModal();
  }
  return shareModalInstance;
}

async function getShareLabels() {
  const savedLocale = localStorage.getItem('ipa_locale');
  if (!savedLocale) return { share: 'Share', json: 'JSON', csv: 'CSV' };
  try {
    const resp = await fetch(`../config/locale/${savedLocale}.json`);
    if (!resp.ok) return { share: 'Share', json: 'JSON', csv: 'CSV' };
    const data = await resp.json();
    return {
      share: data.share_modal_share || 'Share',
      json: data.share_modal_json || 'JSON',
      csv: data.share_modal_csv || 'CSV',
    };
  } catch {
    return { share: 'Share', json: 'JSON', csv: 'CSV' };
  }
}

function buildShareModal() {
  const overlay = document.createElement('div');
  overlay.className = 'share-modal-overlay';
  overlay.innerHTML = `
    <div class="share-modal" role="dialog" aria-modal="true">
      <button class="share-modal-close btn-icon" aria-label="Close">&times;</button>
      <div class="share-action-row"></div>
      <div class="share-url-input">
        <input class="share-url-field" type="text" readonly />
        <button class="copy-link-btn btn-icon" aria-label="Copy">${svgCopy}</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  const closeBtn = overlay.querySelector('.share-modal-close');
  const actionRow = overlay.querySelector('.share-action-row');
  const copyBtn = overlay.querySelector('.copy-link-btn');
  const urlField = overlay.querySelector('.share-url-field');

  let currentUrl = '';
  let releaseFocus = () => {};

  const close = () => {
    if (overlay.style.display === 'none') return;
    overlay.style.display = 'none';
    releaseFocus();
  };

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  copyBtn.addEventListener('click', async () => {
    const ok = await copyToClipboard(currentUrl);
    if (!ok) {
      copyBtn.setAttribute('aria-label', 'Copy failed');
      setTimeout(() => copyBtn.setAttribute('aria-label', 'Copy'), 1500);
      return;
    }
    copyBtn.innerHTML = svgTick;
    setTimeout(() => { copyBtn.innerHTML = svgCopy; }, 2000);
  });

  // Native share button — created fresh on each show() to pick up current locale labels
  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

  const show = async (getShareDataOrOpts) => {
    const previouslyFocused = document.activeElement;
    // Accept either a function (backward compat for game) or { getShareData, showExport }
    const opts = typeof getShareDataOrOpts === 'function'
      ? { getShareData: getShareDataOrOpts }
      : getShareDataOrOpts;
    const { getShareData, showExport } = opts;

    const data = await Promise.resolve(getShareData());
    if (!data) return;
    const b64 = await compressAndEncode(data);
    const url = new URL(window.location.href);
    url.searchParams.set('d', b64);
    currentUrl = url.toString();
    urlField.value = currentUrl;

    // Clear previous action buttons
    actionRow.innerHTML = '';

    const labels = await getShareLabels();

    // Add native share button if available
    if (typeof navigator.share === 'function' || isLocalhost) {
      const nativeShareBtn = document.createElement('button');
      nativeShareBtn.className = 'share-circle-btn';
      nativeShareBtn.innerHTML = `${svgShare}<span>${labels.share}</span>`;
      nativeShareBtn.addEventListener('click', async () => {
        try {
          await navigator.share({ url: currentUrl });
        } catch { /* user cancelled */ }
      });
      actionRow.appendChild(nativeShareBtn);
    }

    // Export buttons (translator only)
    if (showExport) {
      const jsonBtn = document.createElement('button');
      jsonBtn.className = 'share-circle-btn';
      jsonBtn.innerHTML = `${svgDownload}<span>${labels.json}</span>`;
      jsonBtn.addEventListener('click', () => {
        downloadFile(JSON.stringify(data, null, 2), 'ipa-data.json', 'application/json');
      });
      actionRow.appendChild(jsonBtn);

      const csvBtn = document.createElement('button');
      csvBtn.className = 'share-circle-btn';
      csvBtn.innerHTML = `${svgDownload}<span>${labels.csv}</span>`;
      csvBtn.addEventListener('click', () => {
        const pairs = data.pairs || [];
        const formatted = data.formattedPairs || [];
        const rows = [['word', 'ipa', 'formatted_ipa']];
        for (let i = 0; i < pairs.length; i++) {
          rows.push([
            csvEscape(pairs[i][0]),
            csvEscape(pairs[i][1]),
            csvEscape(formatted[i] ? formatted[i][1] : pairs[i][1])
          ]);
        }
        downloadFile(rows.map(r => r.join(',')).join('\n'), 'ipa-data.csv', 'text/csv');
      });
      actionRow.appendChild(csvBtn);
    }

    releaseFocus();
    overlay.style.display = 'flex';
    releaseFocus = bindDialog(overlay, {
      onClose: close,
      initialFocus: closeBtn,
      previouslyFocused
    });
  };

  return { overlay, show, close, actionRow };
}
