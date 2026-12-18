// Two small device jobs for the reading engine: a voice sample (Settings "try it"), and
// keeping the screen on while reading. Inside the Android app, Android does both.

import { isNative, call } from '../android/bridge.js';
import { speakSample } from '../android/shell.js';

/** Say a short sample with this voice (or the language's default voice). */
export function speakVoiceSample(text, lang, voice, rate) {
  if (isNative) { speakSample(text, lang, voice ? voice.voiceURI : '', rate); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = lang === 'he' ? 'he-IL' : 'en-US';
  u.rate = rate;
  speechSynthesis.speak(u);
}

let lock = null;
/** Keep the screen from going dark while reading (where the device allows it). */
export async function keepScreenOn(on) {
  if (isNative) { call('keepScreenOn', on); return; }
  try {
    if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!on && lock) { await lock.release(); lock = null; }
  } catch (e) { /* not allowed: fine */ }
}
