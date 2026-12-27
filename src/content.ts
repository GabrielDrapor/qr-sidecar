import { bounds, candidates, intersect, reset, show } from './cards';
import { toast } from './overlay';
import { loadImage, publicQrSource, readCodes, sample, sourceFor } from './pixels';
import type { Hit } from './shared';

interface RecordForImage {
  source: string | HTMLCanvasElement;
  signature?: number;
  hits: Hit[];
}
const cache = new WeakMap<Element, RecordForImage>();
const watched = new WeakSet<Element>();
const pending = new Set<Element>();
const running = new Set<Element>();
const direct = 'img, canvas, svg, [style*="url(" i], [role="img"], [class*="qr" i], [id*="qr" i]';
const isOurs = (el: Element) => el.hasAttribute('data-qr-link');
let scheduled = false;

async function scan(el: Element) {
  const source = sourceFor(el);
  if (!source) {
    if (cache.delete(el)) reset(el);
    return;
  }
  const key = source instanceof HTMLImageElement ? source.currentSrc || source.src : source;
  const previous = cache.get(el);
  const isCanvas = source instanceof HTMLCanvasElement;
  if (previous?.source === key && !isCanvas) {
    if (previous.hits.length) show(el, previous.hits);
    return;
  }

  const current: RecordForImage = { source: key, hits: [] };
  if (previous && previous.source !== key) reset(el);
  cache.set(el, current);
  try {
    let image = typeof source === 'string' ? await loadImage(source) : source;
    if (cache.get(el) !== current || !bounds(el)) {
      if (cache.get(el) === current) cache.delete(el);
      return;
    }
    let thumbnail;
    try {
      thumbnail = sample(image);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'SecurityError' && source instanceof HTMLImageElement)) return;
      const retry = publicQrSource(source);
      if (!retry) return;
      image = await loadImage(retry);
      if (cache.get(el) !== current) return;
      if (!bounds(el)) { cache.delete(el); return; }
      thumbnail = sample(image);
    }
    const { plausible, signature } = thumbnail;
    if (isCanvas && previous?.signature === signature) {
      cache.set(el, previous);
      if (previous.hits.length) show(el, previous.hits);
      return;
    }
    if (isCanvas && previous) reset(el);
    current.signature = signature;
    if (!plausible) return;
    const hits: Hit[] = await readCodes(image);
    if (cache.get(el) !== current) return;
    current.hits = hits;
    if (hits.length && !document.hidden && bounds(el)) show(el, hits);
  } catch {
    // Cross-origin images and empty/tainted canvases are normal on the web.
    // Do not use an unrestricted network proxy to bypass their origin policy.
  }
}

// Bound both in-flight work and time spent drawing thumbnails on the page.
function schedule() {
  if (scheduled || running.size >= 2 || !pending.size || document.hidden) return;
  scheduled = true;
  requestIdleCallback(() => {
    scheduled = false;
    if (document.hidden) return;
    const start = performance.now();
    for (const el of pending) {
      if (running.size >= 2 || performance.now() - start >= 5) break;
      if (running.has(el)) continue;
      pending.delete(el);
      // Don't make every tiny icon wait for its own idle callback.
      if (!bounds(el)) continue;
      running.add(el);
      scan(el).catch(() => {}).finally(() => { running.delete(el); schedule(); });
    }
    if (!running.size) schedule();
  }, { timeout: 90 });
}

function enqueue(el: Element) {
  if (!candidates().has(el)) return;
  pending.add(el);
  schedule();
}

let canvasTimer = 0;
function refreshCanvases() {
  if (document.hidden) return;
  let any = false;
  for (const el of candidates()) {
    if (el instanceof HTMLCanvasElement) {
      any = true;
      enqueue(el);
    }
  }
  if (!any) { clearInterval(canvasTimer); canvasTimer = 0; }
}

const visibility = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const inside = isIntersecting && target.isConnected;
    intersect(target, inside);
    if (inside) {
      enqueue(target);
      if (target instanceof HTMLCanvasElement && !canvasTimer) {
        canvasTimer = window.setInterval(refreshCanvases, 1100);
      }
    } else pending.delete(target);
  }
});

function watch(el: Element) {
  if (watched.has(el) || isOurs(el)) return;
  watched.add(el);
  visibility.observe(el);
}

// CSS backgrounds have no load event. Inspect classes once, in small idle slices,
// and recheck the hovered subtree for CSS-only popups and visibility changes.
const backgrounds = new Set<Element>();
let checking = false;
function queueBackground(el: Element) {
  if (watched.has(el) || isOurs(el) || !(el instanceof HTMLElement)) return;
  backgrounds.add(el);
  if (checking) return;
  checking = true;
  requestIdleCallback(checkBackgrounds, { timeout: 500 });
}

function checkBackgrounds() {
  checking = false;
  const start = performance.now();
  for (const el of backgrounds) {
    backgrounds.delete(el);
    if (el.isConnected && !watched.has(el) && getComputedStyle(el).backgroundImage.includes('url(')) {
      watch(el);
    }
    if (performance.now() - start > 4) break;
  }
  if (backgrounds.size) {
    checking = true;
    requestIdleCallback(checkBackgrounds, { timeout: 500 });
  }
}

const roots = new WeakSet<ShadowRoot>();
function discover(root: Element | ShadowRoot) {
  if (root instanceof Element) {
    if (isOurs(root)) return;
    if (root.matches(direct)) watch(root);
    else queueBackground(root);
    if (root.shadowRoot) discover(root.shadowRoot);
  } else {
    if (roots.has(root)) return;
    roots.add(root);
    monitor(root);
  }
  root.querySelectorAll(direct).forEach(watch);
  // An element can have a shadow tree even if it has no attributes or no
  // registered custom-element definition. Never rely on :defined here.
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) discover(el.shadowRoot);
    if (el.hasAttributes()) queueBackground(el);
  }
}

function forget(el: Element) {
  if (el.isConnected) return;
  pending.delete(el);
  backgrounds.delete(el);
  if (watched.delete(el)) {
    visibility.unobserve(el);
    intersect(el, false);
  }
  if (el.shadowRoot) {
    roots.delete(el.shadowRoot);
    for (const child of el.shadowRoot.children) forget(child);
  }
  for (const child of el.children) forget(child);
}

function invalidate(el: Element) {
  cache.delete(el);
  reset(el);
  enqueue(el);
}

let deferred = 0;
function checkVisible() {
  if (document.hidden) return;
  for (const el of candidates()) {
    const known = cache.get(el);
    if (!known || known.hits.length || !(el instanceof HTMLImageElement || el instanceof SVGSVGElement)) enqueue(el);
  }
}

function recheck() {
  if (deferred || document.hidden) return;
  deferred = window.setTimeout(() => { deferred = 0; checkVisible(); }, 75);
}

const mutations = new MutationObserver(records => {
  for (const rec of records) {
    const el = rec.target;
    if (el instanceof Element && isOurs(el)) continue;
    if (rec.type === 'childList') {
      for (const node of rec.removedNodes) if (node instanceof Element && !isOurs(node)) forget(node);
      for (const node of rec.addedNodes) if (node instanceof Element && node.isConnected) discover(node);
    }
    if (!(el instanceof Element)) continue;
    if (el instanceof SVGElement) {
      const svg = el.ownerSVGElement ?? el;
      if (watched.has(svg)) enqueue(svg);
    }
    if (rec.type === 'attributes') {
      if (el instanceof HTMLImageElement && (rec.attributeName === 'src' || rec.attributeName === 'srcset')) {
        invalidate(el);
      } else if (watched.has(el)) enqueue(el);
      else queueBackground(el);
      // An ancestor may have toggled visibility or opacity without changing layout.
      if (el.childElementCount) recheck();
    }
  }
});

function monitor(root: Document | ShadowRoot) {
  mutations.observe(root, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['src', 'srcset', 'class', 'style', 'hidden', 'open', 'width', 'height', 'd', 'href', 'fill'],
  });
  root.addEventListener('load', e => {
    if (e.target instanceof HTMLImageElement) {
      watch(e.target);
      invalidate(e.target);
    }
  }, true);
}

monitor(document);
discover(document.documentElement);
window.addEventListener('pointerover', event => {
  const el = event.composedPath()[0];
  if (!(el instanceof Element) || isOurs(el)) return;
  if (el.shadowRoot) discover(el.shadowRoot);
  queueBackground(el);
  if (el.childElementCount && el !== document.body && el !== document.documentElement) {
    // A hovered element can be a large container. Bound the work per event.
    const tree = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT);
    for (let i = 0; i < 64 && tree.nextNode(); i++) queueBackground(tree.currentNode as Element);
  }
  recheck();
}, { capture: true, passive: true });
for (const name of ['transitionend', 'animationend', 'focusin', 'pageshow', 'resize']) {
  window.addEventListener(name, recheck, true);
}
document.addEventListener('visibilitychange', () => { checkVisible(); schedule(); });

if (window === window.top) {
  const documentId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message.type === 'qr:identify') reply(documentId);
    if (message.type === 'qr:viewport' && message.documentId === documentId) {
      if (message.hits.length) show(null, message.hits);
      else toast(chrome.i18n.getMessage('empty'));
    }
    if (message.type === 'qr:error') toast(chrome.i18n.getMessage('failure'));
  });
}
