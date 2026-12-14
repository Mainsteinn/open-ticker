// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
package dev.mainstein.openticker;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

/**
 * Opens the site full screen in the phone's own browser engine (a Trusted Web Activity).
 * The browser verifies the site's /.well-known/assetlinks.json against this app's signing key
 * before it hides its address bar. Without a suitable browser, the app's web view is used.
 */
public final class LauncherActivity extends Activity {
    private static final long BIND_TIMEOUT_MS = 4000;

    private CustomTabsServiceConnection connection;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean done;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri target = startUri(getIntent());
        String browser = CustomTabsClient.getPackageName(this, null);
        if (browser == null) {
            fallback(target);
            return;
        }
        connection = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                if (done) return;
                client.warmup(0);
                CustomTabsSession session = client.newSession(null);
                if (session == null) {
                    fallback(target);
                    return;
                }
                int navy = getColor(R.color.navy);
                CustomTabColorSchemeParams colors = new CustomTabColorSchemeParams.Builder()
                        .setToolbarColor(navy)
                        .setNavigationBarColor(navy)
                        .build();
                try {
                    new TrustedWebActivityIntentBuilder(target)
                            .setDefaultColorSchemeParams(colors)
                            .build(session)
                            .launchTrustedWebActivity(LauncherActivity.this);
                    finishOnce();
                } catch (RuntimeException e) {
                    fallback(target);
                }
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                // The browser went away; a new start will connect again.
            }
        };
        boolean bound;
        try {
            bound = CustomTabsClient.bindCustomTabsService(this, browser, connection);
        } catch (SecurityException e) {
            bound = false;
        }
        if (!bound) {
            connection = null;
            fallback(target);
            return;
        }
        // A browser that never answers must not leave an empty screen.
        handler.postDelayed(() -> fallback(target), BIND_TIMEOUT_MS);
    }

    private static Uri startUri(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        return MainActivity.isOurs(data) ? data : Uri.parse(MainActivity.HOME);
    }

    private void fallback(Uri target) {
        if (done) return;
        startActivity(new Intent(this, MainActivity.class).setData(target));
        finishOnce();
    }

    private void finishOnce() {
        done = true;
        handler.removeCallbacksAndMessages(null);
        finish();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (connection != null) {
            try {
                unbindService(connection);
            } catch (IllegalArgumentException ignored) {
                // Already unbound.
            }
            connection = null;
        }
        super.onDestroy();
    }
}
