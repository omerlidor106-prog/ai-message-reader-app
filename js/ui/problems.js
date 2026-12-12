// The red warning sign in the top bar: shown only while something isn't working (the
// browser can't read aloud, no voice on the device, no Hebrew voice). A tap opens a list
// that says, in plain words, what is wrong and what can be done, with "save a report to
// send" at the bottom. Other parts report with set(code, key) and take it back with
// clear(code); nothing here decides on its own. (Brought over from the visual learner.)

import { el, openSheet } from './sheet.js';
import { t } from '../i18n/i18n.js';

/**
 * @param {{ button: HTMLButtonElement }} o
 * @returns {{ set(code: string, key: string, detail?: string): void, clear(code: string): void,
 *   relabel(): void, setFooter(make: () => Node): void, list(): object[] }}
 */
export function initProblems({ button }) {
  const items = new Map(); // code → { key (its text in strings.js), detail }
  let open = null; // redraws the list while it is showing
  let footer = null; // always at the bottom of the list

  function draw() {
    button.hidden = items.size === 0;
    if (open) open();
  }

  function body() {
    const box = el('div', { class: 'problems-sheet' });
    const fill = () => {
      box.textContent = '';
      if (!items.size) box.append(el('p', { text: t('problemsNone') }));
      for (const { key, detail } of items.values()) {
        const li = el('div', { class: 'problem' }, el('p', { class: 'p-text', text: t(key) }));
        if (detail) li.append(el('p', { class: 'p-detail', text: detail }));
        box.append(li);
      }
      if (footer) box.append(footer());
    };
    fill();
    open = fill;
    return box;
  }

  button.addEventListener('click', () => openSheet(t('problemsTitle'), body(), () => { open = null; }));

  return {
    set(code, key, detail) {
      const old = items.get(code);
      if (old && old.key === key && old.detail === (detail || '')) return;
      items.set(code, { key, detail: detail || '' });
      draw();
    },
    clear(code) { if (items.delete(code)) draw(); },
    relabel: () => { if (open) open(); },
    setFooter(make) { footer = make; },
    list: () => [...items.entries()].map(([code, v]) => ({ code, ...v })),
  };
}
