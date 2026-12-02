package com.cueelite.billiards;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

/**
 * Hardware-accelerated fullscreen landscape WebGL2 host Activity for CUE: ELITE.
 * Serves the game under `https://appassets.androidplatform.net/www/index.html` using
 * LiveResourceUpdater (downloaded OTA bundle -> offline APK assets fallback).
 */
public class MainActivity extends AppCompatActivity {
    private static final String ENTRY_URL = "https://appassets.androidplatform.net/www/index.html";

    private WebView webView;
    private LiveResourceUpdater updater;
    private long lastBackPressMs = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        applyImmersiveFullscreen();

        updater = new LiveResourceUpdater(this);

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/www/", updater.createAssetPathHandler())
                .build();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0C0E"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    @NonNull WebView view,
                    @NonNull WebResourceRequest request
            ) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    @NonNull WebView view,
                    @NonNull WebResourceRequest request
            ) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if ("appassets.androidplatform.net".equals(host)) {
                    return false;
                }
                // External links (such as direct APK download on GitHub) open in system browser
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // Ignore when no browser handler exists
                }
                return true;
            }
        });

        webView.addJavascriptInterface(new NativeBridge(), "CueEliteNative");
        setContentView(webView);
        webView.loadUrl(ENTRY_URL);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 1800L) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press back again to exit CUE: ELITE", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (updater != null) {
            updater.shutdown();
        }
        if (webView != null) {
            webView.removeJavascriptInterface("CueEliteNative");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private void applyImmersiveFullscreen() {
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }

    private void dispatchLiveUpdateEvent(@NonNull String eventJson) {
        runOnUiThread(() -> {
            if (webView == null) return;
            String quoted = JSONObject.quote(eventJson);
            webView.evaluateJavascript(
                    "window.__cueLiveUpdateEvent && window.__cueLiveUpdateEvent(" + quoted + ");",
                    null
            );
        });
    }

    public final class NativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public String getInstalledVersion() {
            return updater.getActiveVersion();
        }

        @JavascriptInterface
        public String getBundledVersion() {
            return updater.getBundledVersion();
        }

        @JavascriptInterface
        public void checkForLiveUpdate() {
            updater.checkForUpdate(MainActivity.this::dispatchLiveUpdateEvent);
        }

        @JavascriptInterface
        public void startLiveDownload(String zipUrl, String targetVersion, String expectedSha256) {
            updater.downloadAndInstall(
                    zipUrl != null ? zipUrl : "",
                    targetVersion != null ? targetVersion : "",
                    expectedSha256 != null ? expectedSha256 : "",
                    MainActivity.this::dispatchLiveUpdateEvent
            );
        }

        @JavascriptInterface
        public void applyAndReload() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.clearCache(true);
                    webView.loadUrl(ENTRY_URL);
                }
            });
        }

        @JavascriptInterface
        public void openApkDownload(String apkUrl) {
            if (apkUrl == null || !apkUrl.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl)));
                } catch (Exception ignored) {
                    // Safe fallback
                }
            });
        }
    }
}
