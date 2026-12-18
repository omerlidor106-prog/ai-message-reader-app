// The voice gets Hebrew with vowel marks (speech/niqqud.js), loaded in a real browser.
// Run: node tests/browser-niqqud.cjs   (needs Playwright with Chromium)

const assert = require('assert/strict');
const { chromium, devices } = require('playwright');
const { FAKE_SPEECH, startServer } = require('./browser-helpers.cjs');

const TEXT = 'הספר נמצא על השולחן ליד החלון. הוא שמר את הקובץ במחשב ושלח אותו למורה שלו. '.repeat(3);
const MARKS = /[\u05B0-\u05BC\u05C1\u05C2]/;

(async () => {
  const { server, base } = startServer();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(FAKE_SPEECH);
  await page.goto(base);
  await page.evaluate((t) => {
    const dt = new DataTransfer(); dt.setData('text/plain', t);
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, TEXT);
  await page.waitForTimeout(2500); // the model loads while the start screen shows
  await page.tap('#btnGo');
  // The model loads in the background; later sentences are spoken with vowel marks.
  await page.waitForFunction((re) => window.__spoken.some((u) => new RegExp(re).test(u.text)), MARKS.source, { timeout: 30000 });
  const said = await page.evaluate(() => window.__spoken.map((u) => u.text));
  const withMarks = said.find((s) => MARKS.test(s));
  console.log('spoken:', withMarks);
  assert.ok(MARKS.test(said[0]), 'even the first sentence gets vowel marks');
  assert.match(withMarks, /הַסֵּפֶר|שָׁמַר/, 'known words get their vowels');
  assert.equal(await page.$eval('#doc', (d, re) => new RegExp(re).test(d.textContent), MARKS.source), false, 'the screen text stays without marks');
  await page.waitForTimeout(400);
  assert.equal(await page.$$eval('#doc .cs', (l) => l.length > 0), true, 'the sentence is still highlighted');

  // Settings: the status line, the version, and the comparison (plain, then with marks).
  await page.evaluate(() => document.getElementById('btnSettings').click());
  await page.waitForTimeout(400);
  const body = await page.textContent('#sheetBody');
  assert.match(body, /הניקוד האוטומטי פעיל/, 'settings say the vowel marks work');
  assert.match(body, /גרסת מנוע ההקראה: \d{4}-\d\d-\d\d/, 'settings show the engine version');
  const before = await page.evaluate(() => window.__spoken.length);
  await page.click('text=השמע השוואה');
  await page.waitForFunction((n) => window.__spoken.length > n, before, { timeout: 15000 });
  const cmp = await page.evaluate(() => window.__spoken.at(-1).text);
  assert.ok(cmp.includes('שהמערכת מבודדת') && /מְבוּדֶּדֶת/.test(cmp), 'the comparison says it plain, then marked: ' + cmp);
  assert.match(await page.textContent('.niq-sample'), /מְבוּדֶּדֶת/, 'the marked sentence is shown');
  if (process.env.SHOTS) { await page.$eval('.niq-sample', (e) => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: process.env.SHOTS + '/niq-settings.png' }); }

  assert.deepEqual(errors, [], 'no script errors');
  console.log('niqqud browser test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
