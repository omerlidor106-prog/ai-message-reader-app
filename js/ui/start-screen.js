// The start screen after a message was pasted or a file chosen (brought over from the
// visual learner): the big paste area becomes a thin strip on top ("paste another text"),
// with the start of the received text under it, fading out, so it is clear what arrived.
// Under it, "Start reading" opens the message and starts reading it.

import { t } from '../i18n/i18n.js';

const PEEK = 600; // characters of the received text shown under the strip

/**
 * @param {object} o
 * @param {HTMLElement} o.box     holds the paste area and the peek (gets class "got")
 * @param {HTMLElement} o.zone    the paste area
 * @param {HTMLElement} o.peek    the start of the received text
 * @param {HTMLElement} o.goRow   the row with the start button
 * @param {HTMLButtonElement} o.btnGo
 * @param {(c: object) => void} o.onGo
 */
export function initStartScreen({ box, zone, peek, goRow, btnGo, onGo }) {
  let pending = null;

  /** A text arrived on the start screen: hold it until "Start reading" is pressed. */
  function take(c, result) {
    pending = c;
    box.classList.add('got');
    zone.textContent = '';
    zone.dataset.i18nPh = 'pasteAnother';
    zone.dataset.ph = t('pasteAnother');
    peek.textContent = String(result.text || '').slice(0, PEEK);
    peek.hidden = false;
    goRow.hidden = false;
    btnGo.focus({ preventScroll: true });
  }

  function clear() {
    pending = null;
    box.classList.remove('got');
    zone.dataset.i18nPh = 'pasteHere';
    zone.dataset.ph = t('pasteHere');
    peek.textContent = '';
    peek.hidden = true;
    goRow.hidden = true;
  }

  btnGo.addEventListener('click', () => { const c = pending; clear(); if (c) onGo(c); });

  return { take, clear, get pending() { return pending; } };
}
