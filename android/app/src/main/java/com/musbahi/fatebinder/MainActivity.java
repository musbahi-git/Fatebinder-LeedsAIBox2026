package com.musbahi.fatebinder;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.util.Collections;

/**
 * One full screen around the same game the browser plays. The game's files come
 * from inside the app; the caves, and the model that reads answers, are on the
 * game server.
 */
public final class MainActivity extends Activity {
    private static final String INSIDE = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String HOME = "https://" + INSIDE + "/game/index.html";
    /** Where the rules and privacy pages are kept up to date. */
    private static final String SITE = "https://fatebinder-2066.onrender.com";
    private static final String SERVER = "wss://fatebinder-2066-server.onrender.com";
    /** The first version that reads the page's import map. */
    private static final int OLDEST_WEB_VIEW = 89;

    /** Nothing but the game's own files runs here, and it talks to one place. */
    private static final String POLICY = String.join("; ",
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "connect-src 'self' blob: data: " + SERVER);

    private FrameLayout frame;
    private WebView web;
    private PhoneVoice voice;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (webViewVersion() < OLDEST_WEB_VIEW) { askForUpdate(); return; }

        frame = new FrameLayout(this);
        setContentView(frame);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fillScreen();

        voice = new PhoneVoice(this, (id, spoken) -> runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.fatebinderSpoken?.(" + id + "," + spoken + ")", null);
        }));
        openGame();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::stepBack);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void openGame() {
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.cave));
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> !(v instanceof WebView w
            && w.getHitTestResult().getType() == WebView.HitTestResult.EDIT_TEXT_TYPE));

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportZoom(false);
        // The game sizes itself to the screen; a large system font would push
        // its panels off the edge of a phone on its side.
        settings.setTextZoom(Math.min(settings.getTextZoom(), 115));

        web.addJavascriptInterface(voice, "FatebinderVoice");
        web.setWebViewClient(new Keeper());
        frame.addView(web, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(HOME);
    }

    private final class Keeper extends WebViewClient {
        private final WebViewAssetLoader files = new WebViewAssetLoader.Builder()
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(MainActivity.this))
            .build();

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            WebResourceResponse response = files.shouldInterceptRequest(request.getUrl());
            if (response != null) response.setResponseHeaders(Collections.singletonMap("Content-Security-Policy", POLICY));
            return response;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOME.equals(url.toString())) return false;
            // The game never leaves this page. Its own other pages open as they
            // are on the website, and so does everything else.
            if (INSIDE.equals(url.getHost())) url = Uri.parse(SITE + "/" + url.getLastPathSegment());
            if ("https".equals(url.getScheme())) openOutside(url);
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Short of memory, Android takes the page and leaves the app. Put a
            // new one in its place rather than going down with it.
            if (view == web) {
                frame.removeView(web);
                web.destroy();
                openGame();
            }
            return true;
        }
    }

    private void openOutside(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException nobody) {
            // A device with no browser. There is nothing to open it with.
        }
    }

    private void stepBack() {
        if (web == null) { moveTaskToBack(true); return; }
        web.evaluateJavascript("window.fatebinderBack ? window.fatebinderBack() : false", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        stepBack();
    }

    private void fillScreen() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams look = getWindow().getAttributes();
            look.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(look);
        }
        hideBars();
        // Make room for the keyboard here, and do not tell the page about it as
        // well, or newer web views would make room twice.
        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, insets) -> {
            view.setPadding(0, 0, 0, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom);
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE).build();
        });
    }

    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && frame != null) hideBars();
    }

    @Override
    protected void onPause() {
        if (web != null) { voice.stop(); web.onPause(); }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { frame.removeView(web); web.destroy(); web = null; }
        if (voice != null) voice.close();
        super.onDestroy();
    }

    /** The web view's major version, or a passing one if it will not say. */
    private static int webViewVersion() {
        PackageInfo found = WebView.getCurrentWebViewPackage();
        if (found == null || found.versionName == null) return OLDEST_WEB_VIEW;
        try {
            return Integer.parseInt(found.versionName.split("\\.")[0]);
        } catch (NumberFormatException odd) {
            return OLDEST_WEB_VIEW;
        }
    }

    private void askForUpdate() {
        PackageInfo found = WebView.getCurrentWebViewPackage();
        String name = found == null ? "com.google.android.webview" : found.packageName;
        new AlertDialog.Builder(this)
            .setMessage(R.string.old_web_view)
            .setPositiveButton(R.string.update, (dialog, which) ->
                openOutside(Uri.parse("https://play.google.com/store/apps/details?id=" + name)))
            .setNegativeButton(R.string.close, null)
            .setOnDismissListener(dialog -> finish())
            .show();
    }
}
