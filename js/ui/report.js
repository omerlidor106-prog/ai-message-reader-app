// "Save a report to send" (the idea comes from the visual learner): one press makes one
// file with what is needed to see why something went wrong on the owner's device: the
// device and browser, the voices it has, the settings, what the red warning sign lists,
// where the reading is in the open message, and the last script errors. No message text
// and no history is put in it. It can be saved as a file, copied, or (on a phone, and in
// the Android app) sent with the share menu; the owner attaches it in the chat.

import { el, openSheet } from './sheet.js';
import { t } from '../i18n/i18n.js';
import { settings } from '../store/settings.js';
import { isNative, nativeVersion, call } from '../android/bridge.js';

const errors = []; // the last few script errors, newest last
const MAX_ERRORS = 20;

/** Start remembering script errors (call once, early). */
export function initReport() {
  const keep = (msg) => { errors.push({ at: new Date().toISOString(), msg: String(msg).slice(0, 500) }); if (errors.length > MAX_ERRORS) errors.shift(); };
  addEventListener('error', (e) => keep(`${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
  addEventListener('unhandledrejection', (e) => keep(e.reason && e.reason.stack ? e.reason.stack : e.reason));
}

/**
 * @param {object} app  what the report reads from
 * @param {() => object[]} app.voices     the device voices
 * @param {() => object[]} app.problems   what the red sign lists
 * @param {() => object} app.reading      { open, tokens, sentences, pos, playing, rate }
 */
export function buildReport(app) {
  const synth = globalThis.speechSynthesis;
  const report = {
    madeAt: new Date().toISOString(),
    page: location.href.split('?')[0],
    device: {
      userAgent: navigator.userAgent,
      languages: navigator.languages,
      screen: `${screen.width}x${screen.height} @${devicePixelRatio}`,
      window: `${innerWidth}x${innerHeight}`,
      androidApp: isNative ? nativeVersion() : null,
      installedApp: matchMedia('(display-mode: standalone)').matches,
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
    },
    settings: settings.all(),
    voices: app.voices().map((v) => ({ name: v.name, lang: v.lang, local: v.localService, default: !!v.default })),
    problems: app.problems().map((p) => p.code),
    reading: app.reading(),
    speech: synth ? { speaking: synth.speaking, pending: synth.pending, paused: synth.paused } : null,
    errors: errors.slice(),
  };
  return JSON.stringify(report, null, 1);
}

const fileName = () => 'message-reader-report-' + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '') + '.json';

/** The sheet: what the report holds, then "send", "save file" and "copy". */
export function openReport(app) {
  const out = el('p', { class: 'note', role: 'status', text: '' });
  const make = () => buildReport(app);
  const buttons = [];
  // Inside the Android app (version 3 and up) or on a phone browser: the share menu.
  if (isNative ? nativeVersion() >= 3 : !!navigator.share) {
    buttons.push(el('button', { class: 'btn primary', type: 'button', text: t('repShare'), onclick: async () => {
      if (isNative) { call('shareText', t('repTitle'), make()); return; }
      try { await navigator.share({ title: t('repTitle'), text: make() }); } catch (e) { /* closed */ }
    } }));
  }
  if (!isNative) {
    buttons.push(el('button', { class: 'btn' + (buttons.length ? '' : ' primary'), type: 'button', text: t('repSave'), onclick: () => {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([make()], { type: 'application/json' }));
        a.download = fileName();
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        out.textContent = t('repSaved', a.download);
      } catch (e) { out.textContent = t('repFailed'); }
    } }));
  }
  buttons.push(el('button', { class: 'btn', type: 'button', text: t('repCopy'), onclick: async () => {
    try { await navigator.clipboard.writeText(make()); out.textContent = t('repCopied'); }
    catch (e) { out.textContent = t('repCopyFailed'); }
  } }));
  openSheet(t('repTitle'), el('div', { class: 'report-sheet' },
    el('p', { text: t('repWhat') }),
    el('p', { class: 'note', text: t('repPrivate') }),
    el('div', { class: 'row' }, ...buttons), out));
}

/** The button that opens it (Settings, and the bottom of the warning sign's list). */
export const reportButton = (app) => el('button', { class: 'btn report-btn', type: 'button', text: t('repButton'), onclick: () => openReport(app) });
