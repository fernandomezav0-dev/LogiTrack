import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(webRoot, '../..');
const publicDir = path.join(webRoot, 'public');

// Remove stale academic/brand directory if present from earlier sync
const oldBrandDir = path.join(publicDir, 'brand');
if (fs.existsSync(oldBrandDir)) {
  fs.rmSync(oldBrandDir, { recursive: true, force: true });
}

const copyPairs = [
  {
    src: path.join(repoRoot, 'shared', 'tiles'),
    dest: path.join(publicDir, 'tiles')
  },
  {
    src: path.join(repoRoot, 'shared', 'vendor', 'leaflet'),
    dest: path.join(publicDir, 'vendor', 'leaflet')
  }
];

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[sync-assets] Source not found: ${src}`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

for (const { src, dest } of copyPairs) {
  copyRecursive(src, dest);
}

const apkSrc = path.join(repoRoot, 'entregables', 'apk', 'LogiTrack-2.0.0-signed.apk');
const apkDestDir = path.join(publicDir, 'releases');
const apkDest = path.join(apkDestDir, 'LogiTrack-2.0.0-signed.apk');
if (fs.existsSync(apkSrc)) {
  fs.mkdirSync(apkDestDir, { recursive: true });
  fs.copyFileSync(apkSrc, apkDest);
} else {
  console.warn(`[sync-assets] Signed APK not found: ${apkSrc}`);
}

console.log('[sync-assets] Tiles, Leaflet vendor assets, and signed APK synced to apps/web/public.');
