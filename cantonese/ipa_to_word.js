/**
 * Cantonese IPA → word.
 * Same page setup as cantonese/main.js. The dictionary is inverted in the browser.
 */

import { initIPAToWordPage } from '../js/page/ipa-to-word-page.js';
import { processTextCharBased } from '../js/ipa.js';
import {
  formatIPA_org,
  formatIPA_num,
  formatYueJyutping,
  formatYueGuangzhou,
  formatYueAcademy,
  formatYueYale,
  formatYueLiu
} from '../js/format/yue.format.js';

initIPAToWordPage({
  defaultLocale: 'cantonese',
  databasePath: '../json/yue.json',
  process: processTextCharBased,
  formatMapping: {
    IPA_org: formatIPA_org,
    IPA_num: formatIPA_num,
    Jyutping: formatYueJyutping,
    Guangzhou: formatYueGuangzhou,
    Academy: formatYueAcademy,
    Yale: formatYueYale,
    Liu: formatYueLiu
  },
  formatNames: {
    IPA_org: 'IPA',
    IPA_num: 'IPA - 數字',
    Jyutping: '粵拼',
    Guangzhou: '廣拼',
    Academy: '教院',
    Yale: '耶魯',
    Liu: '劉錫祥'
  },
  accentMap: { 'ê': 'e' },
  labels: {
    loading: '載入字典…',
    noneChecked: '請至少剔選一種格式。',
    none: '搵唔到對應嘅字。',
    loose: '冇聲調，列出所有聲調',
    partial: '先配對「{query}」，餘下：{rest}',
    detail: '詳情',
    detailSep: '：'
  },
  locale: { textAndIpa: '(文字 /ipa/)', ruby: '疊羅漢', onlyIpa: '只有 /ipa/' },
  maxWordLength: 6,
  ttsLanguage: 'zh-HK',
  gameLabel: 'cantonese',
  languageSelectorId: 'lang-selector-btn',
  footerToolsContainerId: 'footer-tools',
  toolsConfig: [
    { id: 'share-btn', icon: 'share', label: '分享', type: 'share', visible: 'after-translate' },
    { id: 'ipa-list', icon: 'globe', label: 'IPA 資料庫', type: 'link', href: './ipa_list.html' },
    { id: 'game-btn', icon: 'gamepad', label: '測驗小遊戲', type: 'game', visible: 'after-translate' },
    { id: 'lang-btn', icon: 'lang', label: '其他語言', type: 'lang' },
  ]
});
