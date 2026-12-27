import { cpSync, copyFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

mkdirSync('extension', { recursive: true });
cpSync('assets/icons', 'extension/icons', { recursive: true });
cpSync('src/_locales', 'extension/_locales', { recursive: true });
copyFileSync('src/manifest.json', 'extension/manifest.json');
copyFileSync('node_modules/jsqr/LICENSE', 'extension/jsQR-LICENSE.txt');
execFileSync('esbuild', [
  'src/content.ts', 'src/worker.ts', '--bundle', '--outdir=extension',
  '--target=chrome121', '--format=iife', '--minify', '--legal-comments=inline',
  '--banner:js=/* QR Sidecar | Bundled decoder: jsQR, Apache-2.0. See jsQR-LICENSE.txt. */',
], { stdio: 'inherit' });
