import { chromium } from 'playwright';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export const extension = resolve(process.env.QR_LINK_EXTENSION || 'extension');
export const flags = ['--load-extension=' + extension, '--disable-extensions-except=' + extension];

export async function launch() {
  return chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    viewport: { width: 1180, height: 820 }, args: flags,
  });
}

export async function eventually(read, accept, message, timeout = 4500) {
  const end = Date.now() + timeout;
  let actual;
  do {
    actual = await read();
    if (accept(actual)) return actual;
    await delay(45);
  } while (Date.now() < end);
  assert.fail(message + ' — last observed: ' + JSON.stringify(actual).slice(0, 600));
}

function attributes(node) {
  const result = {};
  const attrs = node.attributes || [];
  for (let i = 0; i < attrs.length; i += 2) result[attrs[i]] = attrs[i + 1];
  return result;
}

function* visit(node) {
  yield node;
  for (const child of node.children || []) yield* visit(child);
  for (const shadow of node.shadowRoots || []) yield* visit(shadow);
  if (node.contentDocument) yield* visit(node.contentDocument);
}

// Test through Chrome's accessibility/DOM boundary, without opening shadow roots
// in the shipped extension or adding any test hooks to the product.
export async function inspect(page) {
  const cdp = await page.context().newCDPSession(page);
  const contexts = new Map();
  cdp.on('Runtime.executionContextCreated', ({ context }) => {
    if (context.name === 'QR Sidecar') contexts.set(context.id, context);
  });
  cdp.on('Runtime.executionContextDestroyed', ({ executionContextId }) => contexts.delete(executionContextId));
  cdp.on('Runtime.executionContextsCleared', () => contexts.clear());
  await cdp.send('Runtime.enable');
  async function inExtension(expression) {
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const world = [...contexts.values()].find(x => x.auxData.frameId === frameTree.frame.id);
    assert.ok(world, 'extension must have a real isolated content-script world');
    const out = await cdp.send('Runtime.evaluate', { contextId: world.id, expression, returnByValue: true });
    assert.ok(!out.exceptionDetails, 'isolated-world evaluation failed');
    return out.result.value;
  }
  async function cards() {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const all = [];
    for (const el of visit(root)) {
      if (el.nodeName !== 'DIV' || attributes(el)['data-qr-link'] === undefined) continue;
      const nodes = [...visit(el)];
      const link = nodes.find(n => n.nodeName === 'A');
      if (!link) continue;
      const [copy, close] = nodes.filter(n => n.nodeName === 'BUTTON');
      const { href, rel, target } = attributes(link);
      all.push({ href, rel, target, link: link.backendNodeId, copy: copy.backendNodeId,
        close: close.backendNodeId, host: el.backendNodeId,
        label: nodes.filter(n => n.nodeType === 3).map(n => n.nodeValue).join('') });
    }
    return all;
  }
  async function waitForLinks(urls, timeout) {
    const wanted = urls.slice().sort().join('\n');
    return eventually(cards, c => c.map(x => x.href).sort().join('\n') === wanted,
      'expected only ' + wanted, timeout);
  }
  async function rect(backendNodeId) {
    const { model: { border: b } } = await cdp.send('DOM.getBoxModel', { backendNodeId });
    return { x: b[0], y: b[1], width: b[2] - b[0], height: b[5] - b[1] };
  }
  async function moveTo(id, steps = 18) {
    const b = await rect(id);
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.mouse.move(x, y, { steps });
    return { x, y };
  }
  async function click(id) {
    const { x, y } = await moveTo(id);
    await page.mouse.click(x, y);
  }
  async function copyAndCheck(id, expected) {
    // Do not overwrite the user's system clipboard during the live test.
    await inExtension("Object.defineProperty(navigator.clipboard, 'writeText', {configurable:true, value:async text => {globalThis.__testCopy = text;}});true");
    try {
      await click(id);
      await eventually(() => inExtension('globalThis.__testCopy'), value => value === expected, 'copied URL differs');
      await eventually(cards, c => c.some(x => /Copied|已复制/.test(x.label)), 'missing copy feedback');
    } finally {
      await inExtension('delete navigator.clipboard.writeText; delete globalThis.__testCopy');
    }
  }
  return { cards, waitForLinks, rect, moveTo, click, copyAndCheck, inExtension };
}

export function overlaps(a, b) {
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1
    && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}
