# Keep @JavascriptInterface bridge methods intact if R8/ProGuard minification is enabled
-keepclassmembers class com.cueelite.billiards.MainActivity$NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
