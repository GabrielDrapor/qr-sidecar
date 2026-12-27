// Read page pixels from the isolated content script. A canvas that contains
// protected cross-origin content will throw, in which case the toolbar is available.
type Drawable = HTMLImageElement | HTMLCanvasElement;
export type Source = Drawable | string;

export function sourceFor(el: Element): Source | null {
  if (el instanceof HTMLImageElement) {
    return el.complete && el.naturalWidth && el.naturalHeight ? el : null;
  }
  if (el instanceof HTMLCanvasElement) return el.width && el.height ? el : null;
  if (el instanceof SVGSVGElement) {
    if (el.childElementCount === 0) return null;
    const clone = el.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', '480');
    clone.setAttribute('height', '480');
    if (!clone.hasAttribute('viewBox')) {
      clone.setAttribute('viewBox', '0 0 ' + el.width.baseVal.value + ' ' + el.height.baseVal.value);
    }
    const xml = new XMLSerializer().serializeToString(clone);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  }
  const bg = getComputedStyle(el).backgroundImage;
  const url = bg.match(/url\("([^"]+)"\)/)?.[1];
  if (!url || !/^(data:image\/|blob:|https?:\/\/)/i.test(url)) return null;
  return url;
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  if (/^https?:/i.test(url) && new URL(url).origin !== location.origin) {
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
  }
  image.src = url;
  const abort = window.setTimeout(() => image.removeAttribute('src'), 3500);
  try {
    await image.decode();
    return image;
  } finally { clearTimeout(abort); }
}

// A CDN may allow anonymous CORS reads even when the page omitted crossorigin.
// Retry only a visible, already-loaded, clearly labelled QR, never arbitrary URLs.
export function publicQrSource(image: HTMLImageElement) {
  const url = image.currentSrc;
  if (image.crossOrigin !== null || !/^https?:\/\//i.test(url)) return null;
  const parsed = new URL(url);
  if (parsed.origin === location.origin || parsed.username || parsed.password) return null;
  const hint = [image.alt, image.title, image.id, image.className, image.parentElement?.id,
    image.parentElement?.className, parsed.pathname].join(' ');
  return /qr[-_ ]?(?:code|img|image)|(?:^|[^a-z])qr(?:$|[^a-z])|二维码|二維碼|扫码|掃碼/i.test(hint)
    ? url : null;
}

function draw(image: Drawable, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = width < (image instanceof HTMLImageElement ? image.naturalWidth : image.width);
  ctx.drawImage(image, 0, 0, width, height);
  return ctx;
}

// Reject blank canvases, photos with smooth gradients and simple icons cheaply.
// This small thumbnail also detects canvas repaints that don't mutate the DOM.
export function sample(image: Drawable) {
  const size = 128;
  const pixels = draw(image, size, size).getImageData(0, 0, size, size).data;
  let rows = 0;
  let signature = 0;
  for (let y = 0; y < size; y += 2) {
    let last = 0, edges = 0;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const light = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) >> 2;
      if (Math.abs(last - light) > 32) edges++;
      signature = ((signature * 31) + light) | 0;
      last = light;
    }
    if (edges >= 7) rows++;
  }
  return { plausible: rows >= 4, signature };
}

export async function readCodes(image: Drawable) {
  const w = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const h = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const scale = Math.min(800 / Math.max(w, h), Math.max(1, 220 / Math.min(w, h)));
  const ctx = draw(image, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  const png = ctx.canvas.toDataURL('image/png');
  return chrome.runtime.sendMessage({ type: 'qr:decode', png });
}
