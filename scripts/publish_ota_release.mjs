#!/usr/bin/env node
/**
 * Publishes `ota/cue-elite-web-bundle.zip` and `ota/ota-manifest.json` directly to the
 * `latest` GitHub Release on `Jemz08/cue-elite` so installed Android APKs immediately
 * detect and download live resource updates via HTTPS (even without GitHub Actions).
 *
 * Uses native Node fetch() + `GITHUB_TOKEN` (or `gh auth token`).
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OTA_DIR = path.join(ROOT, 'ota');
const REPO = process.env.GITHUB_REPOSITORY || 'Jemz08/cue-elite';
const RELEASE_TAG = 'latest';
const API_BASE = `https://api.github.com/repos/${REPO}`;

function resolveToken() {
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
    return process.env.GITHUB_TOKEN.trim();
  }
  try {
    return execFileSync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    throw new Error('Missing GitHub token. Set GITHUB_TOKEN or authenticate with `gh auth login`.');
  }
}

async function ghApi(url, token, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CueElite-OTA-Publisher/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json, text };
}

async function ensureLatestRelease(token, manifest) {
  const body = [
    '### CUE: ELITE — Live Resource Update Pack',
    '',
    `- **Bundle Version:** \`${manifest.version}\``,
    `- **Pack Size:** ${(manifest.zipSizeBytes / (1024 * 1024)).toFixed(2)} MB (${manifest.fileCount} files)`,
    `- **SHA-256:** \`${manifest.sha256}\``,
    `- **Release Notes:** ${manifest.commitMessage}`,
    `- **Published:** ${manifest.builtAt}`,
    '',
    'Installed Android APKs check `ota-manifest.json` automatically on startup and hot-update without reinstalling.',
  ].join('\n');

  const existing = await ghApi(`${API_BASE}/releases/tags/${RELEASE_TAG}`, token);
  if (existing.ok && existing.json?.id) {
    const upd = await ghApi(`${API_BASE}/releases/${existing.json.id}`, token, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `CUE: ELITE Live Resources (${manifest.version})`,
        target_commitish: 'main',
        body,
        draft: false,
        prerelease: false,
      }),
    });
    if (!upd.ok) {
      throw new Error(`Failed updating GitHub Release (${upd.status}): ${upd.text}`);
    }
    return upd.json;
  }

  const created = await ghApi(`${API_BASE}/releases`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: RELEASE_TAG,
      target_commitish: 'main',
      name: `CUE: ELITE Live Resources (${manifest.version})`,
      body,
      draft: false,
      prerelease: false,
    }),
  });
  if (!created.ok) {
    throw new Error(`Failed creating GitHub Release (${created.status}): ${created.text}`);
  }
  return created.json;
}

async function replaceAsset(release, token, filePath, assetName, contentType) {
  const assets = Array.isArray(release.assets) ? release.assets : [];
  for (const existing of assets) {
    if (existing.name === assetName) {
      const del = await ghApi(`${API_BASE}/releases/assets/${existing.id}`, token, {
        method: 'DELETE',
      });
      if (!del.ok && del.status !== 404) {
        throw new Error(`Failed deleting old asset ${assetName} (${del.status}): ${del.text}`);
      }
    }
  }

  const uploadBase = release.upload_url.replace(/\{\?.*\}$/, '');
  const uploadUrl = `${uploadBase}?name=${encodeURIComponent(assetName)}`;
  const bytes = fs.readFileSync(filePath);
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': contentType,
      'Content-Length': String(bytes.length),
      'User-Agent': 'CueElite-OTA-Publisher/1.0',
    },
    body: bytes,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Failed uploading ${assetName} (${res.status}): ${text}`);
  }
  console.log(`[ota:publish] Uploaded ${assetName} (${bytes.length.toLocaleString()} bytes)`);
}

async function verifyPublicEndpoint(manifest) {
  const manifestUrl = `https://github.com/${REPO}/releases/download/${RELEASE_TAG}/ota-manifest.json?t=${Date.now()}`;
  const mRes = await fetch(manifestUrl, { redirect: 'follow' });
  if (!mRes.ok) {
    throw new Error(`Public manifest check failed: HTTP ${mRes.status}`);
  }
  const remoteManifest = await mRes.json();
  if (remoteManifest.version !== manifest.version || remoteManifest.sha256 !== manifest.sha256) {
    throw new Error(`Remote manifest mismatch: expected ${manifest.version}, got ${remoteManifest.version}`);
  }

  const zRes = await fetch(`${remoteManifest.zipUrl}?t=${Date.now()}`, { redirect: 'follow' });
  if (!zRes.ok) {
    throw new Error(`Public ZIP check failed: HTTP ${zRes.status}`);
  }
  const zipBuf = Buffer.from(await zRes.arrayBuffer());
  const actualSha = crypto.createHash('sha256').update(zipBuf).digest('hex');
  if (actualSha !== manifest.sha256) {
    throw new Error(`Public ZIP SHA-256 mismatch: expected ${manifest.sha256}, got ${actualSha}`);
  }
  console.log(
    `[ota:verify] Verified public HTTPS manifest & ZIP (${zipBuf.length.toLocaleString()} B, sha256=${actualSha.slice(0, 12)}...)`
  );
}

async function main() {
  const manifestPath = path.join(OTA_DIR, 'ota-manifest.json');
  const zipPath = path.join(OTA_DIR, 'cue-elite-web-bundle.zip');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(zipPath)) {
    throw new Error('Missing ota/ artifacts. Run `npm run android:ota` first.');
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const token = resolveToken();

  console.log(`[ota:publish] Publishing ${manifest.version} to github.com/${REPO} release "${RELEASE_TAG}"...`);
  const release = await ensureLatestRelease(token, manifest);

  // Upload ZIP first, then manifest last so clients never fetch a manifest pointing to an older ZIP
  await replaceAsset(release, token, zipPath, 'cue-elite-web-bundle.zip', 'application/zip');
  await replaceAsset(release, token, manifestPath, 'ota-manifest.json', 'application/json');

  await verifyPublicEndpoint(manifest);
  console.log(`[ota:publish] Live OTA release ready at ${release.html_url}`);
}

main().catch((err) => {
  console.error('[ota:publish] ERROR:', err.message || err);
  process.exit(1);
});
