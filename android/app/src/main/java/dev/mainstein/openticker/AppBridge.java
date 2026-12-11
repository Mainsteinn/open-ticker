// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
package dev.mainstein.openticker;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.regex.Pattern;

/**
 * The few things a web page cannot do inside an app: save a file, open the share sheet, and
 * give haptic feedback. Every call is refused unless the page shown is the site itself, and
 * every argument is checked; nothing here reads data or returns anything sensitive.
 */
final class AppBridge {
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9._-]{1,80}\\.(csv|png)");
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    private final Activity activity;
    private volatile boolean allowed;

    AppBridge(Activity activity) {
        this.activity = activity;
    }

    void setAllowed(boolean on) {
        allowed = on;
    }

    @JavascriptInterface
    public String version() {
        return BuildConfig.VERSION_NAME;
    }

    /** Saves a CSV or PNG export to the Downloads folder. */
    @JavascriptInterface
    public boolean saveFile(String name, String base64) {
        if (!allowed || name == null || base64 == null || !NAME.matcher(name).matches() || base64.length() > MAX_BYTES * 4 / 3 + 4) return false;
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return false;
        }
        String mime = name.endsWith(".png") ? "image/png" : "text/csv";
        boolean ok = write(name, mime, bytes);
        activity.runOnUiThread(() -> Toast.makeText(activity,
                ok ? activity.getString(R.string.saved, name) : activity.getString(R.string.save_failed), Toast.LENGTH_LONG).show());
        return ok;
    }

    private boolean write(String name, String mime, byte[] bytes) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = activity.getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                try (OutputStream out = cr.openOutputStream(uri)) {
                    if (out == null) return false;
                    out.write(bytes);
                }
                v.clear();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                cr.update(uri, v, null, null);
                return true;
            }
            // Android 8 and 9: the app's own Downloads folder, which needs no permission.
            File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null || (!dir.isDirectory() && !dir.mkdirs())) return false;
            try (OutputStream out = new FileOutputStream(new File(dir, name))) {
                out.write(bytes);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Opens the system share sheet for a link to the site. */
    @JavascriptInterface
    public void share(String title, String url) {
        if (!allowed || url == null || !url.startsWith(MainActivity.HOME) || url.length() > 16000) return;
        String t = title == null ? "" : title.replaceAll("[\\p{Cntrl}]", "");
        if (t.length() > 120) t = t.substring(0, 120);
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, t)
                .putExtra(Intent.EXTRA_TEXT, url);
        activity.startActivity(Intent.createChooser(send, activity.getString(R.string.share)));
    }

    /** A short tap of haptic feedback. */
    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public void vibrate(int ms) {
        if (!allowed) return;
        int d = Math.max(1, Math.min(60, ms));
        Vibrator v = activity.getSystemService(Vibrator.class);
        if (v == null || !v.hasVibrator()) return;
        v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
    }
}
