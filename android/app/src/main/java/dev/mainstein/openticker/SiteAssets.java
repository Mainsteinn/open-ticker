// Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
package dev.mainstein.openticker;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * The website's pages, scripts, styles and icons ship inside the app (assets/site) and are
 * answered from there, under the site's own address, so the app opens without a network and
 * the page keeps its origin (settings, lists, portfolio and keys stay where they are).
 * Only market data and logos come from the network.
 */
final class SiteAssets {
    private static final String ROOT = "site";

    private final AssetManager assets;
    private final Set<String> files = new HashSet<>();
    private final Map<String, String> headers = new HashMap<>();

    SiteAssets(AssetManager assets) {
        this.assets = assets;
        collect(ROOT, "");
        readHeaders();
    }

    boolean isEmpty() {
        return files.isEmpty();
    }

    private void collect(String dir, String prefix) {
        try {
            String[] names = assets.list(dir);
            if (names == null) return;
            for (String n : names) {
                String path = dir + "/" + n;
                String[] sub = assets.list(path);
                if (sub != null && sub.length > 0) collect(path, prefix + n + "/");
                else files.add(prefix + n);
            }
        } catch (IOException ignored) {
            // Nothing bundled; the network serves everything.
        }
    }

    /** The security headers the website sends for every page (site/_headers, block "/*"). */
    private void readHeaders() {
        if (!files.contains("headers.txt")) return;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(assets.open(ROOT + "/headers.txt"), StandardCharsets.UTF_8))) {
            boolean inAll = false;
            for (String line; (line = r.readLine()) != null; ) {
                if (line.isEmpty()) { inAll = false; continue; }
                if (!Character.isWhitespace(line.charAt(0))) { inAll = line.trim().equals("/*"); continue; }
                int c = line.indexOf(':');
                if (inAll && c > 0) headers.put(line.substring(0, c).trim(), line.substring(c + 1).trim());
            }
        } catch (IOException ignored) {
            // Pages are still served; the web view's own settings stay strict.
        }
    }

    WebResourceResponse intercept(WebResourceRequest req) {
        if (!"GET".equals(req.getMethod())) return null;
        Uri u = req.getUrl();
        if (!MainActivity.isOurs(u)) return null;
        String path = u.getPath();
        if (path == null || path.isEmpty() || path.equals("/")) path = "index.html";
        else path = path.substring(1);
        if (path.equals("headers.txt") || !files.contains(path)) return null;
        try {
            InputStream in = assets.open(ROOT + "/" + path);
            String mime = mime(path);
            String charset = mime.startsWith("image/") && !mime.equals("image/svg+xml") ? null : "utf-8";
            return new WebResourceResponse(mime, charset, 200, "OK", new HashMap<>(headers), in);
        } catch (IOException e) {
            return null;
        }
    }

    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            default: return "application/octet-stream";
        }
    }
}
