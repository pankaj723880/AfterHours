import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const frontendDir = path.resolve(rootDir, 'frontend');
const distDir = path.resolve(frontendDir, 'dist');
const targetAssetsDir = path.resolve(rootDir, 'loopra-android-app/app/src/main/assets');

function copyRecursiveSync(src, dest) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(
        path.join(src, childItemName),
        path.join(dest, childItemName)
      );
    });
  } else {
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    fs.copyFileSync(src, dest);
  }
}

console.log('--- 1. Building Vite Frontend ---');
try {
  execSync('npm run build', { cwd: frontendDir, stdio: 'inherit' });
  console.log('✓ Vite build completed successfully.');
} catch (err) {
  console.error('× Frontend build failed:', err.message);
  process.exit(1);
}

console.log('--- 2. Syncing Built Assets to loopra-android-app/app/src/main/assets/public ---');
if (fs.existsSync(targetAssetsDir)) {
  fs.rmSync(targetAssetsDir, { recursive: true, force: true });
}
fs.mkdirSync(targetAssetsDir, { recursive: true });

copyRecursiveSync(distDir, targetAssetsDir);
console.log('✓ Assets synced successfully to Android app assets.');

// Copy launcher icon to mipmap directories
console.log('--- 3. Syncing App Icons ---');
const sourceIcon = path.resolve(frontendDir, 'public/icon-512.png');
const mipmapDirs = ['mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];

mipmapDirs.forEach((dirName) => {
  const targetDir = path.resolve(rootDir, `loopra-android-app/app/src/main/res/${dirName}`);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  if (fs.existsSync(sourceIcon)) {
    fs.copyFileSync(sourceIcon, path.resolve(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(sourceIcon, path.resolve(targetDir, 'ic_launcher_round.png'));
  }
});
console.log('✓ Icons synced successfully.');

console.log('=== Loopra Standalone Android Assets Sync Complete ===');
