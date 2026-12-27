import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { launch, inspect, eventually, overlaps } from './browser.mjs';

const A = 'https://files.example.test/s/example?pwd=abc1&view=grid#full';
const B = 'https://different.example.test/new';
const C = 'http://site.example.test/hello?x=123';
const code = text => QRCode.toDataURL(text, { margin: 0, width: 200, errorCorrectionLevel: 'H' });
const [a, b, c] = await Promise.all([A, B, C].map(code));
const img = (url, extra = '') => '<img width="180" height="180" src="' + url + '" ' + extra + '>';
let context, worker;
let seq = 0;
const fixtures = new Map();

before(async () => {
  context = await launch();
  worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  assert.match(worker.url(), /^chrome-extension:\/\/\w+\/worker\.js$/);
  await context.route('**/*', route => {
    const url = route.request().url();
    return route.fulfill(fixtures.get(url) ?? {
      status: 200, contentType: 'text/html', body: '<!doctype html><title>fixture destination</title>',
    });
  });
});
after(async () => { await context?.close(); });

async function fixture(t, html, viewport) {
  const page = await context.newPage();
  t.after(async () => page.close());
  if (viewport) await page.setViewportSize(viewport);
  const url = 'https://examples.test/fixture-' + (++seq);
  fixtures.set(url, {
    contentType: 'text/html',
    body: '<!doctype html><meta charset="utf-8"><style>body{margin:90px}img{vertical-align:top}</style>' + html,
  });
  const ui = await inspect(page);
  await page.goto(url);
  await page.bringToFront();
  return { page, ui };
}

test('visible image → one real link, safe new tab and exact copy argument', async t => {
  const { page, ui } = await fixture(t, img(a));
  const [card] = await ui.waitForLinks([A]);
  assert.equal(card.target, '_blank');
  assert.equal(card.rel, 'noopener noreferrer');
  assert.ok(card.label.includes(A));
  assert.ok(!overlaps(await ui.rect(card.host), await page.locator('img').boundingBox()));
  assert.equal(await page.locator('[data-qr-link]').evaluate(e => e.shadowRoot), null);
  await ui.copyAndCheck(card.copy, A);
  const opened = context.waitForEvent('page', { timeout: 5000 });
  await ui.click(card.link);
  const tab = await opened;
  try {
    await tab.waitForLoadState();
    assert.equal(tab.url(), A);
    assert.equal(await tab.evaluate(() => !!window.opener), false);
  } finally { await tab.close(); }
});

test('a viewport result and an automatic match on a code with a wide margin share one card', async t => {
  const qr = await QRCode.toDataURL(A, { margin: 7, scale: 8 });
  const { page, ui } = await fixture(t, '<img src="' + qr + '">');
  const [automatic] = await ui.waitForLinks([A]);
  const frame = PNG.sync.read(await page.screenshot({ scale: 'css' }));
  const code = jsQR(new Uint8ClampedArray(frame.data), frame.width, frame.height);
  assert.equal(code?.data, A);
  const { topLeftCorner: tl, bottomRightCorner: br } = code.location;
  const hit = { url: code.data, x: tl.x / frame.width, y: tl.y / frame.height,
    width: (br.x - tl.x) / frame.width, height: (br.y - tl.y) / frame.height };
  // Exercise the real worker-to-document path with test pixels. The browser
  // grants actual visible-tab capture only on a user's action.
  const deliver = async (stale = false) => worker.evaluate(async ({ hit, stale }) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const documentId = await chrome.tabs.sendMessage(tab.id, { type: 'qr:identify' }, { frameId: 0 });
    if (!documentId) throw new Error('no receiving document');
    await chrome.tabs.sendMessage(tab.id, {
      type: 'qr:viewport', documentId: stale ? 'previous document' : documentId, hits: [hit],
    }, { frameId: 0 });
  }, { hit, stale });
  await deliver();
  assert.deepEqual((await ui.cards()).map(c => c.host), [automatic.host]);
  await page.keyboard.press('Escape');
  await ui.waitForLinks([]);
  await deliver(true);
  assert.deepEqual(await ui.cards(), []);
  await deliver();
  await ui.waitForLinks([A]);
});

test('equal URLs at separate positions each get their own link', async t => {
  const { ui } = await fixture(t, img(a) + '<div style="height:100px"></div>' + img(a));
  const [one, two] = await ui.waitForLinks([A, A]);
  assert.notEqual(one.host, two.host);
  assert.ok(!overlaps(await ui.rect(one.host), await ui.rect(two.host)));
});

test('CSS hover, including the gap after leaving a trigger, no duplicates, Esc and reappear', async t => {
  const { page, ui } = await fixture(t,
    '<style>button {position:relative;width:128px;height:44px} button img {display:none;position:absolute;left:150px;top:0} button:hover img {display:block}</style>' +
    '<button>Hover to see' + img(a) + '</button>');
  const trigger = page.locator('button');
  await page.waitForTimeout(200);
  await ui.waitForLinks([]);
  await trigger.hover();
  const [card] = await ui.waitForLinks([A]);
  await ui.moveTo(card.link);
  assert.equal(await page.locator('img').isVisible(), false);
  await page.waitForTimeout(3000);
  await ui.waitForLinks([A]);
  await trigger.hover();
  await ui.waitForLinks([A]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await ui.waitForLinks([]);
  await page.mouse.move(20, 20);
  await page.waitForTimeout(110);
  await trigger.hover();
  await ui.waitForLinks([A]);
});

test('delayed insertion, image replacement and non-link QR invalidate stale results', async t => {
  const { page, ui } = await fixture(t, '<section></section>');
  await page.evaluate(data => document.querySelector('section').innerHTML = data, img(a));
  await ui.waitForLinks([A]);
  await page.locator('img').evaluate((el, next) => el.src = next, b);
  await ui.waitForLinks([B]);
  await page.locator('img').evaluate((el, next) => el.src = next, await code('not a URL'));
  await ui.waitForLinks([]);
  await page.waitForTimeout(350);
  await ui.waitForLinks([]);
});

test('canvas drawn after mount and repainted in place without DOM mutations', async t => {
  const { page, ui } = await fixture(t, '<canvas width="210" height="210"></canvas>');
  const paint = next => page.locator('canvas').evaluate(async (canvas, data) => {
    const image = new Image();
    image.src = data;
    await image.decode();
    canvas.getContext('2d').drawImage(image, 0, 0);
  }, next);
  await page.waitForTimeout(180);
  await ui.waitForLinks([]);
  await paint(a);
  await ui.waitForLinks([A]);
  await paint(b);
  await ui.waitForLinks([B]);
  await page.locator('canvas').evaluate(el => el.getContext('2d').clearRect(0, 0, 210, 210));
  await ui.waitForLinks([]);
});

test('inline SVG, CSS background and normal image on the same page', async t => {
  const svg = await QRCode.toString(A, { type: 'svg', margin: 0, width: 160 });
  const { ui } = await fixture(t, svg + '<style>.poster {width:160px;height:160px;margin:35px 0;background:center / contain url("' + b + '")}</style>' +
    '<div class="poster"></div>' + img(c));
  const found = await ui.waitForLinks([A, B, C]);
  const boxes = await Promise.all(found.map(item => ui.rect(item.host)));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlaps(boxes[i], boxes[j]));
  }
});

test('an opacity transition on an ancestor reveals a previously hidden code', async t => {
  const { page, ui } = await fixture(t, '<style>.menu{opacity:0;transition:opacity .15s ease}.button:hover+.menu{opacity:1}</style>' +
    '<span class="button">show</span><div class="menu">' + img(a) + '</div>');
  await page.waitForTimeout(180);
  await ui.waitForLinks([]);
  await page.locator('.button').hover();
  await ui.waitForLinks([A]);
});

test('offscreen image stays quiet, scroll into view and clamp card in a narrow viewport', async t => {
  const { page, ui } = await fixture(t, '<div style="height:850px"></div>' + img(a) + '<div style="height:700px"></div>',
    { width: 368, height: 636 });
  await page.waitForTimeout(180);
  await ui.waitForLinks([]);
  await page.evaluate(() => scrollTo(0, 770));
  const [card] = await ui.waitForLinks([A]);
  const box = await ui.rect(card.host);
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 368 && box.y + box.height <= 636);
  assert.ok(!overlaps(box, await page.locator('img').boundingBox()));
  await page.evaluate(() => scrollBy(0, 64));
  await eventually(() => ui.rect(card.host), r => Math.abs(r.y - box.y + 64) < 2,
    'card should move with the code');
  await page.evaluate(() => scrollTo(0, 0));
  await ui.waitForLinks([], 1000);
});

test('no action for script, data, embedded credentials, ordinary text or non-URLs', async t => {
  const bad = ['javascript:alert(1)', 'data:text/html,123', 'https://foo:bar@example.test', 'hello', 'file:///tmp/foo'];
  const images = await Promise.all(bad.map(code));
  const { ui } = await fixture(t, images.map(x => img(x)).join('') + img(b));
  await ui.waitForLinks([B]);
  await new Promise(resolve => setTimeout(resolve, 500));
  await ui.waitForLinks([B]);
});

test('a code in an open shadow root and one in a subframe', async t => {
  const { page, ui } = await fixture(t, '<demo-card></demo-card><iframe width="700" height="310" srcdoc="' +
    img(b).replaceAll('"', '&quot;') + '"></iframe><script>document.querySelector("demo-card").attachShadow({mode:"open"}).innerHTML=' +
    JSON.stringify(img(a)) + '</script>');
  assert.equal(page.frames().length, 2);
  await ui.waitForLinks([A, B]);
});

test('jsQR fallback works on a browser without native barcode detection', async t => {
  await worker.evaluate(() => {
    globalThis._nativeForTest = globalThis.BarcodeDetector;
    globalThis.BarcodeDetector = undefined;
  });
  try {
    const { ui } = await fixture(t, img(a));
    await ui.waitForLinks([A]);
  } finally {
    await worker.evaluate(() => {
      globalThis.BarcodeDetector = globalThis._nativeForTest;
      delete globalThis._nativeForTest;
    });
  }
});

test('a popup rebuilt for a second code at the same location drops the stale link immediately', async t => {
  const { page, ui } = await fixture(t, '<section>' + img(a) + '</section>');
  await ui.waitForLinks([A]);
  await page.locator('section').evaluate((section, markup) => { section.innerHTML = markup; }, img(b));
  await ui.waitForLinks([B], 1500);
});

test('a visibility-only hover can be dismissed and then triggered again', async t => {
  const { page, ui } = await fixture(t, '<style>div img{visibility:hidden}div:hover img{visibility:visible}</style><div>' + img(a) + '</div>');
  const trigger = page.locator('div').first();
  await trigger.hover();
  await ui.waitForLinks([A]);
  await page.keyboard.press('Escape');
  await ui.waitForLinks([]);
  await page.mouse.move(15, 15);
  await page.waitForTimeout(150);
  await trigger.hover();
  await ui.waitForLinks([A], 1500);
});

test('a 24px thumbnail enlarged by CSS only becomes scannable after the resize', async t => {
  const { page, ui } = await fixture(t, '<style>.tiny img{width:24px;height:24px}</style><div class="tiny">' + img(a) + '</div>');
  await page.waitForTimeout(200);
  await ui.waitForLinks([]);
  await page.locator('div').first().evaluate(el => el.removeAttribute('class'));
  await ui.waitForLinks([A]);
});

test('a public CORS-enabled CDN image without a crossorigin attribute can be read when marked as a QR', async t => {
  const url = 'https://cdn.example.test/qr.png';
  fixtures.set(url, {
    contentType: 'image/png', headers: { 'access-control-allow-origin': '*' },
    body: Buffer.from(a.split(',')[1], 'base64'),
  });
  const { ui } = await fixture(t, img(url, 'alt="二维码"'));
  await ui.waitForLinks([A], 1500);
});

test('many small icons ahead of a real QR do not postpone the result', async t => {
  const icons = '<svg width="14" height="14"><circle r="4" cx="7" cy="7"/></svg>'.repeat(480);
  const { page, ui } = await fixture(t, icons + '<br>' + img(a));
  await page.locator('[data-qr-link]').waitFor({ state: 'visible', timeout: 2200 });
  await ui.waitForLinks([A]);
});

test('a long URL with a fragment is copied in full, even with a clamped label', async t => {
  const url = 'https://example.test/path/' + 'a1BcDe9'.repeat(27) + '?query=one%20two&x=1#deep-link';
  const png = await QRCode.toDataURL(url, { margin: 1, width: 480 });
  const { ui } = await fixture(t, img(png));
  const [card] = await ui.waitForLinks([url]);
  await ui.copyAndCheck(card.copy, url);
  assert.ok((await ui.rect(card.host)).height <= 130);
});

test('a class-only CSS image injected on hover is recognized', async t => {
  const { page, ui } = await fixture(t,
    '<style>.reveal span{display:block;width:180px;height:180px;background-size:contain}' +
    '.reveal:hover span{background-image:url("' + b + '")}</style><div class="reveal">Show<span class="poster"></span></div>');
  await ui.waitForLinks([]);
  await page.locator('.reveal').hover({position:{x:12,y:6}});
  await ui.waitForLinks([B], 2000);
});

test('a hidden code removed from the DOM remains reachable across a hover gap', async t => {
  const { page, ui } = await fixture(t, '<button>Hold</button><div id="popup"></div>');
  await page.evaluate(data => {
    const trigger = document.querySelector('button');
    const popup = document.getElementById('popup');
    trigger.onmouseenter = () => { popup.innerHTML = data; };
    trigger.onmouseleave = () => { popup.replaceChildren(); };
  }, img(c));
  await page.locator('button').hover();
  const [card] = await ui.waitForLinks([C]);
  await ui.moveTo(card.copy);
  assert.equal(await page.locator('img').count(), 0);
  await ui.copyAndCheck(card.copy, C);
});
