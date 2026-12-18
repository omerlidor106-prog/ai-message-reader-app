// The person's preferences, kept on this device.
// Another app that uses this engine names its own storage on its page,
// <html data-store="visual-learner">, so the two apps never share settings, and adds its
// own settings with settings.addDefaults({...}) before reading them.

const STORE_NAME = typeof document !== 'undefined' ? document.documentElement.dataset.store : '';
const KEY = STORE_NAME ? STORE_NAME + '.settings.v1' : 'reader.settings.v1';

export const DEFAULTS = {
  rate: 1,
  mathLang: 'auto', // 'auto' | 'he' | 'en'
  voiceHe: '',
  voiceEn: '',
  fontSize: 19,
  autoScroll: true,
  autoStart: false,
  niqqud: true, // add Hebrew vowel marks to what the voice says (speech/niqqud.js)
  theme: 'auto', // 'auto' | 'light' | 'dark'
  uiLang: 'he', // 'he' | 'en'
  dockPinned: false,
  dockSide: 'bottom', // 'bottom' | 'right' | 'left' (the side column needs a wide screen)
};

let state = { ...DEFAULTS };
try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* private mode */ }

const listeners = new Set();

export const settings = {
  get: (k) => state[k],
  all: () => ({ ...state }),
  set(k, v) {
    if (state[k] === v) return;
    state[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    for (const f of listeners) f(k, v);
  },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  /** Another app's own settings: their starting values (kept values win). */
  addDefaults(d) {
    Object.assign(DEFAULTS, d);
    for (const k of Object.keys(d)) if (!(k in state)) state[k] = d[k];
  },
};
