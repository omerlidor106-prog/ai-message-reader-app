// Every way a message comes in, and where it goes:
// - the Paste button reads the clipboard straight in (no side panel; a short note when the
//   clipboard is empty or the browser won't let it be read),
// - "Choose a file" (text, Markdown, HTML or PDF),
// - the paste box on the start screen, and Ctrl+V anywhere.
// On the start screen a new message waits there (js/ui/start-screen.js shows its start and
// "Start reading"); with a message already open, or with "start reading right after
// pasting" on, it opens at once.

import { importContent, isOnlyLink } from './import.js';
import { readClipboard, attachPasteZone, attachGlobalPaste } from './sources.js';
import { pickTextFile } from './file-pick.js';
import { initStartScreen } from '../ui/start-screen.js';
import { closeSheet } from '../ui/sheet.js';
import { toast } from '../ui/dialog.js';
import { t } from '../i18n/i18n.js';
import { isNative, nativeVersion } from '../android/bridge.js';

const $ = (id) => document.getElementById(id);
const CLIPBOARD_WAIT = 8000; // a clipboard that never answers counts as empty after this

/**
 * @param {object} o
 * @param {() => boolean} o.docOpen        is a message on screen now?
 * @param {() => boolean} o.autoStart      open and read at once, without the start screen?
 * @param {(c: object, read: boolean) => void} o.open   show the message (and read it when `read`)
 * @param {(text: string) => void} [o.onHold]  a text waits on the start screen (get ready for it)
 */
export function initIntake({ docOpen, autoStart, open, onHold }) {
  const start = initStartScreen({
    box: $('pasteBox'), zone: $('pasteZone'), peek: $('pastePeek'), goRow: $('goRow'), btnGo: $('btnGo'),
    onGo: (c) => open(c, true),
  });

  function take(c) {
    if (docOpen() || autoStart()) { open(c, autoStart()); return; }
    if (!c.html && isOnlyLink(c.text)) { toast(t('toastLinkOnly'), 7000); return; }
    const result = importContent(c);
    if (!result) { toast(t('toastPasteEmpty')); return; }
    closeSheet();
    start.take(c, result);
    if (onHold) onHold(result.text || '');
  }

  async function pasteButton() {
    const late = new Promise((r) => setTimeout(() => r(null), CLIPBOARD_WAIT));
    const c = await Promise.race([readClipboard().catch(() => null), late]);
    if (c) take(c);
    else toast(t('pasteNothing'), 6000);
  }

  async function chooseFile() {
    const c = await pickTextFile(() => toast(t('pdfReading'), 4000));
    if (c === 'bad' || c === 'noText') toast(t(c === 'bad' ? 'fileUnreadable' : 'pdfNoText'), 7000);
    else if (c) take(c);
  }

  $('btnPaste').addEventListener('click', pasteButton);
  // Inside the Android app, choosing a file needs app version 3 or newer.
  $('btnFile').hidden = isNative && nativeVersion() < 3;
  $('btnFile').addEventListener('click', chooseFile);
  attachPasteZone($('pasteZone'), take);
  attachGlobalPaste(take);

  return {
    take,
    /** Back on the start screen: forget a message that was waiting there. */
    clear: () => start.clear(),
  };
}
