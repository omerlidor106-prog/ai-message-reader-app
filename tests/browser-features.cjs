// Checks the features brought over from the visual learner: the start screen after a
// paste, a tap away from the words pauses and plays, the warning sign, and the extra
// rows in Settings. Run: node tests/browser-features.cjs   (needs Playwright with Chromium)
// With SHOTS=<folder> it also saves pictures of the start screen and the playback bar.

const assert = require('assert/strict');
const path = require('path');
const { chromium, devices } = require('playwright');
const { FAKE_SPEECH, startServer } = require('./browser-helpers.cjs');

const TEXT = 'שלום עולם. זה טקסט לבדיקה של מסך הפתיחה, עם כמה משפטים. '.repeat(12);

(async () => {
  const { server, base } = startServer();
  const browser = await chromium.launch();
  const shots = process.env.SHOTS;
  const errors = [];
  for (const scheme of shots ? ['light', 'dark'] : ['light']) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(FAKE_SPEECH);
    await page.goto(base);
    await page.waitForTimeout(500);

    assert.equal(await page.$eval('#btnProblems', (b) => b.hidden), true, 'no warning sign when speech works');
    assert.equal(await page.$eval('#btnFile', (b) => b.hidden), false, 'the choose-a-file button shows');

    await page.evaluate((t) => {
      const dt = new DataTransfer(); dt.setData('text/plain', t);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, TEXT);
    await page.waitForTimeout(400);
    assert.equal(await page.$eval('#goRow', (e) => e.hidden), false, 'start button after paste');
    assert.match(await page.textContent('#pastePeek'), /שלום עולם/, 'the peek shows the pasted text');
    if (shots) await page.screenshot({ path: path.join(shots, `start-${scheme}.png`) });

    await page.tap('#btnGo');
    await page.waitForTimeout(500);
    assert.equal(await page.$eval('#doc', (d) => d.hidden), false, 'the message opens');
    assert.ok(await page.evaluate(() => window.__spoken.length) > 0, 'and reading starts');

    // A tap on empty space (not on a word) pauses, a second tap plays again.
    const box = await page.$eval('#doc', (d) => { const r = d.getBoundingClientRect(); return { x: r.left + 4, y: r.top + 4 }; });
    const blank = await page.evaluate(({ x, y }) => !document.elementFromPoint(x, y).closest('.w'), box);
    assert.ok(blank, 'the tap point is not on a word');
    const playing = () => page.$eval('#btnPlay', (b) => b.classList.contains('on'));
    assert.equal(await playing(), true);
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(300);
    assert.equal(await playing(), false, 'a tap away from the words pauses');
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(300);
    assert.equal(await playing(), true, 'another tap plays again');

    if (shots) {
      await page.tap('#dockHandle');
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(shots, `dock-${scheme}.png`) });
      await page.tap('#dockGrip');
      await page.waitForTimeout(300);
    }

    await page.click('#btnSettings');
    await page.waitForTimeout(300);
    const body = await page.textContent('#sheetBody');
    assert.match(body, /דוח|report/i, 'settings offer the report');
    await ctx.close();
  }
  // A wide screen: a tap on the empty side margin pauses too, and the bar can move to the side.
  {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(FAKE_SPEECH);
    await page.goto(base);
    await page.waitForTimeout(500);
    await page.evaluate((t) => {
      const dt = new DataTransfer(); dt.setData('text/plain', t);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, TEXT);
    await page.waitForTimeout(400);
    await page.click('#btnGo');
    await page.waitForTimeout(2200);
    const playing = () => page.$eval('#btnPlay', (b) => b.classList.contains('on'));
    assert.equal(await playing(), true);
    await page.mouse.click(60, 500);
    await page.waitForTimeout(300);
    assert.equal(await playing(), false, 'a tap on the empty side of a wide screen pauses');
    await page.click('#dockHandle', { force: true });
    await page.waitForTimeout(400);
    await page.click('#dockSide');
    await page.waitForTimeout(400);
    const r = await page.$eval('#dockPanel', (p) => p.getBoundingClientRect().toJSON());
    const text = await page.$eval('#doc', (d) => d.getBoundingClientRect().toJSON());
    assert.ok(r.left > text.right && r.height > r.width, 'the bar stands in a column on the right, off the text');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('reader.settings.v1')).dockSide), 'right', 'and it is remembered');
    await page.click('#dockSide');
    await page.waitForTimeout(300);
    assert.ok((await page.$eval('#dockPanel', (p) => p.getBoundingClientRect().right)) < text.left, 'then on the left');
    await page.click('#dockSide');
    await page.waitForTimeout(300);
    assert.equal(await page.$eval('#controls', (c) => c.dataset.side), 'bottom', 'then back at the bottom');
    await ctx.close();
  }
  assert.deepEqual(errors, [], 'no script errors');
  console.log('features test: all checks passed');
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
