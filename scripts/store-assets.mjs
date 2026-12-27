import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { chromium } from 'playwright';
import { flags, inspect, eventually, overlaps } from '../test/browser.mjs';
import { demo, promo } from './store-demo.mjs';

const examples = [
  'https://example.org/',
  'https://example.org/#open-studio',
  'https://example.org/?lang=en&view=map#downtown',
];
const files = ['01-open', '02-hover', '03-copy'];

// A standalone, account-free sample for readers and store reviewers.
await QRCode.toFile('assets/example-qr.png', examples[0], { scale: 10, margin: 4, errorCorrectionLevel: 'M' });

async function inChrome(locale, run) {
  const profile = mkdtempSync(join(tmpdir(), 'qr-sidecar-artwork-'));
  const child = spawn(chromium.executablePath(), [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--password-store=basic', '--use-mock-keychain', '--disable-component-update',
    '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    ...flags, '--lang=' + locale, ...(process.platform === 'darwin' ? ['-AppleLanguages', '(' + locale + ')'] : []),
  ], { stdio: 'ignore' });
  const closed = once(child, 'close');
  let browser;
  try {
    const port = await eventually(() => {
      try { return readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; }
      catch { return ''; }
    }, Boolean, 'Chrome failed to start', 12000);
    await eventually(async () => {
      try { return (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json())
        .some(item => item.type === 'service_worker' && item.url.endsWith('/worker.js')); }
      catch { return false; }
    }, Boolean, 'Extension worker failed to load', 8000);
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 10000 });
    const ctx = browser.contexts()[0];
    const ours = w => w.url().endsWith('/worker.js');
    const worker = ctx.serviceWorkers().find(ours) ?? await ctx.waitForEvent('serviceworker', { predicate: ours, timeout: 6000 });
    const lang = await worker.evaluate(() => chrome.i18n.getUILanguage());
    assert.equal(lang.split('-')[0], locale.split('-')[0]);
    await run(ctx);
  } finally {
    if (browser) {
      await (await browser.newBrowserCDPSession()).send('Browser.close').catch(() => {});
      await browser.close();
    } else child.kill();
    await closed;
    rmSync(profile, { recursive: true, force: true });
  }
}

function save(name, bytes, width, height) {
  const image = PNG.sync.read(bytes);
  assert.equal(image.width, width);
  assert.equal(image.height, height);
  assert.equal(bytes[25], 2, 'Chrome Web Store artwork must be RGB');
  writeFileSync('store/' + name + '.png', bytes);
  console.log(name, width, height);
}

for (const [lang, locale] of [['en-US', 'en'], ['zh-CN', 'zh_CN']]) {
  mkdirSync('store/' + locale, { recursive: true });
  await inChrome(lang, async ctx => {
    const page = await ctx.newPage();
    await page.bringToFront();
    const ui = await inspect(page);
    const cdp = await ctx.newCDPSession(page);
    async function capture() {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      return Buffer.from(shot.data, 'base64');
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 800, height: 500, deviceScaleFactor: 1.6, mobile: false,
    });
    for (let i = 0; i < examples.length; i++) {
      const url = examples[i];
      const qr = await QRCode.toDataURL(url, { width: 560, margin: 1, errorCorrectionLevel: 'M' });
      const target = 'https://qr-sidecar.example.test/' + i;
      await page.route(target, route => route.fulfill({ contentType: 'text/html; charset=UTF-8', body: demo(locale, i, qr) }));
      await page.emulateMedia({ colorScheme: i === 1 ? 'dark' : 'light' });
      await page.goto(target);
      if (i === 1) {
        await ui.waitForLinks([]);
        await page.locator('#reveal').hover();
      }
      const [result] = await ui.waitForLinks([url]);
      assert.ok(result.label.includes(locale === 'en' ? 'QR code link' : '二维码链接'));
      if (i === 2) await ui.copyAndCheck(result.copy, url);
      const img = await page.locator('img').boundingBox();
      assert.ok(img && !overlaps(img, await ui.rect(result.host)));
      const bytes = await capture();
      const shot = PNG.sync.read(bytes);
      const side = Math.round((img.width + 12) * 1.6);
      const block = new PNG({width:side,height:side});
      PNG.bitblt(shot,block,Math.round((img.x-6)*1.6),Math.round((img.y-6)*1.6),side,side,0,0);
      assert.equal(jsQR(new Uint8ClampedArray(block.data),side,side)?.data, url);
      save(locale + '/' + files[i], bytes, 1280, 800);
    }
    if (locale === 'en') {
      await page.goto('about:blank');
      for (const [name, width, height] of [['small', 440, 280], ['marquee', 1400, 560]]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await page.setContent(promo(name === 'small'));
        save(name, await capture(), width, height);
      }
    }
  });
}
