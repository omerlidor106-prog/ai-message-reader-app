// Is everything working here? Keeps the red warning sign (js/ui/problems.js) up to date
// about reading aloud (no speech in this browser, no voice, no Hebrew voice), and gives
// Settings its last rows: "install as an app" and "save a report to send".

import { initProblems } from './problems.js';
import { initReport, reportButton } from './report.js';
import { initInstall, installRows } from './install.js';
import { el } from './sheet.js';
import { t } from '../i18n/i18n.js';
import { speechSupported, voicesFor } from '../speech/voices.js';

/**
 * @param {object} o
 * @param {() => object[]} o.voices   the device voices known so far
 * @param {() => object} o.reading    where the reading is (for the report)
 */
export function initHealth({ voices, reading }) {
  initReport();
  initInstall();
  const problems = initProblems({ button: document.getElementById('btnProblems') });
  const app = { voices, problems: () => problems.list(), reading };
  problems.setFooter(() => reportButton(app));
  if (!speechSupported()) problems.set('speech', 'probSpeech');

  return {
    problems,
    /** The device's voices are known (or changed): no voice at all, or no Hebrew voice? */
    checkVoices(list) {
      if (!speechSupported()) return;
      if (list && list.length) problems.clear('voices'); else problems.set('voices', 'probVoices');
      if (list && list.length && !voicesFor(list, 'he').length) problems.set('voiceHe', 'probVoiceHe');
      else problems.clear('voiceHe');
    },
    /** Rows at the bottom of Settings. */
    settingsRows: () => [...installRows(), el('div', { class: 'field' }, reportButton(app))],
  };
}
