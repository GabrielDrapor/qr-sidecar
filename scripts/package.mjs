import { execFileSync } from 'node:child_process';
import { rmSync, readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
const file = 'qr-sidecar-' + version + '.zip';
rmSync(file, { force: true });
execFileSync('zip', ['-Xq', '../' + file, 'manifest.json', 'content.js', 'worker.js',
  'jsQR-LICENSE.txt', 'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png',
  '_locales/en/messages.json', '_locales/zh_CN/messages.json'],
  { cwd: 'extension', stdio: 'inherit' });
console.log('Created ' + file);
