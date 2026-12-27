const NS = 'http://www.w3.org/2000/svg';
const icons = {
  qr: 'M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3M4 16v3a1 1 0 0 0 1 1h3m12-4v3a1 1 0 0 1-1 1h-3M8.5 8.5h1v1h-1zM14.5 8.5h1v1h-1zM8.5 14.5h1v1h-1zM14 14h1.5v1.5',
  copy: 'M9 10a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1',
  done: 'M4 12l5 5L20 6',
  close: 'M6 6l12 12M18 6 6 18',
  open: 'M6 18 18 6M7 6h11v11',
};

function icon(name: keyof typeof icons, size = 16) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [key, value] of Object.entries({
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': name === 'qr' ? 2.3 : 1.9, 'stroke-linecap': 'round',
    'stroke-linejoin': 'round', 'aria-hidden': true,
  })) svg.setAttribute(key, String(value));
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', icons[name]);
  svg.append(path);
  return svg;
}

const styles = [
  '*{box-sizing:border-box;margin:0;padding:0}',
  '.card,.toast{font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
  'color:#192b37;background:#fff;border:1px solid #d8e3e3;border-radius:14px;',
  'box-shadow:0 5px 18px #122d391a,0 2px 4px #122d390b;text-align:left;}',
  '.card{width:min(322px,calc(100vw - 16px));padding:12px 13px 13px 15px;}',
  '.row,a,button,.mark{display:flex;align-items:center;}',
  '.mark{color:#007b66;background:#e0f6ef;border-radius:7px;width:26px;height:26px;justify-content:center;}',
  '.heading{font-weight:600;font-size:14px;margin:0 auto 0 8px;letter-spacing:.12px;}',
  'button{font:inherit;line-height:1;border:0;cursor:pointer;background:transparent;',
  'color:#63747b;justify-content:center;gap:5px;border-radius:7px;height:28px;min-width:28px;}',
  '.copy{color:#086d5f;font-weight:500;background:#edf8f5;padding:0 9px;margin-right:5px;font-size:12px;}',
  'button:hover{background:#eef2f3;color:#253844;}.copy:hover{background:#d8f2ea;color:#00594f;}',
  'button:active{transform:translateY(1px);}',
  'a{gap:10px;color:#006d68;font-size:13.5px;line-height:20px;letter-spacing:0;',
  'text-decoration:none;margin:9px 2px 0 0;cursor:pointer;border-radius:3px;}',
  'a svg{flex:none;align-self:flex-start;margin-top:2px;}',
  '.url{flex:1;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;',
  'overflow:hidden;overflow-wrap:anywhere;word-break:break-all;user-select:text;direction:ltr;unicode-bidi:isolate;}',
  '.url strong{font-weight:650;}',
  'a:hover .url{text-decoration:underline;text-underline-offset:2px;}',
  ':focus-visible{outline:2px solid #008570;outline-offset:2px;}',
  '.toast{padding:9px 15px;border-radius:10px;}',
  '@media (prefers-color-scheme:dark){.card,.toast{color:#e8f1f2;background:#182629;border-color:#3a4f53;}',
  'a{color:#82e3d0;}.copy,.mark{color:#95edda;background:#1d413c;}button{color:#a9bbbf;}',
  'button:hover,.copy:hover{color:#e3fff8;background:#295149;}}',
].join('');

function surface() {
  const host = document.createElement('div');
  host.setAttribute('data-qr-link', '');
  host.setAttribute('translate', 'no');
  host.lang = chrome.i18n.getUILanguage();
  host.popover = 'manual';
  for (const [key, value] of Object.entries({
    all: 'initial', position: 'fixed', inset: 'auto', margin: '0', padding: '0',
    border: '0', background: 'transparent', overflow: 'visible', width: 'max-content',
    height: 'max-content', 'z-index': '2147483647', 'pointer-events': 'auto',
    direction: 'ltr', 'writing-mode': 'horizontal-tb', 'color-scheme': 'light dark',
  })) host.style.setProperty(key, value, 'important');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(styles);
  root.adoptedStyleSheets = [sheet];
  // Don't let a page-level click handler accidentally activate the underlying control.
  for (const kind of ['pointerdown', 'mousedown', 'click', 'auxclick', 'dblclick']) {
    host.addEventListener(kind, e => e.stopPropagation());
  }
  document.documentElement.append(host);
  host.showPopover();
  return { root, host };
}

function move(el: HTMLElement, x: number, y: number) {
  for (const [key, value] of [['left', x], ['top', y]] as const) {
    const css = Math.round(value) + 'px';
    if (el.style.getPropertyValue(key) !== css) el.style.setProperty(key, css, 'important');
  }
}

async function copyText(text: string, root: ShadowRoot) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The asynchronous clipboard API is unavailable on insecure HTTP pages.
    const input = document.createElement('textarea');
    input.value = text;
    input.style.cssText = 'position:fixed;opacity:0;pointer-events:none;top:0;left:0';
    const previous = root.activeElement as HTMLElement | null;
    root.append(input);
    input.focus({ preventScroll: true });
    input.select();
    try { return document.execCommand('copy'); }
    catch { return false; }
    finally {
      input.remove();
      previous?.focus({ preventScroll: true });
    }
  }
}

function overlap(a: DOMRectReadOnly, b: DOMRectReadOnly) {
  const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return Math.max(0, dx) * Math.max(0, dy);
}

export function place(anchor: DOMRectReadOnly, width: number, height: number,
                      obstacles: DOMRectReadOnly[], vw: number, vh: number) {
  const middleX = anchor.left + (anchor.width - width) / 2;
  const middleY = anchor.top + (anchor.height - height) / 2;
  const gap = 21;
  const choices = [
    [anchor.right + gap, middleY], [anchor.left - gap - width, middleY],
    [middleX, anchor.bottom + gap], [middleX, anchor.top - gap - height],
    [anchor.right + gap, anchor.top], [anchor.left - gap - width, anchor.top],
    [anchor.right + gap, anchor.bottom - height], [anchor.left - gap - width, anchor.bottom - height],
  ];
  const clamp = (v: number, max: number) => Math.max(8, Math.min(max - 8, v));
  let best!: DOMRect;
  let score = Infinity;
  for (const [x, y] of choices) {
    const box = new DOMRect(clamp(x, vw - width), clamp(y, vh - height), width, height);
    const cost = 10 * overlap(box, anchor) + obstacles.reduce((n, b) => n + overlap(box, b), 0)
      + 0.01 * (Math.abs(box.x - x) + Math.abs(box.y - y));
    if (cost < score) {
      score = cost;
      best = box;
    }
    if (score === 0) break;
  }
  return best;
}

export function createCard(url: string, dismiss: () => void) {
  const { root, host } = surface();
  const card = document.createElement('div');
  card.className = 'card';
  const row = document.createElement('div');
  row.className = 'row';
  const mark = document.createElement('span');
  mark.className = 'mark';
  mark.append(icon('qr', 22));
  const heading = document.createElement('span');
  heading.className = 'heading';
  heading.textContent = chrome.i18n.getMessage('heading');
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'copy';
  copy.title = chrome.i18n.getMessage('copyTitle');
  copy.setAttribute('aria-live', 'polite');
  const reset = () => copy.replaceChildren(icon('copy', 14), chrome.i18n.getMessage('copy'));
  reset();
  let restore = 0;
  copy.addEventListener('click', async event => {
    if (!event.isTrusted) return;
    const ok = await copyText(url, root);
    copy.replaceChildren(icon(ok ? 'done' : 'copy', 14), chrome.i18n.getMessage(ok ? 'copied' : 'failed'));
    clearTimeout(restore);
    restore = window.setTimeout(reset, 1500);
  });
  const close = document.createElement('button');
  close.type = 'button';
  close.title = chrome.i18n.getMessage('closeTitle');
  close.setAttribute('aria-label', chrome.i18n.getMessage('closeLabel'));
  close.append(icon('close', 17));
  close.addEventListener('click', dismiss);
  row.append(mark, heading, copy, close);

  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = url;
  a.setAttribute('aria-label', chrome.i18n.getMessage('open', [url]));
  const label = document.createElement('span');
  label.className = 'url';
  const parsed = new URL(url);
  const domain = document.createElement('strong');
  domain.textContent = parsed.host;
  label.append(parsed.protocol + '//', domain, url.slice(parsed.origin.length));
  a.append(label, icon('open', 16));
  card.append(row, a);
  root.append(card);

  return {
    host, url,
    engaged: () => host.matches(':hover') || !!root.querySelector(':focus-visible'),
    remove() { clearTimeout(restore); host.remove(); },
    position(rect: DOMRectReadOnly, obstacles: DOMRectReadOnly[]) {
      const { width, height } = card.getBoundingClientRect();
      const box = place(rect, width, height, obstacles, innerWidth, innerHeight);
      move(host, box.x, box.y);
      return box;
    },
  };
}

export function toast(text: string) {
  const { host, root } = surface();
  const note = document.createElement('div');
  note.className = 'toast';
  note.setAttribute('role', 'status');
  note.textContent = text;
  root.append(note);
  move(host, (innerWidth - host.offsetWidth) / 2, innerHeight - host.offsetHeight - 30);
  window.setTimeout(() => host.remove(), 2300);
}
