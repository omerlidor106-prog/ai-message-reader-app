// Laying the model's vowel-marked text over the original words (speech/niqqud.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignMarks } from '../js/speech/niqqud.js';
import { buildParts } from '../js/speech/utterances.js';

test('marks are attached to the letters they follow', () => {
  assert.deepEqual(alignMarks('שלום', 'שָׁלוֹם'), ['שָׁ', 'ל', 'וֹ', 'ם']);
});

test('a changed letter means the result is not used', () => {
  assert.equal(alignMarks('שלום', 'שָׁלוֹן'), null);
  assert.equal(alignMarks('שלום', 'שָׁלוֹם!'), null);
});

test('spoken parts use the marked word and keep the word map', () => {
  const tokens = [{ kind: 'word', text: 'הספר', lang: 'he', block: 0 }, { kind: 'word', text: 'כאן.', lang: 'he', block: 0 }];
  const marked = (ti) => (ti === 0 ? 'הַסֵּפֶר' : undefined);
  const [p] = buildParts(tokens, { start: 0, end: 1 }, 0, { mathLang: 'auto', blockLangs: ['he'], marked });
  assert.equal(p.text, 'הַסֵּפֶר כאן.');
  assert.deepEqual(p.map.map((m) => m.ti), [0, 1]);
  assert.equal(p.text.slice(p.map[1].start, p.map[1].end), 'כאן.');
});
