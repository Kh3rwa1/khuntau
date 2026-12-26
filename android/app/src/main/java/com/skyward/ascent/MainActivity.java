package com.skyward.ascent;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Sohrai, packed. The WebView opens the game's real address, but every file of the game that is inside the APK
 * (assets/www, a copy of public/) is answered from the APK instead of the network. So the game starts with no
 * connection, and because the address is the real one, the leaderboard, rooms and voice (/api, /ws, /turn) work
 * unchanged whenever there is a connection.
 */
public class MainActivity extends Activity {
    static final String HOST = "khuntau.dulalkisku0.workers.dev";
    static final String START = "https://" + HOST + "/?src=app";
    boolean testRun; // a debug build started by CI's emulator test
    static final String TAG = "SohraiJS";
    static final int MIC = 7, NOTES = 8;

    WebView web;
    View splash;
    PermissionRequest pendingMic;
    long startedAt;
    Ota ota;
    boolean gameUp;
    final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // The picture runs under the camera hole. Android 15+ does that by itself for an app that targets it; the page keeps its
        // buttons clear with env(safe-area-inset-*). Android 9 and 10 have only SHORT_EDGES for this, which Play reports as
        // deprecated (26 Dec), so there a plain bar stays beside the hole.
        if (Build.VERSION.SDK_INT >= 30 && Build.VERSION.SDK_INT < 35) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            getWindow().setAttributes(lp);
        }
        startedAt = SystemClock.elapsedRealtime();
        // Over-the-air updates: use the newest complete set of game files this phone holds (see Ota).
        String from = "https://" + HOST;
        String alt = getIntent() == null ? null : getIntent().getStringExtra("ota"); // debug builds: CI's emulator test serves an update itself
        // A debug build is only ever started by the emulator test, never by a player: it must not be counted. (Until 22 Dec only the update
        // step said so; the first, offline start queued its steps and sent them as a 'new player' when the network came back, once per build.)
        testRun = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (alt != null && testRun) from = alt;
        ota = new Ota(this, from);
        ota.start(appVersion());
        setVolumeControlStream(AudioManager.STREAM_MUSIC); // the volume keys turn the game up and down, not the ringer
        web = new WebView(this);
        web.setBackgroundColor(0xFF2A140C);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true); // no text-selection bubble when a thumb rests on the screen
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        // The splash art covers the page until the game says it is ready (or 25 s pass), then fades.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF2A140C);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        FrameLayout cover = new FrameLayout(this);
        cover.setBackgroundColor(0xFF2A140C);
        cover.setClickable(true);
        ImageView art = new ImageView(this);
        art.setImageResource(R.drawable.splash_art);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        cover.addView(art, new FrameLayout.LayoutParams(-1, -1));
        ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setIndeterminate(true);
        float dp = getResources().getDisplayMetrics().density;
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams((int) (160 * dp), (int) (4 * dp), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        bp.bottomMargin = (int) (56 * dp);
        cover.addView(bar, bp);
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
        splash = cover;
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) Back33.hook(this);
        immersive();
        ui.postDelayed(() -> { if (!gameUp) ota.report(false); hideSplash(); }, 25000);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SohraiApp/1");

        web.addJavascriptInterface(new Bridge(), "SohraiApp");
        web.setWebViewClient(new Client());
        // The website's offline cache (its service worker) must not run inside the app: it would fetch pages from the
        // network behind the app's back and keep its own stale copies. Its script is refused (/sw.js answers 404), and
        // whatever a worker left over from an older build asks for is answered from the phone like any page request.
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return intercept(request);
            }
        });
        web.setWebChromeClient(new Chrome());

        ota.check();
        if (state != null && web.restoreState(state) != null) return;
        Uri link = getIntent() == null ? null : getIntent().getData();
        // CI's emulator is not a player: its launches were counted as visits on the live site (two of four opens on 12 Dec). `&test` tells the page to count nothing
        String at = link != null && HOST.equals(link.getHost()) ? link.toString() : START;
        web.loadUrl(testRun ? at + (at.contains("?") ? "&test" : "?test") : at);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri link = intent.getData();
        // the reminder was tapped while the game is still running: come forward, never restart a round
        if (link != null && HOST.equals(link.getHost()) && "rem".equals(link.getQueryParameter("src"))) { web.evaluateJavascript("window.__remOpen && __remOpen()", null); return; }
        if (link != null && HOST.equals(link.getHost())) web.loadUrl(link.toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) immersive();
    }

    @SuppressWarnings("deprecation")
    long appVersion() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    @SuppressWarnings("deprecation")
    String appName() {
        try { PackageInfo i = getPackageManager().getPackageInfo(getPackageName(), 0); return i.versionName + " (" + i.versionCode + ")"; } catch (Exception e) { return "?"; }
    }

    void hideSplash() {
        final View v = splash;
        if (v == null) return;
        splash = null;
        Log.i(TAG, "ready after " + (SystemClock.elapsedRealtime() - startedAt) + " ms");
        v.animate().alpha(0f).setDuration(350).withEndAction(() -> ((FrameLayout) v.getParent()).removeView(v)).start();
    }

    @SuppressWarnings("deprecation")
    void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            if (Build.VERSION.SDK_INT < 35) getWindow().setDecorFitsSystemWindows(false); // 15+: always edge to edge
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        web.destroy();
        super.onDestroy();
    }

    /** Back pauses (or resumes) the game; with nothing to close it puts the game in the background. Never loses a round. */
    void back() {
        web.evaluateJavascript("(function(){try{return window.__appBack&&window.__appBack()?1:0}catch(e){return 0}})()",
                r -> { if (!"1".equals(r)) moveTaskToBack(true); });
    }

    /** Android 12 and older (and any phone where the callback below is not used) still call this. */
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { back(); }

    /**
     * Android 13 and up hand the back gesture to a registered callback. An app that targets Android 16 (API 36, which
     * Google Play requires since 31 Aug 2026) no longer gets onBackPressed() at all on such phones: without this the
     * gesture would close the game in the middle of a round. Kept in a class of its own so that older phones never
     * load the android.window classes.
     */
    @android.annotation.TargetApi(33)
    static final class Back33 {
        static void hook(MainActivity a) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, a::back);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == NOTES) reminded();
        if (code != MIC || pendingMic == null) return;
        PermissionRequest r = pendingMic;
        pendingMic = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else r.deny();
    }

    /** What the page can ask the app to do. */
    /** Tells the page whether reminders can be shown now. */
    void reminded() {
        web.evaluateJavascript("window.__appRemind && __appRemind(" + Remind.allowed(this) + ")", null);
    }

    class Bridge {
        /** The evening reminder (Remind): ask once for permission (Android 13+), answer through __appRemind(true|false). */
        @JavascriptInterface
        public void remind() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !Remind.allowed(MainActivity.this)) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, NOTES);
                else reminded();
            });
        }

        @JavascriptInterface
        public boolean remindOn() { return Remind.allowed(MainActivity.this); }

        /** What waits on the coming evenings; "[]" turns the reminder off. */
        @JavascriptInterface
        public void remindPlan(String json) {
            Remind.plan(MainActivity.this, json);
            // CI only: the plan's first line, 20 seconds from now
            if (testRun && getIntent() != null && getIntent().hasExtra("remindtest")) try {
                org.json.JSONArray a = new org.json.JSONArray(json); a.getJSONObject(0).put("at", System.currentTimeMillis() + 20000);
                Remind.plan(MainActivity.this, a.toString()); Log.i(TAG, "reminder test " + a);
            } catch (Exception e) { Log.w(TAG, "reminder test: " + e); }
        }

        /** The page calls this when the Play button is live. */
        @JavascriptInterface
        public void ready() {
            Log.i(TAG, "bridge: ready"); // the emulator checks look for this line: the page reached the app through the bridge
            ui.post(() -> {
                if (!gameUp) { gameUp = true; ota.report(true); }
                hideSplash();
                // CI only: press the home screen's own 'Turn on', as a player would (a fresh install has the reminder off)
                if (testRun && getIntent() != null && getIntent().hasExtra("remindtest"))
                    ui.postDelayed(() -> web.evaluateJavascript("(function(){var b=document.getElementById('remindBtn');console.log('reminder row '+(b.hidden?'hidden':'shown'));b.click()})()", null), 20000);
            });
        }

        /** Which app build and which game files are running, for the Credits line. */
        @JavascriptInterface
        public String info() {
            return appName() + ", game " + ota.version();
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                startActivity(Intent.createChooser(i, "Share"));
            });
        }
    }

    class Chrome extends WebChromeClient {
        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            Log.i(TAG, m.messageLevel() + " " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }

        /** Voice chat: the page asks for the microphone, Android asks the player once. */
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean audio = false;
            for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
            Uri from = request.getOrigin();
            if (!audio || from == null || !HOST.equals(from.getHost())) { request.deny(); return; }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                if (pendingMic != null) pendingMic.deny();
                pendingMic = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
            }
        }
    }

    class Client extends WebViewClient {
        /** Anything that is not the game (a WhatsApp share link, a credit link) opens outside the app. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { Log.w(TAG, "no app for " + u); }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            Log.w(TAG, "load error " + error.getErrorCode() + " " + error.getDescription() + " for " + request.getUrl());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return intercept(request);
        }
    }

    /** Answers a request for a game file from the phone (downloaded update first, then the APK); null = use the network. */
    WebResourceResponse intercept(WebResourceRequest request) {
        {
            Uri u = request.getUrl();
            if (!HOST.equals(u.getHost()) || !"GET".equalsIgnoreCase(request.getMethod())) return null;
            String path = u.getPath();
            if (path == null || path.isEmpty() || path.equals("/")) path = "/index.html";
            if (path.startsWith("/api/") || path.startsWith("/ws/") || path.equals("/turn") || path.contains("..")) return null;
            // The files are already here, so the browser's own offline cache would only store them twice.
            if (path.equals("/sw.js")) return reply("text/plain", "utf-8", 404, "Not Found", new ByteArrayInputStream(new byte[0]), null);
            String asset = "www" + path;
            String range = request.getRequestHeaders() == null ? null : request.getRequestHeaders().get("Range");
            // a newer copy downloaded over the air wins over the packed one
            String rel = path.substring(1);
            File up = ota.file(rel);
            if (up == null && rel.lastIndexOf('.') <= rel.lastIndexOf('/')) { rel = rel + ".html"; up = ota.file(rel); }
            if (up != null && up.isFile()) {
                try { return fromFile(up, rel, range); } catch (Exception e) { Log.w(TAG, "ota: could not read " + rel + ": " + e); }
            }
            try {
                return reply(mime(asset), charset(asset), 200, "OK", open(asset), null);
            } catch (IOException e) {
                return null; // not packed: let the network answer
            }
        }
    }

    WebResourceResponse fromFile(File f, String name, String range) throws IOException {
        // No range handling here or for packed files: the WebView seeks inside the full stream itself when the page asks
        // for a piece of a file (music). Answering with a piece made it skip twice and the music failed to load.
        long total = f.length();
        if (total <= (4 << 20)) { // code and pages: read whole, so a half-read file can never reach the page
            byte[] all = new byte[(int) total];
            try (FileInputStream in = new FileInputStream(f)) {
                int off = 0;
                while (off < all.length) {
                    int n = in.read(all, off, all.length - off);
                    if (n < 0) throw new IOException("short read of " + name);
                    off += n;
                }
            }
            if (name.endsWith(".html")) Log.i(TAG, "ota: serving " + name + " (" + total / 1024 + " KB) from the downloaded files");
            return reply(mime(name), charset(name), 200, "OK", new ByteArrayInputStream(all), null);
        }
        return reply(mime(name), charset(name), 200, "OK", new FileInputStream(f), null);
    }

    InputStream open(String asset) throws IOException {
        try {
            return getAssets().open(asset);
        } catch (IOException e) {
            if (asset.lastIndexOf('.') > asset.lastIndexOf('/')) throw e;
            return getAssets().open(asset + ".html"); // /privacy -> privacy.html, as the site does
        }
    }

    static WebResourceResponse reply(String mime, String enc, int status, String reason, InputStream body, Map<String, String> extra) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        h.put("Access-Control-Allow-Origin", "*");
        if (extra != null) h.putAll(extra);
        return new WebResourceResponse(mime, enc, status, reason, h, body);
    }

    static String charset(String p) {
        String m = mime(p);
        return m.startsWith("text/") || m.contains("json") || m.contains("javascript") || m.contains("xml") ? "utf-8" : null;
    }

    static String mime(String p) {
        int dot = p.lastIndexOf('.');
        String e = dot < 0 || dot < p.lastIndexOf('/') ? "html" : p.substring(dot + 1).toLowerCase();
        switch (e) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "mp3": return "audio/mpeg";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "wasm": return "application/wasm";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }
}
