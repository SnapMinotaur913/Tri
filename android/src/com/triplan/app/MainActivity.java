package com.triplan.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

// Tek Activity: tum uygulama WebView icinde calisir.
// - app.tri.local: uygulama varliklari (localStorage bu sahte origin'de calisir)
// - localhost: Strava OAuth geri donusu, aga cikmadan yakalanir ve uygulamaya
//   ?strava_code= ile geri yonlendirilir
// - stravaFetch: CORS yerine dogrudan Java'dan ag cagrisi (token + aktiviteler)
public class MainActivity extends Activity {
    private static final String HOST = "app.tri.local";
    private WebView webView;
    private boolean stravaLogin = false;
    private final Bridge bridge = new Bridge();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.WHITE);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (HOST.equals(host)) return assetResponse(uri.getPath());
                if ("localhost".equals(host) || "127.0.0.1".equals(host)) return callbackResponse(uri);
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                String path = uri.getPath() == null ? "" : uri.getPath();
                // Uygulama ve OAuth akisi WebView icinde kalir; diger baglantilar tarayicida acilir.
                if (HOST.equals(host) || "localhost".equals(host) || "127.0.0.1".equals(host)) return false;
                if ("www.strava.com".equals(host) && path.startsWith("/oauth/authorize")) stravaLogin = true;
                // Giris akisi (Google dahil) yarim kalmasin: tum adimlar WebView icinde.
                if (stravaLogin) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                // Javascript arayuzu yalnizca kendi sayfalarimizda gorunur.
                String h = Uri.parse(url).getHost();
                if (HOST.equals(h)) stravaLogin = false;
                if (HOST.equals(h) || "localhost".equals(h) || "127.0.0.1".equals(h)) {
                    view.addJavascriptInterface(bridge, "TriPlan");
                } else {
                    view.removeJavascriptInterface("TriPlan");
                }
            }
        });

        webView.addJavascriptInterface(bridge, "TriPlan");
        webView.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    private WebResourceResponse assetResponse(String path) {
        String name = (path == null || path.isEmpty() || path.equals("/")) ? "index.html" : path.substring(1);
        if (name.contains("..")) return null;
        try {
            InputStream in = getAssets().open(name);
            return new WebResourceResponse(mimeFor(name), "UTF-8", in);
        } catch (Exception e) {
            return null;
        }
    }

    // Strava'nin yonlendirdigi http://localhost:7777/... adresi: kodu alip
    // uygulama sayfasina geri yonlendirir. Kullanici hic hata sayfasi gormez.
    private WebResourceResponse callbackResponse(Uri uri) {
        stravaLogin = false;
        String code = uri.getQueryParameter("code");
        String target;
        if (code != null && !code.isEmpty()) {
            target = "https://" + HOST + "/index.html?strava_code=" + Uri.encode(code);
        } else {
            String reason = uri.getQueryParameter("error_description");
            if (reason == null || reason.isEmpty()) reason = uri.getQueryParameter("error");
            target = "https://" + HOST + "/index.html?strava=error";
            if (reason != null && !reason.isEmpty()) target += "&reason=" + Uri.encode(reason);
        }
        String html = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Strava</title></head>"
                + "<body style=\"background:#f5f7fa;color:#17212b;font-family:sans-serif;text-align:center;padding-top:35vh\">"
                + "<p>Strava bağlantısı işleniyor…</p>"
                + "<script>location.replace(\"" + target + "\");</script></body></html>";
        return new WebResourceResponse("text/html", "UTF-8",
                new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mimeFor(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    public class Bridge {
        // JS'ten cagrilir: .zwo dosyalarini public Indirilenler klasorune yazar.
        @JavascriptInterface
        public boolean saveFile(String name, String base64) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    v.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream");
                    v.put(MediaStore.Downloads.IS_PENDING, 1);
                    ContentResolver cr = getContentResolver();
                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return false;
                    OutputStream os = cr.openOutputStream(uri);
                    if (os == null) return false;
                    os.write(data);
                    os.close();
                    v.clear();
                    v.put(MediaStore.Downloads.IS_PENDING, 0);
                    cr.update(uri, v, null, null);
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) dir = getFilesDir();
                    if (!dir.exists() && !dir.mkdirs()) return false;
                    OutputStream os = new FileOutputStream(new File(dir, safe));
                    os.write(data);
                    os.close();
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        // Strava cagrilari (token + aktiviteler). JavascriptInterface cagrilari
        // arka plan is parcaciginda calisir, bu yuzden ag beklemesi guvenlidir.
        // Donus: ilk satir HTTP durum kodu, gerisi govde.
        @JavascriptInterface
        public String stravaFetch(String url, String method, String body, String headersJson) {
            if (url == null || !url.startsWith("https://www.strava.com/")) return "0\nDesteklenmeyen adres";
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod(method == null || method.isEmpty() ? "GET" : method);
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty() ? "{}" : headersJson);
                Iterator<String> keys = h.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    c.setRequestProperty(k, h.optString(k));
                }
                if (body != null && !body.isEmpty()) {
                    c.setDoOutput(true);
                    OutputStream os = c.getOutputStream();
                    os.write(body.getBytes(StandardCharsets.UTF_8));
                    os.close();
                }
                int status = c.getResponseCode();
                InputStream is = status >= 400 ? c.getErrorStream() : c.getInputStream();
                String text = "";
                if (is != null) {
                    BufferedReader r = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = r.readLine()) != null) sb.append(line);
                    r.close();
                    text = sb.toString();
                }
                return status + "\n" + text;
            } catch (Exception e) {
                return "0\n" + (e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
        }
    }
}
