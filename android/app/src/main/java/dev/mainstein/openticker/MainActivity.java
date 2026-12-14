// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
package dev.mainstein.openticker;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/**
 * The Open Ticker website in a hardened WebView. Only pages of the site itself load here;
 * every other link opens in the visitor's browser. The page keeps its data (settings, lists,
 * portfolio, encrypted keys) in this app's private storage, which is excluded from backups.
 */
public final class MainActivity extends Activity {
    static final String HOST = BuildConfig.SITE_HOST;
    static final String HOME = "https://" + HOST + "/";

    private WebView web;
    private View offline;
    private TextView offlineDetail;
    private AppBridge bridge;
    private SiteAssets site;
    private OnBackInvokedCallback backCallback;

    static boolean isOurs(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost()) && u.getPort() == -1;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.navy));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        offline = buildOffline();
        offline.setVisibility(View.GONE);
        root.addView(offline, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        // Android 15 and later draw apps edge to edge: keep the page clear of the system bars.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                l = i.left; t = i.top; r = i.right; b = i.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " OpenTickerApp/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

        site = new SiteAssets(getAssets());
        // The service worker's own requests (offline cache) are answered the same way.
        if (Build.VERSION.SDK_INT >= 24) {
            android.webkit.ServiceWorkerController.getInstance().setServiceWorkerClient(new android.webkit.ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                    return site.intercept(req);
                }
            });
        }
        bridge = new AppBridge(this);
        web.addJavascriptInterface(bridge, "OpenTickerApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return site.intercept(req);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (isOurs(u)) return false;
                openOutside(u);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                bridge.setAllowed(isOurs(Uri.parse(url)));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                bridge.setAllowed(isOurs(Uri.parse(url)));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                // The error code helps tell a lost connection from a blocked address.
                offlineDetail.setText(String.valueOf(err.getDescription()));
                offline.setVisibility(View.VISIBLE);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page's renderer stopped (crash or memory pressure): start over cleanly.
                recreate();
                return true;
            }
        });

        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = () -> {
                if (web.canGoBack()) web.goBack(); else finish();
            };
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }

        if (state == null || web.restoreState(state) == null) web.loadUrl(startUrl(getIntent()));
    }

    private static String startUrl(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (!isOurs(data)) return HOME;
        // Instrument links (/s/AAPL, /c/bitcoin, /m/gold) open the same page inside the app.
        String path = data.getPath();
        if (path != null && path.matches("/[scm]/[^/]+")) return HOME + "#" + path;
        return data.toString();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (isOurs(intent.getData())) web.loadUrl(startUrl(intent));
    }

    private void openOutside(Uri u) {
        String scheme = u.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme) && !"mailto".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
            // No app can open it.
        }
    }

    private View buildOffline() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(getColor(R.color.bg));
        int pad = (int) (32 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this);
        title.setText(R.string.offline_title);
        title.setTextSize(20);
        title.setTextColor(getColor(R.color.ink));
        title.setGravity(Gravity.CENTER);
        TextView text = new TextView(this);
        text.setText(R.string.offline_text);
        text.setTextSize(15);
        text.setTextColor(getColor(R.color.ink));
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, pad / 3, 0, pad / 2);
        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setTextColor(Color.WHITE);
        retry.setBackgroundColor(getColor(R.color.navy));
        retry.setOnClickListener(v -> {
            offline.setVisibility(View.GONE);
            web.reload();
        });
        Button browser = new Button(this);
        browser.setText(R.string.open_browser);
        browser.setTextColor(getColor(R.color.ink));
        browser.setBackgroundColor(Color.TRANSPARENT);
        browser.setOnClickListener(v -> {
            String url = web.getUrl();
            Uri u = Uri.parse(url != null && isOurs(Uri.parse(url)) ? url : HOME);
            // Send it to the browser itself, or Android would hand the link back to this app.
            Intent view = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE);
            view.setSelector(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER));
            try {
                startActivity(view);
            } catch (ActivityNotFoundException ignored) {
                // No browser installed.
            }
        });
        offlineDetail = new TextView(this);
        offlineDetail.setTextSize(12);
        offlineDetail.setTextColor(getColor(R.color.ink));
        offlineDetail.setAlpha(0.6f);
        offlineDetail.setGravity(Gravity.CENTER);
        offlineDetail.setPadding(0, pad / 2, 0, 0);
        box.addView(title);
        box.addView(text);
        box.addView(retry);
        box.addView(browser);
        box.addView(offlineDetail);
        return box;
    }

    @Override
    public boolean onKeyDown(int keyCode, android.view.KeyEvent event) {
        // Android 12 and earlier; later versions use the callback registered in onCreate.
        if (keyCode == android.view.KeyEvent.KEYCODE_BACK && Build.VERSION.SDK_INT < 33 && web != null && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        }
        if (web != null) {
            web.removeJavascriptInterface("OpenTickerApp");
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
