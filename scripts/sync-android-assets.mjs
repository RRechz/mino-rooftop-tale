#!/usr/bin/env node
/**
 * Copies the Vite production build (`dist/`) cleanly into the Android WebView
 * asset bundle (`android/app/src/main/assets/public/`) for offline-first APK/AAB packaging.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const distDir = path.join(rootDir, "dist");
const androidPublicDir = path.join(rootDir, "android", "app", "src", "main", "assets", "public");

function countStats(dirPath) {
  let files = 0;
  let bytes = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const sub = countStats(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
  return { files, bytes };
}

function main() {
  const indexHtml = path.join(distDir, "index.html");
  if (!fs.existsSync(distDir) || !fs.existsSync(indexHtml)) {
    console.error("[sync-android-assets] Missing dist/index.html. Run `npm run build` first.");
    process.exit(1);
  }

  fs.rmSync(androidPublicDir, { recursive: true, force: true });
  fs.mkdirSync(androidPublicDir, { recursive: true });
  fs.cpSync(distDir, androidPublicDir, { recursive: true, force: true });

  const { files, bytes } = countStats(androidPublicDir);
  const kb = (bytes / 1024).toFixed(1);
  console.log(
    `[sync-android-assets] Synced ${files} file(s) (${kb} KB) from dist/ -> android/app/src/main/assets/public/`,
  );
}

main();
