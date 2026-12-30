/**
 * Analysis of user's input issue
 * 
 * User input: /kwɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/
 * Expected output: /gwok3 zai3 jam1 biu1/
 * normalizeIPA treats "kw" as "kʷ", so both spellings produce the same Jyutping.
 * 
 * The syllable breakdown:
 * 1. /kwɔ:k˧/ - WRONG notation (should be /kʷɔ:k˧/)
 * 2. /tsɐi˧/ - Correct
 * 3. /jɐm˥/ - Correct  
 * 4. /pi:u˥/ - Correct
 */

import { formatYueJyutping } from '../../js/format/yue.format.js';

console.log('\n=== User Input Analysis ===\n');

console.log('User input: /kwɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/');
console.log('Current output:  ', formatYueJyutping('/kwɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/'));
console.log('Expected output: /gwok3 zai3 jam1 biu1/');
console.log();

console.log('Correct IPA notation: /kʷɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/');
console.log('Correct output:     ', formatYueJyutping('/kʷɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/'));
console.log();

const friendly = formatYueJyutping('/kwɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/');
const proper = formatYueJyutping('/kʷɔ:k˧ tsɐi˧ jɐm˥ pi:u˥/');
if (friendly !== '/gwok3 zai3 jam1 biu1/' || friendly !== proper) {
  console.log('FAIL', friendly, proper);
  process.exit(1);
}

