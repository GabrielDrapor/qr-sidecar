import { createCard } from './overlay';
import { boxFor, type Hit } from './shared';

interface Item {
  target: Element | null;
  hit: Hit;
  anchor: DOMRectReadOnly;
  card: ReturnType<typeof createCard>;
  expires: number;
}

const cards = new Set<Item>();
const dismissed = new WeakSet<Element>();
const visible = new Set<Element>();
let clock = 0;
let raf = 0;

export function bounds(el: Element) {
  if (!el.isConnected || !visible.has(el) ||
      !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) {
    dismissed.delete(el);
    return null;
  }
  const r = el.getBoundingClientRect();
  if (r.width < 32 || r.height < 32 || Math.max(r.width / r.height, r.height / r.width) > 5 ||
      r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return null;
  return r;
}

export function intersect(el: Element, isVisible: boolean) {
  if (isVisible) visible.add(el);
  else {
    visible.delete(el);
    dismissed.delete(el);
  }
}

export function candidates() {
  return visible;
}

function discard(item: Item) {
  cards.delete(item);
  item.card.remove();
  if (!cards.size) {
    window.clearInterval(clock);
    clock = 0;
  }
}

export function reset(el: Element) {
  dismissed.delete(el);
  for (const item of cards) if (item.target === el) discard(item);
}

function dismiss(item: Item) {
  if (item.target && bounds(item.target)) dismissed.add(item.target);
  discard(item);
}

// Keep a disappearing hover result at its last position while crossing the gap.
// A real scroll or a changed image invalidates that position immediately.
function layout(scrolled = false) {
  const now = performance.now();
  for (const item of cards) {
    const { target, card } = item;
    const box = target && bounds(target);
    if (!card.host.isConnected) { discard(item); continue; }
    if (box) {
      item.expires = 0;
      item.anchor = anchorFor(box, item.hit);
    } else {
      if (target) dismissed.delete(target);
      if (!item.expires) item.expires = now + 2800;
      if (card.engaged()) item.expires = now + 900;
      if (scrolled || now > item.expires) discard(item);
    }
  }
  const obstacles = [...cards].map(i => i.anchor);
  for (const { card, anchor } of cards) {
    obstacles.push(card.position(anchor, obstacles));
  }
}

function anchorFor(rect: DOMRectReadOnly, hit: Hit) {
  // Use the image boundary for a standalone code, its actual location for a poster.
  return hit.width > 0.56 && hit.height > 0.56 ? rect : boxFor(hit, rect);
}

// A screenshot reports the printed code, while an image anchor may include a
// wide white border. Compare their centers without merging nearby copies.
function centersMatch(a: DOMRectReadOnly, b: DOMRectReadOnly) {
  const dx = Math.abs(a.x + a.width / 2 - (b.x + b.width / 2));
  const dy = Math.abs(a.y + a.height / 2 - (b.y + b.height / 2));
  return dx < Math.min(a.width, b.width) / 3 && dy < Math.min(a.height, b.height) / 3;
}

export function show(target: Element | null, hits: Hit[]) {
  if (target && dismissed.has(target)) return;
  const rect = target ? bounds(target) : new DOMRect(0, 0, innerWidth, innerHeight);
  if (!rect) return;
  for (const hit of hits) {
    const anchor = target ? anchorFor(rect, hit) : boxFor(hit, rect);
    const sameSpot = (i: Item) => Math.abs(i.anchor.left - anchor.left) < 28 &&
      Math.abs(i.anchor.top - anchor.top) < 28;
    // Some sites rebuild a tooltip when moving directly between two triggers.
    // The old link must not survive the grace period on top of the new result.
    for (const item of cards) {
      if (item.hit.url !== hit.url && sameSpot(item) && (!item.target || !bounds(item.target))) discard(item);
    }
    const existing = [...cards].find(i => i.hit.url === hit.url && (
      (target && i.target === target && Math.abs(i.hit.x - hit.x) < 0.02 && Math.abs(i.hit.y - hit.y) < 0.02)
      || sameSpot(i)
      || (Boolean(target) !== Boolean(i.target) && centersMatch(i.anchor, anchor))
    ));
    if (existing) {
      if (target && existing.target !== target) {
        existing.target = target;
        existing.hit = hit;
        existing.expires = 0;
      }
      continue;
    }
    const card = createCard(hit.url, () => dismiss(item));
    const item: Item = { card, target, hit, anchor, expires: target ? 0 : performance.now() + 12000 };
    cards.add(item);
  }
  if (cards.size && !clock) clock = window.setInterval(layout, 160);
  if (cards.size) layout();
}

function onMove() {
  if (!cards.size || raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    layout(true);
  });
}

window.addEventListener('scroll', onMove, { capture: true, passive: true });
window.addEventListener('resize', onMove, { passive: true });
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !e.isComposing) for (const item of cards) dismiss(item);
}, true);
