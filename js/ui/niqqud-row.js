// The Settings row under "Accurate Hebrew pronunciation": whether the vowel marks work on
// this device, and a button that says one sentence twice, first as written and then with
// the vowel marks the voice gets (also shown on screen), so the difference can be heard.

import { el } from './sheet.js';
import { t } from '../i18n/i18n.js';
import * as niqqud from '../speech/niqqud.js';
import { settings } from '../store/settings.js';

// Said in Hebrew whatever the app language: the comparison is about Hebrew.
const FIRST = 'פַּעַם רִאשׁוֹנָה, בְּלִי נִקּוּד:';
const THEN = 'וְעַכְשָׁו, עִם נִקּוּד:';

/** @param {(text: string) => void} say  speak Hebrew text with the Hebrew voice */
export function niqqudRow(say) {
  const note = el('p', { class: 'note' });
  const sample = el('p', { class: 'niq-sample', dir: 'rtl' });
  sample.hidden = true;
  const show = () => { note.textContent = t(settings.get('niqqud') ? 'niqStatus_' + niqqud.status() : 'niqStatus_off'); };
  show();
  const btn = el('button', { class: 'btn', text: t('niqCompare'), onclick: async () => {
    btn.disabled = true;
    note.textContent = t('niqStatus_loading');
    const plain = t('niqSample');
    const marked = await niqqud.markText(plain);
    btn.disabled = false;
    show();
    if (!marked) { note.textContent = t('niqStatus_failed'); return; }
    sample.hidden = false;
    sample.textContent = marked;
    say(`${FIRST} ${plain} ... ${THEN} ${marked}`);
  } });
  return el('div', { class: 'field' }, note, el('div', { class: 'row' }, btn), sample);
}
