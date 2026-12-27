import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  const svg = readFileSync('assets/icon.svg', 'utf8');
  await page.setContent('<style>body{margin:0}svg{width:100vw;height:100vh;display:block}</style>' + svg);
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    // Store icons need a transparent 16 px safe area around the 96 px artwork.
    if (size === 128) await page.addStyleTag({ content: 'svg{width:96px;height:96px;margin:16px}' });
    await page.screenshot({ path: 'assets/icons/' + size + '.png', omitBackground: true });
  }
} finally {
  await browser.close();
}
