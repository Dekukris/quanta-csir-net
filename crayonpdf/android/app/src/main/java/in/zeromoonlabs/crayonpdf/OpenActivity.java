package in.zeromoonlabs.crayonpdf;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * CrayonPDF itself: the site, carried inside the app and shown by the phone's web view. The app has no internet
 * permission, so nothing opened in it can be sent anywhere. Bridge does what a web page can't do by itself.
 */
public class OpenActivity extends Activity {
    /** Only a name: every request for it is answered from the app's own files. */
    private static final String HOST = "crayonpdf.zeromoonlabs.in";
    private static final String HOME = "https://" + HOST + "/";
    private static final int CHOOSE = 1, CAMERA = 2;
    static final int SAVE_AS = 3;

    WebView web;
    private Bridge bridge;
    private FrameLayout root;
    private View fullScreen;
    private WebChromeClient.CustomViewCallback leaveFullScreen;
    private ValueCallback<Uri[]> chosen;
    private PermissionRequest camera;
    private final List<Uri> incoming = Collections.synchronizedList(new ArrayList<>());

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        root = new FrameLayout(this);
        setContentView(root);
        boolean dark = (getResources().getConfiguration().uiMode & 0x30) == 0x20;
        setBars(dark);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, all) -> {
            Insets i = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        // Coming back after Android closed the app in the background: the page has its files saved, so don't add them again.
        if (saved == null) incoming.addAll(filesIn(getIntent()));
        bridge = new Bridge(this);
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // The web view is missing, turned off, or being updated right now.
            Toast.makeText(this, R.string.no_web_view, Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false); // the camera's picture
        settings.setTextZoom(100); // larger text would no longer lie on top of the page it belongs to
        web.addJavascriptInterface(bridge, "CrayonApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        String last = saved == null ? null : saved.getString("page");
        web.loadUrl(last != null && last.startsWith(HOME) ? last : HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) out.putString("page", web.getUrl());
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeAllViews();
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** The bars above and below take the colour of the page. */
    void setBars(boolean dark) {
        root.setBackgroundColor(getColor(dark ? R.color.bar_dark : R.color.bar_light));
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), root);
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            // Before Android 8 the buttons are always white, so they need something dark behind them.
            getWindow().setNavigationBarColor(Build.VERSION.SDK_INT < 26 ? Color.BLACK : Color.TRANSPARENT);
        }
    }

    // ---- Back ----

    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation") // newer ones use the callback in onCreate
    public void onBackPressed() { // Android 12 and older
        goBack();
    }

    private void goBack() {
        if (web == null) {
            finish();
            return;
        }
        // The page closes an open window or leaves full screen first.
        web.evaluateJavascript("!!(window.crayonBack && window.crayonBack())", handled -> {
            if ("true".equals(handled) || web == null) return;
            if (web.canGoBack()) web.goBack();
            else leave();
        });
    }

    /** The app itself stays in the background, so a job that's running can finish. */
    protected void leave() {
        moveTaskToBack(true);
    }

    // ---- Files from other apps ----

    @SuppressWarnings("deprecation")
    private static List<Uri> filesIn(Intent intent) {
        Set<Uri> files = new LinkedHashSet<>();
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            files.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ClipData clip = intent.getClipData();
            for (int i = 0; clip != null && i < clip.getItemCount(); i++) files.add(clip.getItemAt(i).getUri());
            Object extra = intent.getExtras() == null ? null : intent.getExtras().get(Intent.EXTRA_STREAM);
            if (extra instanceof Uri) files.add((Uri) extra);
            if (extra instanceof List) for (Object one : (List<?>) extra) if (one instanceof Uri) files.add((Uri) one);
        }
        List<Uri> readable = new ArrayList<>();
        for (Uri file : files) if (file != null && "content".equals(file.getScheme())) readable.add(file);
        return readable;
    }

    /** What the page fetches from _in/0, _in/1 and so on. */
    String describeIncoming() {
        JSONArray all = new JSONArray();
        synchronized (incoming) {
            for (Uri file : incoming) {
                String name = null, type = null;
                try {
                    type = getContentResolver().getType(file);
                    try (Cursor c = getContentResolver().query(file, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                        if (c != null && c.moveToFirst()) name = c.getString(0);
                    }
                } catch (RuntimeException e) {
                    // Some apps answer with an error. The file itself may still be readable.
                }
                if (type == null || type.contains("*") || type.equals("application/octet-stream")) {
                    String sent = getIntent().getType();
                    type = sent == null || sent.contains("*") ? "" : sent;
                }
                if (name == null || name.isEmpty()) name = "file";
                String ending = MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                if (!name.contains(".") && ending != null) name += "." + ending;
                try {
                    all.put(new JSONObject().put("name", name).put("type", type));
                } catch (JSONException e) {
                    throw new IllegalStateException(e);
                }
            }
        }
        return all.toString();
    }

    void forgetIncoming() {
        incoming.clear();
    }

    // ---- The page ----

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath() == null ? "" : url.getPath().replaceFirst("^/+", "");
            if (!HOST.equals(url.getHost()) || path.contains("..")) return missing();
            try {
                if (path.startsWith("_in/")) {
                    try {
                        return answer("application/octet-stream", Objects.requireNonNull(getContentResolver().openInputStream(incoming.get(Integer.parseInt(path.substring(4))))));
                    } catch (IOException | RuntimeException e) { // The other app deleted it, or took its permission back.
                        runOnUiThread(() -> Toast.makeText(OpenActivity.this, R.string.not_opened, Toast.LENGTH_LONG).show());
                        return missing();
                    }
                }
                if (path.isEmpty()) path = "index.html";
                return answer(typeOf(path), getAssets().open("site/" + path));
            } catch (IOException e) { // not one of the app's files
                return missing();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost()) && "https".equals(url.getScheme())) return false;
            openOutside(url);
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Out of memory, most likely. Without this, Android would close every window of the app.
            if (view == web) {
                root.removeAllViews();
                web = null;
                view.destroy();
                Toast.makeText(OpenActivity.this, R.string.restarted, Toast.LENGTH_LONG).show();
                finish();
            }
            return true;
        }
    }

    private static WebResourceResponse answer(String type, InputStream body) {
        boolean text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("svg+xml");
        return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", Map.of("X-Content-Type-Options", "nosniff", "Referrer-Policy", "no-referrer"), body);
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String typeOf(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript"; // a script with any other type is refused
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "wasm": return "application/wasm";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    /** Links in a PDF, and the site's own links to other sites, open in the phone's browser. */
    void openOutside(Uri url) {
        String scheme = String.valueOf(url.getScheme());
        if (!List.of("http", "https", "mailto", "tel").contains(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.nothing_opens, Toast.LENGTH_LONG).show();
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
            if (chosen != null) chosen.onReceiveValue(null);
            chosen = result;
            Set<String> types = new LinkedHashSet<>();
            for (String kind : params.getAcceptTypes()) {
                String type = kind.startsWith(".") ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(kind.substring(1)) : kind;
                if (type != null && type.contains("/")) types.add(type);
            }
            Intent choose = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(types.size() == 1 ? types.iterator().next() : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            if (types.size() > 1) choose.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
            try {
                startActivityForResult(choose, CHOOSE);
            } catch (ActivityNotFoundException e) {
                Toast.makeText(OpenActivity.this, R.string.nothing_opens, Toast.LENGTH_LONG).show();
                chosen.onReceiveValue(null);
                chosen = null;
            }
            return true;
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!List.of(request.getResources()).equals(List.of(PermissionRequest.RESOURCE_VIDEO_CAPTURE))) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                request.grant(request.getResources());
            } else {
                camera = request;
                requestPermissions(new String[] {Manifest.permission.CAMERA}, CAMERA);
            }
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullScreen != null) {
                callback.onCustomViewHidden();
                return;
            }
            fullScreen = view;
            leaveFullScreen = callback;
            root.addView(view, new FrameLayout.LayoutParams(-1, -1));
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), root);
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
        }

        @Override
        public void onHideCustomView() {
            if (fullScreen == null) return;
            ((ViewGroup) fullScreen.getParent()).removeView(fullScreen);
            fullScreen = null;
            leaveFullScreen.onCustomViewHidden();
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            WindowCompat.getInsetsController(getWindow(), root).show(WindowInsetsCompat.Type.systemBars());
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedTitle(WebView view, String title) {
            setTaskDescription(new ActivityManager.TaskDescription(title)); // for the list of recent apps
        }
    }

    // ---- Answers from other screens ----

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == SAVE_AS) bridge.saveTo(result == RESULT_OK && data != null ? data.getData() : null);
        if (request != CHOOSE || chosen == null) return;
        List<Uri> files = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            for (int i = 0; clip != null && i < clip.getItemCount(); i++) files.add(clip.getItemAt(i).getUri());
            if (files.isEmpty() && data.getData() != null) files.add(data.getData());
        }
        chosen.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        chosen = null;
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] answers) {
        super.onRequestPermissionsResult(request, names, answers);
        if (request != CAMERA || camera == null) return;
        if (answers.length > 0 && answers[0] == PackageManager.PERMISSION_GRANTED) camera.grant(camera.getResources());
        else camera.deny();
        camera = null;
    }
}
