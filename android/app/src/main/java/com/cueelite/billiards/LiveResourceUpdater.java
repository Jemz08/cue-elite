package com.cueelite.billiards;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;
import android.webkit.WebResourceResponse;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.NoRouteToHostException;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Handles offline-first serving of CUE: ELITE web/3D assets plus SHA-256 verified
 * Live Resource (OTA) downloads from GitHub Releases without requiring an APK reinstall.
 */
public final class LiveResourceUpdater {
    private static final String TAG = "CueEliteOTA";
    public static final String MANIFEST_URL =
            "https://github.com/Jemz08/cue-elite/releases/download/latest/ota-manifest.json";
    public static final String FALLBACK_MANIFEST_URL =
            "https://raw.githubusercontent.com/Jemz08/cue-elite/main/ota/ota-manifest.json";

    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int MAX_REDIRECTS = 8;

    public interface EventCallback {
        void onEventJson(@NonNull String eventJson);
    }

    private final Context appContext;
    private final File liveWwwDir;
    private final File stagingDir;
    private final File backupDir;
    private final File metaFile;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private final String bundledVersion;
    private volatile String activeVersion;

    public LiveResourceUpdater(@NonNull Context context) {
        this.appContext = context.getApplicationContext();
        this.liveWwwDir = new File(appContext.getFilesDir(), "live_www");
        this.stagingDir = new File(appContext.getFilesDir(), "live_www_staging");
        this.backupDir = new File(appContext.getFilesDir(), "live_www_prev");
        this.metaFile = new File(appContext.getFilesDir(), "live_meta.json");

        this.bundledVersion = readBundledVersion();
        reconcileWithBundledApk();
        this.activeVersion = resolveActiveVersion();
    }

    @NonNull
    public String getBundledVersion() {
        return bundledVersion;
    }

    @NonNull
    public String getActiveVersion() {
        return activeVersion;
    }

    /**
     * If the user installed a brand-new APK whose bundled version changed since the last OTA
     * resource install, clear the stale live_www folder so the fresh APK bundle takes precedence.
     */
    private void reconcileWithBundledApk() {
        if (!liveWwwDir.isDirectory() || !metaFile.isFile()) {
            return;
        }
        try {
            JSONObject meta = new JSONObject(readFileText(metaFile));
            String installedOverBundled = meta.optString("bundledAtInstall", "");
            if (!bundledVersion.equals(installedOverBundled)) {
                Log.i(TAG, "Newer APK detected (" + bundledVersion + "); clearing previous OTA cache.");
                deleteRecursive(liveWwwDir);
                //noinspection ResultOfMethodCallIgnored
                metaFile.delete();
            }
        } catch (Exception e) {
            Log.w(TAG, "Resetting unreadable live_meta.json", e);
            deleteRecursive(liveWwwDir);
            //noinspection ResultOfMethodCallIgnored
            metaFile.delete();
        }
    }

    @NonNull
    private String readBundledVersion() {
        try (InputStream is = appContext.getAssets().open("www/bundle-version.json")) {
            JSONObject obj = new JSONObject(readStreamText(is));
            String ver = obj.optString("version", "").trim();
            if (!ver.isEmpty()) return ver;
        } catch (Exception ignored) {
            // Dev fallback if bundle-version.json wasn't generated yet
        }
        return "1.0-bundled";
    }

    @NonNull
    private String resolveActiveVersion() {
        File liveIndex = new File(liveWwwDir, "index.html");
        if (liveIndex.isFile() && metaFile.isFile()) {
            try {
                JSONObject meta = new JSONObject(readFileText(metaFile));
                String v = meta.optString("version", "").trim();
                if (!v.isEmpty()) return v;
            } catch (Exception ignored) {
                // Fall back to bundled
            }
        }
        return bundledVersion;
    }

    /**
     * Custom WebViewAssetLoader handler mounted at `/www/`:
     * Serves downloaded OTA files from `filesDir/live_www/` first, falling back cleanly
     * to the offline-bundled APK assets in `assets/www/`.
     */
    @NonNull
    public WebViewAssetLoader.PathHandler createAssetPathHandler() {
        final AssetManager assets = appContext.getAssets();
        return new WebViewAssetLoader.PathHandler() {
            @Nullable
            @Override
            public WebResourceResponse handle(@NonNull String path) {
                String cleanPath = path;
                if (cleanPath.isEmpty() || "/".equals(cleanPath)) {
                    cleanPath = "index.html";
                }
                while (cleanPath.startsWith("/")) {
                    cleanPath = cleanPath.substring(1);
                }
                if (cleanPath.contains("..")) {
                    return null;
                }

                String mime = guessMimeType(cleanPath);
                String encoding = isTextMime(mime) ? "UTF-8" : null;
                Map<String, String> headers = new HashMap<>();
                headers.put("Access-Control-Allow-Origin", "*");
                headers.put("Cache-Control", "no-store");

                // 1. Try downloaded live OTA resource bundle first
                if (liveWwwDir.isDirectory() && new File(liveWwwDir, "index.html").isFile()) {
                    try {
                        File candidate = new File(liveWwwDir, cleanPath);
                        String liveRootCanon = liveWwwDir.getCanonicalPath() + File.separator;
                        String candCanon = candidate.getCanonicalPath();
                        if (candCanon.startsWith(liveRootCanon) && candidate.isFile()) {
                            return new WebResourceResponse(
                                    mime,
                                    encoding,
                                    200,
                                    "OK",
                                    headers,
                                    new BufferedInputStream(new FileInputStream(candidate))
                            );
                        }
                    } catch (IOException e) {
                        Log.w(TAG, "Live asset read fallback for " + cleanPath, e);
                    }
                }

                // 2. Fallback to offline APK assets/www/
                try {
                    InputStream is = assets.open("www/" + cleanPath);
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers, is);
                } catch (IOException e) {
                    return null;
                }
            }
        };
    }

    /** Asynchronously checks GitHub Releases `latest/ota-manifest.json` (with raw fallback) for a newer web bundle. */
    public void checkForUpdate(@NonNull EventCallback callback) {
        if (!busy.compareAndSet(false, true)) {
            return;
        }
        executor.execute(() -> {
            try {
                emit(callback, new JSONObject().put("type", "checking"));
                String jsonStr = fetchManifestWithFallback();
                JSONObject manifest = new JSONObject(jsonStr);
                String remoteVersion = manifest.optString("version", "").trim();
                String zipUrl = manifest.optString("zipUrl", "").trim();

                if (remoteVersion.isEmpty() || zipUrl.isEmpty()) {
                    emit(callback, new JSONObject()
                            .put("type", "up_to_date")
                            .put("currentVersion", activeVersion));
                    return;
                }

                if (remoteVersion.equals(activeVersion)) {
                    emit(callback, new JSONObject()
                            .put("type", "up_to_date")
                            .put("currentVersion", activeVersion));
                } else {
                    emit(callback, new JSONObject()
                            .put("type", "available")
                            .put("currentVersion", activeVersion)
                            .put("manifest", manifest));
                }
            } catch (Exception e) {
                Log.w(TAG, "Live update check failed: " + e.getClass().getSimpleName() + ": " + e.getMessage());
                emitError(callback, describeNetworkError(e));
            } finally {
                busy.set(false);
            }
        });
    }

    @NonNull
    private String fetchManifestWithFallback() throws IOException {
        String bust = "?t=" + System.currentTimeMillis();
        IOException primaryErr;
        try {
            return fetchTextWithRedirects(MANIFEST_URL + bust, true);
        } catch (IOException e) {
            primaryErr = e;
            Log.w(TAG, "Primary release manifest fetch failed (" + e.getMessage() + "), trying fallback...");
        }
        try {
            return fetchTextWithRedirects(FALLBACK_MANIFEST_URL + bust, true);
        } catch (IOException fallbackErr) {
            Log.w(TAG, "Fallback raw manifest fetch failed: " + fallbackErr.getMessage());
            throw primaryErr;
        }
    }

    @NonNull
    private static String describeNetworkError(@NonNull Exception e) {
        if (e instanceof UnknownHostException
                || e instanceof ConnectException
                || e instanceof NoRouteToHostException) {
            return "No internet connection — unable to reach GitHub.";
        }
        if (e instanceof SocketTimeoutException) {
            return "GitHub connection timed out — tap Check Updates to retry.";
        }
        String msg = e.getMessage() != null ? e.getMessage() : "";
        if (msg.contains("HTTP 404")) {
            return "No live update release is published on GitHub yet.";
        }
        if (!msg.isEmpty()) {
            return "Update check failed (" + msg + ")";
        }
        return "Unable to reach GitHub live updates — tap Check Updates to retry.";
    }

    /** Downloads, SHA-256 verifies, and atomically installs the live resource ZIP pack. */
    public void downloadAndInstall(
            @NonNull String zipUrl,
            @NonNull String targetVersion,
            @NonNull String expectedSha256,
            @NonNull EventCallback callback
    ) {
        if (!busy.compareAndSet(false, true)) {
            return;
        }
        executor.execute(() -> {
            File tmpZip = new File(appContext.getCacheDir(), "cue_live_update.zip");
            try {
                if (!zipUrl.startsWith("https://")) {
                    throw new IOException("Only HTTPS live resource URLs are allowed.");
                }

                // 1. Stream download with throttled live progress updates
                HttpURLConnection conn = openConnectionWithRedirects(zipUrl);
                long totalBytes = conn.getContentLengthLong();
                long downloaded = 0;
                long lastReportMs = 0;

                MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(tmpZip)) {
                    byte[] buf = new byte[16_384];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        sha256.update(buf, 0, read);
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        if (now - lastReportMs >= 70) {
                            lastReportMs = now;
                            int pct = totalBytes > 0
                                    ? (int) Math.min(92, (downloaded * 92L) / totalBytes)
                                    : 45;
                            emitProgress(callback, pct, downloaded, Math.max(totalBytes, downloaded), "downloading");
                        }
                    }
                } finally {
                    conn.disconnect();
                }

                // 2. Verify SHA-256 checksum
                emitProgress(callback, 94, downloaded, Math.max(totalBytes, downloaded), "verifying");
                String actualHex = toHex(sha256.digest());
                if (!expectedSha256.trim().isEmpty()
                        && !expectedSha256.trim().equalsIgnoreCase(actualHex)) {
                    throw new IOException("Checksum mismatch — download corrupted, please retry.");
                }

                // 3. Safely extract ZIP to staging directory with Zip-Slip protection
                emitProgress(callback, 96, downloaded, Math.max(totalBytes, downloaded), "extracting");
                deleteRecursive(stagingDir);
                if (!stagingDir.mkdirs()) {
                    throw new IOException("Failed to create staging directory.");
                }
                String stagingCanon = stagingDir.getCanonicalPath() + File.separator;
                int extractedCount = 0;

                try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(tmpZip)))) {
                    ZipEntry entry;
                    byte[] buf = new byte[16_384];
                    while ((entry = zis.getNextEntry()) != null) {
                        String entryName = entry.getName().replace('\\', '/');
                        File outFile = new File(stagingDir, entryName);
                        String outCanon = outFile.getCanonicalPath();
                        if (!outCanon.startsWith(stagingCanon)) {
                            throw new IOException("Blocked unsafe ZIP path: " + entryName);
                        }
                        if (entry.isDirectory()) {
                            //noinspection ResultOfMethodCallIgnored
                            outFile.mkdirs();
                        } else {
                            File parent = outFile.getParentFile();
                            if (parent != null && !parent.exists()) {
                                //noinspection ResultOfMethodCallIgnored
                                parent.mkdirs();
                            }
                            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                int len;
                                while ((len = zis.read(buf)) != -1) {
                                    fos.write(buf, 0, len);
                                }
                            }
                            extractedCount++;
                        }
                        zis.closeEntry();
                    }
                }

                if (extractedCount == 0 || !new File(stagingDir, "index.html").isFile()) {
                    throw new IOException("Live resource pack is missing index.html.");
                }

                // 4. Atomic directory swap: live_www -> backup -> staging -> live_www
                deleteRecursive(backupDir);
                if (liveWwwDir.exists() && !liveWwwDir.renameTo(backupDir)) {
                    deleteRecursive(liveWwwDir);
                }
                if (!stagingDir.renameTo(liveWwwDir)) {
                    if (backupDir.exists()) {
                        // Roll back cleanly if rename failed
                        //noinspection ResultOfMethodCallIgnored
                        backupDir.renameTo(liveWwwDir);
                    }
                    throw new IOException("Failed to activate downloaded resources.");
                }
                deleteRecursive(backupDir);

                JSONObject meta = new JSONObject();
                meta.put("version", targetVersion);
                meta.put("bundledAtInstall", bundledVersion);
                meta.put("installedAt", System.currentTimeMillis());
                try (FileOutputStream fos = new FileOutputStream(metaFile)) {
                    fos.write(meta.toString().getBytes(StandardCharsets.UTF_8));
                }

                activeVersion = targetVersion;
                emit(callback, new JSONObject()
                        .put("type", "ready")
                        .put("version", targetVersion));
            } catch (Exception e) {
                Log.e(TAG, "Live resource download failed", e);
                deleteRecursive(stagingDir);
                emitError(callback, e.getMessage() != null ? e.getMessage() : "Live download failed.");
            } finally {
                //noinspection ResultOfMethodCallIgnored
                tmpZip.delete();
                busy.set(false);
            }
        });
    }

    public void shutdown() {
        executor.shutdownNow();
    }

    private HttpURLConnection openConnectionWithRedirects(@NonNull String urlStr) throws IOException {
        return openConnectionWithRedirects(urlStr, false);
    }

    private HttpURLConnection openConnectionWithRedirects(@NonNull String urlStr, boolean noCache) throws IOException {
        String current = urlStr;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "CueElite-Android/1.0");
            conn.setRequestProperty("Accept", "*/*");
            if (noCache && hop == 0) {
                conn.setRequestProperty("Cache-Control", "no-cache, no-store");
                conn.setRequestProperty("Pragma", "no-cache");
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirect without Location header");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new IOException("HTTP " + code + " fetching live update");
            }
            return conn;
        }
        throw new IOException("Too many redirects");
    }

    private String fetchTextWithRedirects(@NonNull String urlStr, boolean noCache) throws IOException {
        HttpURLConnection conn = openConnectionWithRedirects(urlStr, noCache);
        try (InputStream is = new BufferedInputStream(conn.getInputStream())) {
            return readStreamText(is);
        } finally {
            conn.disconnect();
        }
    }

    private static void emit(@NonNull EventCallback cb, @NonNull JSONObject payload) {
        cb.onEventJson(payload.toString());
    }

    private static void emitProgress(
            @NonNull EventCallback cb,
            int pct,
            long downloaded,
            long total,
            @NonNull String stage
    ) {
        try {
            emit(cb, new JSONObject()
                    .put("type", "progress")
                    .put("percent", pct)
                    .put("downloadedBytes", downloaded)
                    .put("totalBytes", total)
                    .put("stage", stage));
        } catch (Exception ignored) {
            // Safe no-op
        }
    }

    private static void emitError(@NonNull EventCallback cb, @NonNull String message) {
        try {
            emit(cb, new JSONObject()
                    .put("type", "error")
                    .put("message", message));
        } catch (Exception ignored) {
            // Safe no-op
        }
    }

    private static String readFileText(@NonNull File file) throws IOException {
        try (InputStream is = new BufferedInputStream(new FileInputStream(file))) {
            return readStreamText(is);
        }
    }

    private static String readStreamText(@NonNull InputStream is) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private static void deleteRecursive(@Nullable File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursive(child);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static String guessMimeType(@NonNull String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    private static boolean isTextMime(@NonNull String mime) {
        return mime.startsWith("text/")
                || "application/javascript".equals(mime)
                || "application/json".equals(mime)
                || "image/svg+xml".equals(mime);
    }
}
