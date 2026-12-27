import jsQR from 'jsqr';
import { asLink, type Hit } from './shared';

interface NativeResult {
  rawValue: string;
  boundingBox: DOMRectReadOnly;
}
declare const BarcodeDetector: new (options: { formats: string[] }) => {
  detect(bitmap: OffscreenCanvas): Promise<NativeResult[]>;
};

// All decoding stays in the extension worker. This never fetches a URL provided by a page.
async function decode(png: string, viewport = false): Promise<Hit[]> {
  const header = 'data:image/png;base64,';
  if (!png.startsWith(header)) return [];
  const binary = atob(png.slice(header.length));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const limit = viewport ? 1920 : 800;
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  // QR generators often draw pixels all the way to the edge. Restore a quiet zone.
  const pad = Math.max(12, Math.min(48, Math.round(Math.min(w, h) / 8)));
  const canvas = new OffscreenCanvas(w + 2 * pad, h + 2 * pad);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, pad, pad, w, h);
  bitmap.close();

  const results: Hit[] = [];
  function add(raw: string, left: number, top: number, width: number, height: number) {
    const url = asLink(raw);
    if (!url || width < 1 || height < 1) return;
    results.push({
      url, x: (left - pad) / w, y: (top - pad) / h, width: width / w, height: height / h,
    });
  }

  if (typeof BarcodeDetector !== 'undefined') {
    try {
      const native = new BarcodeDetector({ formats: ['qr_code'] });
      for (const { rawValue, boundingBox: box } of await native.detect(canvas)) {
        add(rawValue, box.x, box.y, box.width, box.height);
      }
      if (results.length) return results;
    } catch {
      // Some Chrome builds expose the API but lack a working QR backend.
    }
  }

  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Mask a found code before looking for a second one in a poster or screenshot.
  for (let i = 0; i < 6; i++) {
    const code = jsQR(data, width, height, { inversionAttempts: 'attemptBoth' });
    if (!code) break;
    const loc = code.location;
    const points = [loc.topLeftCorner, loc.bottomLeftCorner, loc.topRightCorner, loc.bottomRightCorner];
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const x = Math.max(0, Math.floor(Math.min(...xs)));
    const y = Math.max(0, Math.floor(Math.min(...ys)));
    const right = Math.min(width, Math.ceil(Math.max(...xs)));
    const bottom = Math.min(height, Math.ceil(Math.max(...ys)));
    add(code.data, x, y, right - x, bottom - y);
    if (right - x > w * 0.6 && bottom - y > h * 0.6) break;
    for (let row = y; row < bottom; row++) {
      data.fill(255, (row * width + x) * 4, (row * width + right) * 4);
    }
  }
  return results;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.tab || message?.type !== 'qr:decode' ||
      typeof message.png !== 'string' || message.png.length > 4_000_000) return;
  decode(message.png).then(reply, () => reply([]));
  return true;
});

// A toolbar click grants activeTab for this tab only. Keep the screenshot in the
// worker and bind the result to the original document, even if the tab navigates.
async function scanVisible(tab: chrome.tabs.Tab) {
  const tabId = tab.id;
  if (tabId === undefined || !tab.active || !/^https?:\/\//.test(tab.url ?? '')) return;
  const documentId: string | undefined = await chrome.tabs.sendMessage(
    tabId, { type: 'qr:identify' }, { frameId: 0 },
  );
  if (!documentId) return;
  const isCurrent = async () => {
    const [active] = await chrome.tabs.query({ windowId: tab.windowId, active: true });
    return active?.id === tabId && active.url === tab.url;
  };
  if (!await isCurrent()) return;
  const png = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  if (!await isCurrent()) return;
  const hits = await decode(png, true);
  if (!await isCurrent()) return;
  await chrome.tabs.sendMessage(tabId, { type: 'qr:viewport', documentId, hits }, { frameId: 0 });
}

chrome.action.onClicked.addListener(tab => {
  scanVisible(tab).catch(() => {
    if (tab.id !== undefined) {
      chrome.tabs.sendMessage(tab.id, { type: 'qr:error' }, { frameId: 0 }).catch(() => {});
    }
  });
});
