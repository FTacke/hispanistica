/**
 * Interactive figures on the built pages: layout, touch, mouse, themes, orientation, fallback, requests. The behaviour of
 * a figure on its own is tested in STUDIES (tests/web there); here the question is whether it survives the site around it.
 * Every published note with a figure is found by itself, so a new note needs no new test.
 *
 *   npm run build && npm run test:figures                          (once before: npm run test:figures:install)
 *   SITE_URL=https://hispanistica.com npm run test:figures         (the published site)
 *
 * Playwright's WebKit is not iOS Safari: a real iPhone stays a check by hand (docs/research-notes.md).
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { webkit, chromium, devices } from 'playwright';

const DIST = resolve(import.meta.dirname, '..', '..', 'dist');
const engines = { webkit, chromium };
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

let base = process.env.SITE_URL?.replace(/\/$/, ''), server;
const notes = existsSync(join(DIST, 'notes'))
  ? readdirSync(join(DIST, 'notes'), { withFileTypes: true }).filter((d) => d.isDirectory()
    && readFileSync(join(DIST, 'notes', d.name, 'index.html'), 'utf8').includes('data-phs-figure')).map((d) => `/notes/${d.name}/`) : [];

before(async () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  if (base) return;
  server = createServer((req, res) => {
    let file = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server?.closeAllConnections(); server?.close(); });

/* ---- helpers ---- */
async function open(browser, path, options = {}) {
  const context = await browser.newContext({ colorScheme: 'light', ...options });
  const page = await context.newPage();
  page.problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.problems.push(m.text()); });
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) page.problems.push(`request to ${r.url()}`); });
  page.on('response', (r) => { if (r.status() >= 400) page.problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(base + path);
  if (options.javaScriptEnabled !== false) await live(page);
  return page;
}
const live = async (page) => {
  await page.waitForFunction(() => [...document.querySelectorAll('[data-phs-figure]')].every((f) => f.classList.contains('phs-live') && f.querySelector('.phs-view svg')));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
};
const settle = (page, ms = 90) => page.waitForTimeout(ms);
const figures = (page) => page.$$eval('[data-phs-figure]', (list) => list.map((f) => f.id));

/** The data elements of a figure: the distinct contents of its marks. */
const elements = (page, id) => page.evaluate((id) => {
  const seen = new Set();
  for (const el of document.getElementById(id).querySelectorAll('.phs-view path')) {
    const tip = el.__data__?.tooltip;
    if (tip) seen.add(JSON.stringify(tip));
  }
  return [...seen];
}, id);

/** A point of the screen where this element is the topmost thing: what a finger or a mouse would really reach. */
const pointOf = (page, id, key, block = 'center') => page.evaluate(([id, key, block]) => {
  const mine = [...document.getElementById(id).querySelectorAll('.phs-view path')].filter((el) => JSON.stringify(el.__data__?.tooltip) === key)
    .map((el) => ({ el, b: el.getBoundingClientRect(), hit: el.getAttribute('opacity') === '0' })).sort((p, q) => p.hit - q.hit || q.b.width * q.b.height - p.b.width * p.b.height);
  for (const { el } of mine) {
    el.scrollIntoView({ block, behavior: 'instant' });
    const b = el.getBoundingClientRect();
    for (const n of [2, 4, 8, 16, 32]) for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = Math.round(b.left + (b.width * i) / n), y = Math.round(b.top + (b.height * j) / n);
      if (JSON.stringify(document.elementFromPoint(x, y)?.__data__?.tooltip) === key) return { x, y };
    }
  }
  return null;
}, [id, key, block]);

/** Open cards, with what the site could do to them: cut off by the window or by a box around the figure. */
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('.phs-readout')].filter((c) => c.textContent).map((c) => {
  const r = c.getBoundingClientRect(), cut = [];
  if (r.left < 0 || r.right > document.documentElement.clientWidth) cut.push('window side');
  if (r.top < 0 || r.bottom > innerHeight) cut.push('window top or bottom');
  for (let p = c.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p), b = p.getBoundingClientRect();
    if ((o.overflowX !== 'visible' && (r.left < b.left || r.right > b.right)) || (o.overflowY !== 'visible' && (r.top < b.top || r.bottom > b.bottom))) cut.push(p.className);
  }
  if (c.scrollWidth > c.clientWidth + 1) cut.push('own width');
  return { figure: c.closest('[data-phs-figure]').id, text: c.innerText.replace(/\s+/g, ' '), cut };
}));
const flat = (s) => String(s).replace(/\s+/g, ' ');
async function expectCard(page, id, key, message) {
  const shown = await cards(page);
  assert.deepEqual(shown.map((c) => c.figure), [id], `${message}: exactly one card`);
  for (const value of Object.values(JSON.parse(key))) assert.ok(shown[0].text.includes(flat(value)), `${message}: "${value}" missing in "${shown[0].text}"`);
  assert.deepEqual(shown[0].cut, [], `${message}: card cut off`);
}
const expectNone = async (page, message) => {
  assert.deepEqual((await cards(page)).map((c) => c.text), [], `${message}: a card is left`);
  assert.equal(await page.locator('#vg-tooltip-element').count(), 0, `${message}: a tooltip outside the figure`);
};
/** Everything that must not move when a value is shown. */
const layout = (page) => page.evaluate(() => [Math.round(scrollY), document.documentElement.scrollHeight, document.documentElement.scrollWidth - document.documentElement.clientWidth]);
const tap = async (page, at) => { await page.touchscreen.tap(at.x, at.y); await settle(page); };
const close = async (page) => { await page.keyboard.press('Escape'); await settle(page); };
async function select(page, id, index = 0, block = 'center') {
  await page.evaluate(() => document.activeElement?.blur());
  if ((await cards(page)).some((c) => c.figure === id)) await close(page); // the same element again would release it
  const all = await elements(page, id), key = all[Math.min(index, all.length - 1)];
  const at = await pointOf(page, id, key, block);
  assert.ok(at, `${id}: ${key} cannot be reached`);
  await tap(page, at);
  await expectCard(page, id, key, `${id} ${key}`);
  return { key, at };
}

/* ---- tests ---- */
test('there is a published note with figures', () => assert.ok(notes.length, 'dist/ holds no note with a figure'));

const PHONES = [
  ['webkit', 'iPhone 14, light', devices['iPhone 14'], true],
  ['webkit', 'iPhone 14, dark', { ...devices['iPhone 14'], colorScheme: 'dark' }],
  ['webkit', 'iPhone 14 landscape', devices['iPhone 14 landscape']],
  ['webkit', 'iPhone SE', devices['iPhone SE']],
  ['chromium', 'Pixel 7, light', devices['Pixel 7'], true],
  ['chromium', 'Pixel 7, dark', { ...devices['Pixel 7'], colorScheme: 'dark' }],
  ['chromium', 'Pixel 7 landscape', devices['Pixel 7 landscape']],
  ['chromium', 'tablet with touch', { viewport: { width: 1200, height: 800 }, hasTouch: true, isMobile: true, userAgent: devices['Pixel 7'].userAgent }]
];

describe('figures', { concurrency: Math.min(8, Math.max(2, availableParallelism() >> 1)) }, () => {
  for (const path of notes) for (const [engine, name, options, every] of PHONES) {
    describe(`touch: ${path} ${engine}, ${name}`, { concurrency: false }, () => {
      let browser, page;
      before(async () => { browser = await engines[engine].launch(); page = await open(browser, path, options); });
      after(() => browser?.close());

      test(`${every ? 'every' : 'a sample of'} element shows its values, whole and without moving the page`, async () => {
        for (const id of await figures(page)) {
          const all = await elements(page, id);
          assert.ok(all.length > 1, `${id}: no data elements`);
          const step = every ? 1 : Math.ceil(all.length / 8);
          for (let i = 0; i < all.length; i += step) {
            let at = await pointOf(page, id, all[i]);
            // the close button of the open card may lie over the element: then the first tap closes, the second selects
            if (!at && (await cards(page)).length) { await close(page); at = await pointOf(page, id, all[i]); }
            assert.ok(at, `${id}: ${all[i]} cannot be reached`);
            const was = await layout(page);
            await tap(page, at);
            await expectCard(page, id, all[i], `${id} ${all[i]}`);
            assert.deepEqual(await layout(page), was, `${id} ${all[i]}: the page moved or grew`);
          }
          assert.equal((await layout(page))[2], 0, `${id}: the page scrolls sideways`);
        }
      });

      test('nothing without values lies over an element and catches its taps', async () => {
        for (const id of await figures(page)) {
          await close(page);
          await page.evaluate((id) => document.getElementById(id).querySelector('.phs-view svg').scrollIntoView({ block: 'center', behavior: 'instant' }), id);
          const covered = await page.evaluate((id) => {
            const b = document.getElementById(id).querySelector('.phs-view').getBoundingClientRect(), found = {};
            const tip = (el) => el.__data__?.tooltip;
            for (let y = Math.max(1, Math.ceil(b.top)); y < Math.min(innerHeight, b.bottom); y += 2) for (let x = Math.ceil(b.left); x < b.right; x += 2) {
              const stack = document.elementsFromPoint(x, y);
              const below = !tip(stack[0]) && stack.find((el) => tip(el) && el.getAttribute('opacity') !== '0');
              if (below) { const name = Object.values(tip(below))[0]; found[name] = (found[name] ?? 0) + 1; }
            }
            return found;
          }, id);
          assert.deepEqual(covered, {}, `${id}: points of an element (sampled every 2 px) where something else is on top`);
        }
      });

      test('values of elements at the edges of the screen are whole', async () => {
        for (const id of await figures(page)) {
          const count = (await elements(page, id)).length;
          for (const block of ['start', 'end']) for (const i of [0, count >> 1, count - 1]) await select(page, id, i, block);
        }
        await close(page);
      });

      test('every switch and list of a figure works and leaves no card behind', async () => {
        for (const id of await figures(page)) {
          const figure = page.locator(`[id="${id}"]`);
          for (const option of await figure.locator('.phs-control label').all()) {
            await select(page, id);
            await option.tap();
            await settle(page, 500);
            await expectNone(page, `${id}: switch`);
            await select(page, id, 1);
            assert.equal((await layout(page))[2], 0, `${id}: the page scrolls sideways`);
          }
          for (const list of await figure.locator('select:visible').all()) {
            await select(page, id);
            await list.selectOption({ index: 0 });
            await settle(page, 400);
            await expectNone(page, `${id}: list`);
          }
          assert.equal(await figure.locator('.phs-view svg.marks').count(), await figure.locator('.phs-panel:not([hidden])').count() || 1, `${id}: one drawing for each place`);
        }
        await close(page);
      });

      test('values go away: same element, other figure, running text, page navigation, menu', async () => {
        const ids = await figures(page);
        for (const id of ids) {
          const { at } = await select(page, id);
          await tap(page, at);
          await expectNone(page, `${id}: same element`);
        }
        await select(page, ids[0]);
        await select(page, ids.at(-1));
        await page.locator('.prose > h2').first().tap();
        await settle(page);
        await expectNone(page, 'running text');
        await select(page, ids[0]);
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        const menu = page.locator('#menu-btn');
        if (await menu.isVisible()) {
          await menu.tap();
          await settle(page);
          await expectNone(page, 'menu');
          await menu.tap();
        }
      });

      test('the theme button and a turned screen redraw without a card left behind', async () => {
        const id = (await figures(page))[0];
        await select(page, id);
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        await page.evaluate(() => document.getElementById('theme-toggle').click());
        await settle(page, 600);
        assert.notEqual(await page.evaluate(() => document.documentElement.dataset.theme), theme);
        await expectNone(page, 'theme');
        await select(page, id, 1);
        const { width, height } = page.viewportSize();
        await page.setViewportSize({ width: height, height: width });
        await settle(page, 800);
        await expectNone(page, 'turned');
        assert.equal((await layout(page))[2], 0, 'the turned page scrolls sideways');
        for (const f of await figures(page)) await select(page, f, 2);
      });

      test('no errors, warnings, failed or external requests', () => assert.deepEqual(page.problems, []));
    });
  }

  for (const path of notes) describe(`gestures: ${path} chromium, Pixel 7`, { concurrency: false }, () => {
    let browser, page, cdp;
    before(async () => { browser = await chromium.launch(); page = await open(browser, path, devices['Pixel 7']); cdp = await page.context().newCDPSession(page); });
    after(() => browser?.close());
    const gesture = async (frames) => {
      const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await send('touchStart', frames[0]);
      for (const f of frames.slice(1)) { await send('touchMove', f); await settle(page, 16); }
      await send('touchEnd', []);
      await settle(page, 600);
    };
    const ten = Array.from({ length: 11 }, (_, i) => i);

    test('a swipe that starts on a figure scrolls the page and selects nothing', async () => {
      for (const id of await figures(page)) {
        const at = await pointOf(page, id, (await elements(page, id))[0]);
        const was = await page.evaluate(() => scrollY);
        await gesture(ten.map((i) => [{ x: at.x, y: at.y - 16 * i, id: 1 }]));
        assert.ok(await page.evaluate(() => scrollY) > was + 80, `${id}: the page did not scroll`);
        await expectNone(page, `${id}: swipe`);
      }
    });

    test('showing values shifts nothing but the card itself', async () => {
      await page.evaluate(() => { window.shifts = []; new PerformanceObserver((l) => window.shifts.push(...l.getEntries().flatMap((e) => e.sources).map((s) => (s.node?.nodeType === 1 ? s.node : s.node?.parentElement)).filter((n) => !n?.closest('.phs-readout')).map((n) => n?.outerHTML.slice(0, 80)))).observe({ type: 'layout-shift' }); });
      for (const id of await figures(page)) { await select(page, id); await select(page, id, 3); }
      await settle(page, 200);
      assert.deepEqual(await page.evaluate(() => window.shifts), []);
      await close(page);
    });

    test('two fingers on a figure zoom the page', async () => {
      const id = (await figures(page))[0];
      const at = await pointOf(page, id, (await elements(page, id))[0]);
      await gesture(ten.map((i) => [{ x: at.x - 20 - 8 * i, y: at.y, id: 1 }, { x: at.x + 20 + 8 * i, y: at.y, id: 2 }]));
      assert.ok(await page.evaluate(() => visualViewport.scale) > 1.3, 'not zoomed');
      await expectNone(page, 'pinch');
    });
  });

  for (const path of notes) for (const [engine, colorScheme, width] of [['chromium', 'light', 1440], ['chromium', 'dark', 1440], ['webkit', 'light', 1280], ['chromium', 'light', 800]]) {
    describe(`mouse: ${path} ${engine}, ${colorScheme}, ${width} px`, { concurrency: false }, () => {
      let browser, page;
      before(async () => { browser = await engines[engine].launch(); page = await open(browser, path, { viewport: { width, height: 900 }, colorScheme }); });
      after(() => browser?.close());

      test('hovering shows values, leaving and scrolling take them away', async () => {
        for (const id of await figures(page)) {
          const all = await elements(page, id);
          for (let i = 0; i < all.length; i += Math.ceil(all.length / 12)) {
            const at = await pointOf(page, id, all[i]);
            assert.ok(at, `${id}: ${all[i]} cannot be reached`);
            const was = await layout(page);
            await page.mouse.move(at.x, at.y);
            await settle(page);
            await expectCard(page, id, all[i], `${id} ${all[i]}`);
            assert.deepEqual(await layout(page), was, `${id}: the page moved`);
            await page.mouse.move(3, 3);
            await settle(page);
            await expectNone(page, `${id}: pointer left`);
          }
          const at = await pointOf(page, id, all[0]);
          await page.mouse.move(at.x, at.y);
          await page.mouse.wheel(0, 1500);
          await settle(page, 700);
          await page.mouse.move(3, 3);
          await settle(page);
          await expectNone(page, `${id}: scrolled away`);
        }
      });

      test('a click keeps the values; Escape and a click beside the figure release them', async () => {
        for (const id of await figures(page)) {
          const [key] = await elements(page, id);
          for (const release of [() => page.keyboard.press('Escape'), () => page.mouse.click(4, 450)]) {
            const at = await pointOf(page, id, key);
            await page.mouse.click(at.x, at.y);
            await page.mouse.move(3, 3);
            await settle(page);
            await expectCard(page, id, key, `${id}: clicked`);
            await release();
            await settle(page);
            await expectNone(page, `${id}: released`);
          }
        }
      });

      test('no errors, warnings, failed or external requests', () => assert.deepEqual(page.problems, []));
    });
  }

  for (const path of notes) test(`page around the figures: ${path}`, async () => {
    const browser = await chromium.launch();
    try {
      const page = await open(browser, path, { viewport: { width: 1280, height: 900 } });
      const found = await page.evaluate(() => [...document.querySelectorAll('[data-phs-figure]')].map((f) => ({
        id: f.id,
        // the parts the shared loader relies on (contract of the STUDIES package)
        parts: ['.phs-controls', '.phs-view', '.phs-static', '.phs-legend', '.phs-readout', 'script.phs-doc'].filter((s) => f.querySelectorAll(`.plate ${s}`).length !== 1),
        nested: Boolean(f.querySelector('.phs-view .phs-readout')),
        views: [...f.querySelectorAll('.phs-view svg.marks')].length,
        places: [...f.querySelectorAll('.phs-panel')].filter((p) => !p.hidden).length || 1,
        staticShown: getComputedStyle(f.querySelector('.phs-static')).display !== 'none',
        live: f.querySelector('.phs-readout').getAttribute('aria-live'),
        name: f.querySelector('.phs-view').getAttribute('aria-label')?.length > 20,
        rows: f.querySelectorAll('details.phs-table tbody tr').length > 0,
        scroll: f.querySelector('.phs-scroll').tabIndex === 0,
        heads: [...f.querySelectorAll('thead th')].every((th) => th.scope === 'col'),
        unlabelled: [...f.querySelectorAll('select, input')].filter((c) => !c.closest('label')?.textContent.trim()).length
      })));
      for (const f of found) assert.deepEqual({ ...f, places: f.views }, { ...f, parts: [], nested: false, places: f.places, staticShown: false, live: 'polite', name: true, rows: true, scroll: true, heads: true, unlabelled: 0 });
      assert.equal(new Set(found.map((f) => f.id)).size, found.length, 'double figure ids');
    } finally { await browser.close(); }
  });

  for (const path of notes) test(`without JavaScript: ${path}`, async () => {
    const browser = await webkit.launch();
    try {
      const page = await open(browser, path, { ...devices['iPhone 14'], javaScriptEnabled: false });
      for (const id of await figures(page)) {
        const figure = page.locator(`[id="${id}"]`);
        const image = figure.locator('.phs-static img:visible');
        assert.equal(await image.count(), 1, `${id}: one static graphic`);
        await image.scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        const box = await image.boundingBox();
        assert.ok(box.width > 250 && box.height > 80, `${id}: static graphic has no size`);
        assert.ok(await figure.locator('details.phs-table tbody tr').count() > 0, `${id}: data table`);
        assert.equal(await figure.locator('.phs-readout').innerText(), '');
      }
      assert.deepEqual(page.problems, []);
    } finally { await browser.close(); }
  });
});
