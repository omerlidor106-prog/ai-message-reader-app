// The reading engine, wired up: getting a text in, showing it, reading it aloud (also in
// the background, with the device's media controls), the dock with speed and progress,
// history and settings. Each part lives in its own module; this file connects them.
//
// SHARED: the visual learner (github.com/omerlidor106-prog/visual_learner) loads this
// engine straight from this app's site, so every change here reaches it too. Its needs are
// options and hooks below, never copies; run its tests before saving a change here.
//
// Options (all optional):
//   scroller     the element the text scrolls in (the visual learner's text half);
//                without it the whole page scrolls
//   tapArea      where a tap reads from a word / pauses (default: the scroller, else the whole page)
//   health       false: no warning sign / install row / report (the app has its own)
//   androidApp   false: don't offer this app's Android app in Settings
// Hooks (all optional):
//   onWord(ti)               the word being read (or jumped to) changed
//   onShown(result, tokens, pos)  a new text is on screen
//   onHome()                 back to the start screen
//   onPending(c, result)     a text arrived on the start screen (the app shows its own)
//   settingsExtra()          extra rows for the settings panel
//   onSetting(key)           a setting changed

import { importContent, isOnlyLink } from './import/import.js';
import { takeSharedText } from './import/sources.js';
import { initIntake } from './import/intake.js';
import { renderDoc } from './reader/render.js';
import { buildSentences } from './reader/sentences.js';
import { Follower } from './reader/follow.js';
import { buildParts } from './speech/utterances.js';
import * as niqqud from './speech/niqqud.js';
import { Player } from './speech/player.js';
import { NativePlayer } from './android/native-player.js';
import { isNative, call } from './android/bridge.js';
import { initAndroidShell } from './android/shell.js';
import { initMediaControls } from './speech/background.js';
import { loadVoices, onVoicesChanged, pickVoice, speechSupported } from './speech/voices.js';
import { speakVoiceSample, keepScreenOn } from './speech/device.js';
import { settings } from './store/settings.js';
import { history } from './store/history.js';
import { initControls } from './ui/controls.js';
import { initProgress } from './ui/progress.js';
import { initSheet, closeSheet, isSheetOpen, el } from './ui/sheet.js';
import { openHistory } from './ui/history-panel.js';
import { openSettings } from './ui/settings-panel.js';
import { toast } from './ui/dialog.js';
import { initDock } from './ui/dock.js';
import { initWhere } from './ui/where.js';
import { initHealth } from './ui/health.js';
import { applyTheme } from './ui/theme.js';
import { initTextSize, applyFontSize } from './ui/text-size.js';
import { t, applyLanguage } from './i18n/i18n.js';

const $ = (id) => document.getElementById(id);
// Chrome on Android stops a page's speech whenever the page is off screen.
// (Inside the Android app, Android itself speaks, so it keeps going.)
const STOPS_WHEN_HIDDEN = !isNative && /Android/i.test(navigator.userAgent);

export function initReading(opts = {}) {
  const hooks = opts;
  const pane = opts.scroller || null;
  const state = { voices: [], tokens: [], sentences: [], blockLangs: [], docId: null, warnedNoHebrew: false };
  let controls = null;
  let progress = null;
  let dock = null;
  let media = null;
  let where = null;
  let intake = null;
  let health = null;

  // Where the text is visible: under the top bar and above the dock (whole page), or
  // inside the scroller, less the part of it the dock covers.
  const dockOverPane = () => Math.max(0, pane.getBoundingClientRect().bottom - (innerHeight - (dock ? dock.height() : 0)));
  const follower = new Follower({
    scroller: pane,
    getAutoScroll: () => settings.get('autoScroll'),
    topOffset: () => (pane ? 0 : $('top').getBoundingClientRect().bottom),
    bottomOffset: () => (pane ? dockOverPane() : dock ? dock.height() : 0),
  });

  const player = new (isNative ? NativePlayer : Player)({
    voiceFor(lang) {
      const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
      if (!v && lang === 'he' && state.voices.length && !state.warnedNoHebrew) {
        state.warnedNoHebrew = true;
        toast(t('toastNoHebrew'), 7000);
      }
      return v;
    },
    partsFor: (sent, fromTi) => buildParts(state.tokens, sent, fromTi, {
      mathLang: settings.get('mathLang'), blockLangs: state.blockLangs, marked: settings.get('niqqud') ? niqqud.marked : null }),
    on: {
      state(on) { controls.setPlaying(on); media.setPlaying(on); syncMedia(); keepScreenOn(on); if (!on) savePos(true); },
      sentence(si) {
        follower.sentence(si); syncMedia();
        // Android app: the vowel-marked text is handed over where a sentence begins (seamless).
        if (state.remarked && player.playing) { state.remarked = false; player.parts = null; player.seek(state.sentences[si].start, true); }
      },
      word(ti) { follower.word(ti); progress.update(ti); savePos(false); if (hooks.onWord) hooks.onWord(ti); },
      end() { savePos(true, 0); progress.done(); },
    },
  });

  let lastSave = 0;
  function savePos(force, pos = player.pos) {
    if (!state.docId) return;
    const now = Date.now();
    if (!force && now - lastSave < 3000) return;
    lastSave = now;
    history.update(state.docId, { pos, updatedAt: now });
  }

  /** Tell the device's media controls where the reading is (for their progress bar). */
  function syncMedia() {
    if (!state.tokens.length) return;
    const { duration, position } = progress.timing(player.pos);
    media.setPosition(duration, position, player.rate);
  }

  const scrollTop = () => (pane || window).scrollTo({ top: 0 });

  // ---- showing a text ----

  function showDoc(result, rec) {
    player.stop();
    const { tokens, blockLangs } = renderDoc(result.doc, $('doc'));
    state.tokens = tokens;
    state.blockLangs = blockLangs;
    state.sentences = buildSentences(tokens);
    state.docId = rec ? rec.id : null;
    follower.load(tokens, state.sentences);
    progress.load(tokens);
    const pos = rec && rec.pos > 0 && rec.pos < tokens.length ? rec.pos : 0;
    player.load(tokens, state.sentences, pos);
    markVowels(pos);
    progress.update(pos);
    $('empty').hidden = true;
    $('doc').hidden = false;
    $('controls').hidden = false;
    document.body.classList.add('has-doc');
    if (dock.pinned()) dock.open();
    requestAnimationFrame(() => where.refresh());
    media.setTitle((rec && rec.title) || result.title, t('appName'));
    call('setTitle', (rec && rec.title) || result.title || '');
    if (hooks.onShown) hooks.onShown(result, tokens, pos);
    if (!tokens.length) { toast(t('toastNoText')); return; }
    if (pos > 0) {
      follower.word(pos);
      follower.pick(pos);
      dock.open();
      requestAnimationFrame(() => follower.reveal(tokens[pos].el, true));
      toast(t('toastResume'));
    } else {
      scrollTop();
    }
  }

  /**
   * Show a text that just came in.
   * o.read: read it now; o.hold: don't start reading yet (the visual learner prepares
   * pictures first). Otherwise it reads only with "start right after pasting" on.
   */
  async function handleContent(c, o = {}) {
    if (!c.html && isOnlyLink(c.text)) { toast(t('toastLinkOnly'), 7000); return; }
    const result = importContent(c);
    if (!result) { toast(t('toastPasteEmpty')); return; }
    closeSheet();
    let rec = null;
    try { rec = await history.add({ title: result.title, html: c.html, raw: c.text, text: result.text }); } catch (e) { /* history unavailable */ }
    if (rec) { rec.pos = 0; history.update(rec.id, { pos: 0 }); }
    showDoc(result, rec);
    if (!o.hold && (o.read || settings.get('autoStart')) && speechSupported() && state.tokens.length) {
      // Give the first sentence a moment to get its Hebrew vowel marks (niqqud.js).
      // Short enough to stay within the tap's permission to start speech.
      const shown = state.tokens;
      await Promise.race([state.firstMarks, new Promise((r) => setTimeout(r, 1500))]);
      if (state.tokens === shown && !player.playing) player.play(0);
    } else if (state.tokens.length) dock.open();
  }

  function openRecord(rec) {
    const result = importContent({ html: rec.html || '', text: rec.raw || rec.text || '' });
    if (!result) { toast(t('toastOpenFail')); return; }
    showDoc(result, rec);
  }

  function goHome() {
    player.stop();
    follower.clear();
    state.docId = null;
    state.tokens = [];
    $('doc').hidden = true;
    $('doc').textContent = '';
    dock.close(true);
    $('controls').hidden = true;
    $('empty').hidden = false;
    document.body.classList.remove('has-doc');
    intake.clear();
    drawRecent();
    scrollTop();
    if (hooks.onHome) hooks.onHome();
  }

  async function drawRecent() {
    const box = $('recent');
    let items = [];
    try { items = (await history.list()).slice(0, 4); } catch (e) { /* no saved history */ }
    box.textContent = '';
    if (!items.length) return;
    box.append(el('h3', { text: t('recent') }));
    for (const rec of items) {
      box.append(el('button', { class: 'recent-item', onclick: () => openRecord(rec) },
        el('span', { class: 'hist-title', text: rec.title || t('untitled') }),
        rec.pos > 0 ? el('span', { class: 'hist-meta', text: t('stoppedMid') }) : null));
    }
  }

  function testVoice(lang) {
    player.pause();
    const v = pickVoice(state.voices, lang, settings.get(lang === 'he' ? 'voiceHe' : 'voiceEn'));
    speakVoiceSample(t(lang === 'he' ? 'sampleHe' : 'sampleEn'), lang, v, settings.get('rate'));
  }

  function openSettingsPanel() {
    const extra = () => [...(health ? health.settingsRows() : []), ...(hooks.settingsExtra ? hooks.settingsExtra() : [])];
    const onSay = (text) => {
      player.pause();
      speakVoiceSample(text, 'he', pickVoice(state.voices, 'he', settings.get('voiceHe')), settings.get('rate'));
    };
    openSettings({ voices: state.voices, onTest: testVoice, onSay, extra, androidApp: opts.androidApp !== false });
  }

  // ---- Hebrew vowel marks for the voice (niqqud.js) ----

  const sentenceOf = (ti) => Math.max(0, state.sentences.findIndex((s) => ti >= s.start && ti <= s.end));

  /** Made in the background from the reading position. The browser asks for each sentence
   *  as it comes; the Android app holds the whole message, so it gets the marked one at the
   *  next sentence start while reading. */
  function markVowels(pos) {
    state.remarked = false;
    state.firstMarks = niqqud.loadDoc(state.tokens, state.sentences, sentenceOf(pos), !!settings.get('niqqud'), () => {
      if (isNative) state.remarked = true;
    });
  }

  /** Jump to a word and give it the bright "start here" mark. */
  function startFrom(ti, autoplay) {
    niqqud.prioritize(sentenceOf(ti));
    follower.follow();
    player.seek(ti, autoplay);
    follower.pick(ti);
  }

  // ---- start ----

  applyTheme();
  applyLanguage();
  initSheet();
  controls = initControls(player);
  dock = initDock({ isPlaying: () => player.playing });
  progress = initProgress({
    player,
    onSeek: (ti) => { startFrom(ti); follower.reveal(state.tokens[ti].el, true); },
    onNow: () => follower.resume(),
  });
  where = initWhere({ follower, progress, getTokens: () => state.tokens,
    topOffset: () => (pane ? pane.getBoundingClientRect().top : $('top').getBoundingClientRect().bottom),
    bottomOffset: () => (pane ? innerHeight - Math.min(pane.getBoundingClientRect().bottom, innerHeight - dock.height()) : dock.height()) });
  controls.onRate = () => { progress.refresh(); syncMedia(); };
  controls.onStep = () => follower.follow();
  media = initMediaControls({
    play: () => player.play(),
    pause: () => player.pause(),
    prev: () => { follower.follow(); player.step(-1); },
    next: () => { follower.follow(); player.step(1); },
    seekTo: (sec) => { if (player.ready) startFrom(progress.tokenAtTime(sec)); },
  }, { keepAlive: !STOPS_WHEN_HIDDEN && !isNative });
  initAndroidShell({
    onShare: (text) => handleContent({ html: '', text }),
    onBack: () => { if (isSheetOpen()) { closeSheet(); return true; } return false; },
  });
  initTextSize({ scroller: pane });

  settings.onChange((k) => {
    if (k === 'fontSize') applyFontSize();
    if (k === 'theme') applyTheme();
    if (k === 'uiLang') {
      applyLanguage();
      controls.setPlaying(player.playing);
      progress.relabel();
      if (health) health.problems.relabel();
      if ($('doc').hidden) drawRecent();
    }
    if (k === 'niqqud') { if (settings.get('niqqud')) markVowels(player.pos || 0); else niqqud.clear(); player.refresh(); }
    if (k === 'mathLang' || k === 'voiceHe' || k === 'voiceEn') player.refresh();
    if (hooks.onSetting) hooks.onSetting(k);
  });

  intake = initIntake({
    docOpen: () => !$('doc').hidden,
    autoStart: () => !!settings.get('autoStart'),
    open: handleContent,
    onPending: hooks.onPending,
    onHold: (text) => { if (settings.get('niqqud')) niqqud.warmUp(text); },
  });
  $('btnHistory').addEventListener('click', () => openHistory({
    onOpen: openRecord,
    onDeleted: (id) => { if (id === null || id === state.docId) state.docId = null; if ($('doc').hidden) drawRecent(); },
  }));
  $('btnSettings').addEventListener('click', openSettingsPanel);
  $('brand').addEventListener('click', goHome);

  // Tap a word or formula to read from there. A tap anywhere else on the text pauses the
  // reading, and the next one plays it again. While the buttons are open (and not pinned),
  // a tap only tucks them away. Links, buttons and selected text are left alone.
  // Without a scroller the whole page counts, so the empty sides of a wide screen work too.
  (opts.tapArea || pane || document.body).addEventListener('click', (e) => {
    if ($('doc').hidden || (getSelection() && String(getSelection()).length > 1)) return;
    if (e.target.closest('button, a, input, select, textarea, label, .where-btn, .top, .controls, .sheet, dialog, .toast')) return;
    const w = e.target.closest('[data-t]');
    const tuckOnly = !w && dock.isOpen() && !dock.pinned();
    dock.close();
    if (w) startFrom(+w.dataset.t, true);
    else if (!tuckOnly) player.toggle();
  });

  if (opts.health !== false) {
    health = initHealth({
      voices: () => state.voices,
      reading: () => ({ open: !$('doc').hidden, tokens: state.tokens.length, sentences: state.sentences.length,
        pos: player.pos, playing: player.playing, rate: player.rate }),
    });
  }
  if (!speechSupported() && $('noSpeech')) $('noSpeech').hidden = false;
  const gotVoices = (v) => { state.voices = v; if (health) health.checkVoices(v); };
  loadVoices().then(gotVoices);
  onVoicesChanged(gotVoices);

  addEventListener('pagehide', () => savePos(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Stop cleanly (remembering the word) rather than let the browser cut it off.
      if (STOPS_WHEN_HIDDEN && player.playing) { player.pause(); state.stoppedHidden = true; }
      savePos(true);
      return;
    }
    if (state.stoppedHidden) {
      state.stoppedHidden = false;
      follower.pick(player.pos);
      dock.open();
      toast(t('toastStoppedHidden'), 6000);
      return;
    }
    // Back on screen: if the speech was stopped while we were away, pick it up again.
    setTimeout(() => {
      if (!isNative && player.playing && !speechSynthesis.speaking && !speechSynthesis.pending) player.refresh();
    }, 1500);
  });

  const shared = takeSharedText();
  if (shared) handleContent(shared);
  else drawRecent();

  return {
    player, follower, state, handleContent, startFrom, goHome,
    chooseFile: () => intake.chooseFile(),
    openSettings: openSettingsPanel,
    fracOf: (ti) => progress.fracOf(ti),
    /** About how many seconds of reading are left at the current speed. */
    secsLeft: () => { const { duration, position } = progress.timing(player.pos); return Math.max(0, (duration - position) / (player.rate || 1)); },
  };
}
