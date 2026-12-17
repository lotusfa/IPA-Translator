import { initDarkMode, initLocaleSelector } from './js/page/page-shared.js';

initDarkMode('dark-mode-toggle');
initLocaleSelector({ languagesPath: './config/languages.json', localeBasePath: './config/locale', defaultLocale: 'english' });

// Build language grids from config
fetch('./config/languages.json')
  .then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  })
  .then(({ languages }) => {
    const sorted = [...languages].sort((a, b) => a.name.localeCompare(b.name));
    const links = sorted.map(lang =>
      `<li><a href="./${lang.code}/index.html">${lang.name}</a></li>`
    ).join('');

    // Main grid (no <li> wrapper for grid layout)
    const grid = document.getElementById('language-grid');
    if (grid) {
      grid.innerHTML = sorted.map(lang =>
        `<a href="./${lang.code}/index.html">${lang.name}</a>`
      ).join('');
    }

    // Footer language list
    const footer = document.getElementById('lang-buttons-container');
    if (footer) footer.innerHTML = links;
  })
  .catch((err) => {
    console.error('Failed to load language list:', err);
    const grid = document.getElementById('language-grid');
    if (grid) grid.textContent = 'Failed to load language list.';
  });
