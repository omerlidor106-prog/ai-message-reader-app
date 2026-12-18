// Hebrew vowel marks (niqqud) for what the voice says, added on the device.
// Hebrew is written without vowels, so the device voice guesses how to say each word and
// often guesses wrong. Nakdimon (vendor/nakdimon, MIT) restores the vowels from context;
// the voices read them. Only the spoken text gets the marks: the screen is unchanged.
//
// The model (~21 MB) and its engine (~11 MB, vendor/onnxruntime) load only when a message
// with Hebrew is opened and the setting is on; after that the service worker keeps them,
// so it works offline. Whole sentences are marked (context matters), in the background,
// starting from where the reading is; a sentence not ready yet is spoken as before.

const VENDOR = new URL('../../vendor/', import.meta.url).href;
const HEB = /[\u05D0-\u05EA]/;
const MARK = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/;

let model = null;
let loading = null;
let failed = false;

let gen = 0;          // which document the work belongs to
let words = new Map(); // token index -> word with vowel marks
let todo = [];         // sentence indices not done yet
let next = 0;          // where to continue in todo
let ready = () => {};  // called once a whole document is done
let firstDone = () => {};

function loadModel() {
  if (model || failed) return Promise.resolve(model);
  loading = loading || (async () => {
    const ort = await import(VENDOR + 'onnxruntime/ort.wasm.min.mjs');
    ort.env.wasm.numThreads = 1; // threads need special page headers that a static site lacks
    ort.env.wasm.wasmPaths = VENDOR + 'onnxruntime/';
    const { createDiacritizer } = await import(VENDOR + 'nakdimon/index.js');
    const card = await (await fetch(VENDOR + 'nakdimon/Nakdimon.onnx.json')).json();
    model = await createDiacritizer(ort, VENDOR + 'nakdimon/Nakdimon.onnx', card);
    return model;
  })().catch((e) => { failed = true; console.warn('niqqud unavailable', e); return null; });
  return loading;
}

/**
 * Lays the marked text over the original words. The model keeps every letter and only adds
 * marks, so after removing the marks the text must equal the input; otherwise nothing is used.
 * @returns {string[] | null} one marked string per input character
 */
export function alignMarks(input, output) {
  input = Array.from(input);
  const out = [];
  for (const ch of output) {
    if (MARK.test(ch)) { if (!out.length) return null; out[out.length - 1] += ch; }
    else out.push(ch);
  }
  if (out.length !== input.length) return null;
  for (let i = 0; i < input.length; i++) if (out[i][0] !== input[i]) return null;
  return out;
}

/**
 * The model writes the everyday spelling plus vowels, so a doubled ו or י keeps an extra
 * letter with no marks (הִתְכַּוַּונְתָּ). Voices read that letter aloud ("hitkawaneta"); vowel-marked
 * Hebrew drops it (הִתְכַּוַּנְתָּ), so the extra one goes.
 */
export function speakable(s) {
  return s.replace(/([\u05D5\u05D9])([\u0591-\u05C7]+)\1(?![\u0591-\u05C7])/g, '$1$2');
}

/** Marks one sentence and stores its Hebrew words. */
async function markSentence(tokens, sent) {
  const list = [];
  for (let i = sent.start; i <= sent.end; i++) {
    const t = tokens[i];
    if (t.kind === 'word' && !t.code) list.push(i);
  }
  if (!list.some((i) => HEB.test(tokens[i].text))) return;
  const input = list.map((i) => tokens[i].text.replace(new RegExp(MARK.source, 'g'), '')).join(' ');
  const chars = alignMarks(input, await model.diacritize(input));
  if (!chars) return;
  let at = 0;
  const found = [];
  for (const i of list) {
    const len = Array.from(tokens[i].text.replace(new RegExp(MARK.source, 'g'), '')).length;
    if (HEB.test(tokens[i].text)) found.push([i, speakable(chars.slice(at, at + len).join(''))]);
    at += len + 1;
  }
  return found;
}

/**
 * A new document is shown. Starts marking it (if on) from sentence `fromSent`.
 * @param {() => void} onReady  called when the whole document is marked
 * @returns {Promise<void>} settles when the first sentence is marked (or there is nothing to do)
 */
export function loadDoc(tokens, sentences, fromSent, on, onReady) {
  const my = ++gen;
  firstDone();
  const first = new Promise((r) => { firstDone = r; });
  words = new Map();
  todo = [];
  next = 0;
  ready = onReady || (() => {});
  if (!on || !sentences.length || !tokens.some((t) => t.kind === 'word' && HEB.test(t.text))) { firstDone(); return first; }
  const n = sentences.length;
  for (let k = 0; k < n; k++) todo.push((fromSent + k) % n);
  run(my, tokens, sentences).finally(() => firstDone());
  return first;
}

/** Reading jumped: mark from this sentence next. */
export function prioritize(si) {
  const k = todo.indexOf(si);
  if (k >= next) { todo.splice(k, 1); todo.splice(next, 0, si); }
}

async function run(my, tokens, sentences) {
  if (!(await loadModel()) || my !== gen) return;
  while (next < todo.length) {
    if (next === 1) firstDone();
    const si = todo[next++];
    try {
      const found = await markSentence(tokens, sentences[si]);
      if (my !== gen) return;
      if (found) for (const [i, w] of found) words.set(i, w);
    } catch (e) { /* this sentence stays unmarked */ }
    await new Promise((r) => setTimeout(r, 0)); // let the page breathe between sentences
    if (my !== gen) return;
  }
  ready();
}

/** Where the vowel marks stand on this device: 'idle' (not needed yet), 'loading', 'ready', 'failed'. */
export function status() {
  if (model) return 'ready';
  if (failed) return 'failed';
  return loading ? 'loading' : 'idle';
}

/** Marks one piece of text (for the comparison in Settings); null if the model can't load. */
export async function markText(text) {
  if (!(await loadModel())) return null;
  try { return speakable(await model.diacritize(text)); } catch (e) { return null; }
}

/** Start loading the model early when Hebrew is about to be read (no-op if loaded or failed). */
export function warmUp(text) { if (HEB.test(text)) loadModel(); }

/** The word to say for token `ti`: with vowel marks if ready, otherwise undefined. */
export function marked(ti) { return words.get(ti); }

/** Setting turned off: forget the marks of the current document. */
export function clear() { gen++; words = new Map(); todo = []; next = 0; }
