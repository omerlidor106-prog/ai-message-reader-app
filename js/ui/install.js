// "Install as an app" in Settings (brought over from the visual learner): an icon on the
// computer or phone that opens the reader in its own window and works offline for messages
// already opened. Where the browser offers installing (Chrome, Edge), the button opens its
// own install window; elsewhere (iPhone, or before the browser has offered it) the row says
// how to do it by hand. Not shown inside the Android app (it is already an app), nor when
// already installed and opened as one.

import { el } from './sheet.js';
import { t } from '../i18n/i18n.js';
import { isNative } from '../android/bridge.js';

let offer = null; // the browser's install offer, kept until used
let installed = false;

const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

export function initInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; });
  addEventListener('appinstalled', () => { installed = true; offer = null; });
}

/** The Settings rows: a button when the browser offers installing, else how to do it by hand. */
export function installRows() {
  if (isNative) return [];
  const box = el('div', { class: 'field' }, el('span', { class: 'label', text: t('installTitle') }));
  if (installed || standalone()) { box.append(el('p', { class: 'note', text: t('installDone') })); return [box]; }
  if (offer) {
    const out = el('p', { class: 'note', role: 'status' });
    box.append(el('button', { class: 'btn primary', text: t('installBtn'), onclick: async (e) => {
      if (!offer) return;
      const btn = e.currentTarget;
      offer.prompt();
      try { const r = await offer.userChoice; if (r && r.outcome === 'accepted') { btn.hidden = true; out.textContent = t('installDone'); } } catch (err) { /* closed */ }
      offer = null;
    } }), out);
  } else {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    box.append(el('p', { class: 'note', text: t(ios ? 'installIos' : 'installHand') }));
  }
  return [box];
}
