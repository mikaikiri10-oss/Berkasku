import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidResDir = path.join(root, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

const icon192 = path.join(root, 'public', 'pwa-192x192.png');
const icon512 = path.join(root, 'public', 'pwa-512x512.png');
const iconMaskable = path.join(root, 'public', 'pwa-maskable-512x512.png');

if (!fs.existsSync(androidResDir)) {
  console.error('Folder android/ belum ditemukan. Jalankan "npx cap add android" terlebih dahulu.');
  process.exit(1);
}

// 1. Salin ikon MyPersonal ke seluruh folder mipmap Android
const mipmapDensities = [
  {dir: 'mipmap-mdpi', src: icon192},
  {dir: 'mipmap-hdpi', src: icon192},
  {dir: 'mipmap-xhdpi', src: icon192},
  {dir: 'mipmap-xxhdpi', src: icon512},
  {dir: 'mipmap-xxxhdpi', src: icon512},
];

for (const {dir, src} of mipmapDensities) {
  const targetDir = path.join(androidResDir, dir);
  if (!fs.existsSync(targetDir) || !fs.existsSync(src)) continue;

  fs.copyFileSync(src, path.join(targetDir, 'ic_launcher.png'));
  fs.copyFileSync(src, path.join(targetDir, 'ic_launcher_round.png'));
  if (fs.existsSync(iconMaskable)) {
    fs.copyFileSync(iconMaskable, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
}

// 2. Atur warna latar ikon adaptif agar serasi dengan tema toska MyPersonal
const valuesDir = path.join(androidResDir, 'values');
const icBgPath = path.join(valuesDir, 'ic_launcher_background.xml');
if (fs.existsSync(valuesDir)) {
  const icBgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0D9488</color>
</resources>
`;
  fs.writeFileSync(icBgPath, icBgXml, 'utf8');
}

// 3. Tambahkan izin POST_NOTIFICATIONS untuk Android 13+ (API 33+)
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const notifPerm = '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />';
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) {
    manifest = manifest.replace('</manifest>', `    ${notifPerm}\n</manifest>`);
    fs.writeFileSync(manifestPath, manifest, 'utf8');
  }
}

console.log('Konfigurasi ikon dan manifest Android MyPersonal selesai diterapkan.');
