#!/usr/bin/env node
/**
 * Syncs Vite's production `dist/` output into the SDK 34 Android Gradle project
 * (`android/app/src/main/assets/www/`) and optionally generates the signed-checksum
 * live OTA resource pack (`ota/cue-elite-web-bundle.zip` + `ota/ota-manifest.json`).
 *
 * Pure Node.js (zero external CLI zip/python dependencies) — works identically on
 * Android phones, Linux, macOS, Windows, and GitHub Actions cloud runners.
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const ANDROID_WWW_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'www');
const OTA_DIR = path.join(ROOT, 'ota');

const REPO_SLUG = process.env.GITHUB_REPOSITORY || 'Jemz08/cue-elite';
const RELEASE_BASE = `https://github.com/${REPO_SLUG}/releases/download/latest`;

function safeGit(args, fallback) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' },
    }).trim();
  } catch {
    return fallback;
  }
}

function getBuildMetadata() {
  const envSha = (process.env.GITHUB_SHA || '').slice(0, 7);
  const sha = envSha || safeGit(['rev-parse', '--short', 'HEAD'], 'local');
  const runNum = process.env.GITHUB_RUN_NUMBER ? `.${process.env.GITHUB_RUN_NUMBER}` : '';
  const commitMessage =
    process.env.OTA_COMMIT_MESSAGE ||
    safeGit(['log', '-1', '--pretty=%s'], 'CUE: ELITE Live Resource Update');
  return {
    version: `1.0${runNum}-${sha}`,
    sha,
    builtAt: new Date().toISOString(),
    commitMessage: commitMessage.slice(0, 140),
  };
}

function collectFiles(dir, prefix = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const e of entries) {
    const abs = path.join(dir, e.name);
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) {
      results.push(...collectFiles(abs, rel));
    } else if (e.isFile()) {
      results.push({ abs, rel });
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

// Standard IEEE 802.3 CRC32 table for ZIP generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Writes a standard PKZIP archive compatible with java.util.zip.ZipInputStream */
function buildZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const f of files) {
    const raw = fs.readFileSync(f.abs);
    const nameBuf = Buffer.from(f.rel.replace(/\\/g, '/'), 'utf8');
    const crc = crc32(raw);

    // Already-compressed media (webp/mp3) store uncompressed (method 0) for faster mobile extract
    const alreadyCompressed = /\.(webp|mp3|png|jpg|jpeg|woff2)$/i.test(f.rel);
    const compressed = alreadyCompressed ? raw : zlib.deflateRawSync(raw, { level: 6 });
    const method = alreadyCompressed ? 0 : 8;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('Missing dist/ folder. Run `npm run build` first.');
    process.exit(1);
  }

  const wantOta = process.argv.includes('--ota');
  const meta = getBuildMetadata();

  // 1. Stamp dist/bundle-version.json so the APK & live updater know exact bundle version
  const versionJson = JSON.stringify(
    {
      version: meta.version,
      builtAt: meta.builtAt,
      commitMessage: meta.commitMessage,
    },
    null,
    2
  );
  fs.writeFileSync(path.join(DIST_DIR, 'bundle-version.json'), versionJson + '\n', 'utf8');

  // 2. Mirror dist/ -> android/app/src/main/assets/www/ cleanly
  fs.rmSync(ANDROID_WWW_DIR, { recursive: true, force: true });
  fs.mkdirSync(ANDROID_WWW_DIR, { recursive: true });
  fs.cpSync(DIST_DIR, ANDROID_WWW_DIR, { recursive: true });

  const files = collectFiles(DIST_DIR);
  console.log(
    `[android:sync] Synced ${files.length} files (version ${meta.version}) -> android/app/src/main/assets/www/`
  );

  // 3. Optional OTA bundle pack + manifest for GitHub Releases live resource downloads
  if (wantOta) {
    fs.mkdirSync(OTA_DIR, { recursive: true });
    const zipBuf = buildZipBuffer(files);
    const zipPath = path.join(OTA_DIR, 'cue-elite-web-bundle.zip');
    fs.writeFileSync(zipPath, zipBuf);

    const withApk = process.argv.includes('--with-apk') || process.env.GITHUB_ACTIONS === 'true';
    const sha256 = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const manifest = {
      version: meta.version,
      builtAt: meta.builtAt,
      commitMessage: meta.commitMessage,
      zipUrl: `${RELEASE_BASE}/cue-elite-web-bundle.zip`,
      zipSizeBytes: zipBuf.length,
      sha256,
      ...(withApk ? { apkUrl: `${RELEASE_BASE}/cue-elite-latest.apk` } : {}),
      fileCount: files.length,
    };
    const manifestPath = path.join(OTA_DIR, 'ota-manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    console.log(
      `[android:ota] Built ${path.relative(ROOT, zipPath)} (${(zipBuf.length / (1024 * 1024)).toFixed(2)} MB, sha256=${sha256.slice(0, 12)}...)`
    );
    console.log(`[android:ota] Wrote ${path.relative(ROOT, manifestPath)}`);
  }
}

main();
