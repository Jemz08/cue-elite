/**
 * Native Android Live Resource (OTA) Update Bridge for CUE: ELITE.
 *
 * When running inside the Android APK (`window.CueEliteNative` injected by MainActivity.java),
 * automatically checks GitHub Releases (`latest/ota-manifest.json`), prompts the player with
 * size + release notes + live download progress bar, verifies SHA-256, extracts atomically,
 * and reloads straight into the latest 3D cues/features without reinstalling the APK!
 *
 * Gracefully degrades to a silent no-op inside standard desktop/mobile web browsers.
 */

export interface LiveUpdateManifest {
  version: string;
  builtAt: string;
  commitMessage: string;
  zipUrl: string;
  zipSizeBytes: number;
  sha256: string;
  apkUrl?: string;
  fileCount?: number;
}

export type LiveUpdateEvent =
  | { type: 'checking' }
  | { type: 'up_to_date'; currentVersion: string }
  | {
      type: 'available';
      currentVersion: string;
      manifest: LiveUpdateManifest;
    }
  | {
      type: 'progress';
      percent: number;
      downloadedBytes: number;
      totalBytes: number;
      stage: 'downloading' | 'verifying' | 'extracting';
    }
  | { type: 'ready'; version: string }
  | { type: 'error'; message: string };

interface CueEliteNativeBridge {
  isNativeApp(): boolean;
  getInstalledVersion(): string;
  getBundledVersion(): string;
  checkForLiveUpdate(): void;
  startLiveDownload(zipUrl: string, targetVersion: string, expectedSha256: string): void;
  applyAndReload(): void;
  openApkDownload(apkUrl: string): void;
}

declare global {
  interface Window {
    CueEliteNative?: CueEliteNativeBridge;
    __cueLiveUpdateEvent?: (payloadJson: string) => void;
  }
}

export function isNativeAndroidApp(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.CueEliteNative?.isNativeApp?.());
  } catch {
    return false;
  }
}

export function getInstalledBundleVersion(): string {
  try {
    if (isNativeAndroidApp() && window.CueEliteNative) {
      return window.CueEliteNative.getInstalledVersion() || 'dev';
    }
  } catch {
    // Fallback below
  }
  return 'web-live';
}

export function requestLiveUpdateCheck(): boolean {
  if (!isNativeAndroidApp() || !window.CueEliteNative) return false;
  try {
    window.CueEliteNative.checkForLiveUpdate();
    return true;
  } catch {
    return false;
  }
}

export function startLiveResourceDownload(manifest: LiveUpdateManifest): boolean {
  if (!isNativeAndroidApp() || !window.CueEliteNative) return false;
  try {
    window.CueEliteNative.startLiveDownload(manifest.zipUrl, manifest.version, manifest.sha256);
    return true;
  } catch {
    return false;
  }
}

export function applyLiveUpdateAndReload(): void {
  if (isNativeAndroidApp() && window.CueEliteNative) {
    try {
      window.CueEliteNative.applyAndReload();
      return;
    } catch {
      // Fallback to location reload
    }
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function openExternalApkDownload(apkUrl: string): void {
  if (isNativeAndroidApp() && window.CueEliteNative) {
    try {
      window.CueEliteNative.openApkDownload(apkUrl);
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof window !== 'undefined') {
    window.open(apkUrl, '_blank', 'noopener,noreferrer');
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function subscribeLiveUpdateEvents(
  listener: (ev: LiveUpdateEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (payloadJson: string) => {
    try {
      const parsed = JSON.parse(payloadJson) as LiveUpdateEvent;
      if (parsed && typeof parsed.type === 'string') {
        listener(parsed);
      }
    } catch {
      // Ignore malformed bridge messages safely
    }
  };
  window.__cueLiveUpdateEvent = handler;
  return () => {
    if (window.__cueLiveUpdateEvent === handler) {
      delete window.__cueLiveUpdateEvent;
    }
  };
}
