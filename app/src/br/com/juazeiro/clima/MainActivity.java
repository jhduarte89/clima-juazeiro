package br.com.juazeiro.clima;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import br.com.juazeiro.clima.dengue.R;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserFactory;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class MainActivity extends Activity {

    protected static final String HOST = "appassets.androidplatform.net";
    private static final String JUAZEIRO_IBGE = "2918407";
    private static final String INMET_PREVISAO_URL = "https://apiprevmet3.inmet.gov.br/previsao/" + JUAZEIRO_IBGE;
    private static final String INMET_AVISOS_URL = "https://apiprevmet3.inmet.gov.br/avisos/ativos";
    private static final String CPTEC_7DIAS_URL = "https://servicos.cptec.inpe.br/XML/cidade/7dias/2825/previsao.xml";
    private static final String CPTEC_4DIAS_URL = "https://servicos.cptec.inpe.br/XML/cidade/2825/previsao.xml";

    private static final Set<String> LINKS = new HashSet<>(Arrays.asList(
            "open-meteo.com",
            "atmosphere.copernicus.eu",
            "www.ibge.gov.br",
            "geoftp.ibge.gov.br",
            "doi.org",
            "creativecommons.org",
            "worldcover2021.esa.int",
            "portal.inmet.gov.br",
            "alertas2.inmet.gov.br",
            "inmet.gov.br",
            "www.cptec.inpe.br",
            "cptec.inpe.br",
            "ftp.cptec.inpe.br",
            "www.climatempo.com.br",
            "climatempo.com.br",
            "www.google.com",
            "www.who.int",
            "who.int",
            "iris.who.int",
            "www.paho.org",
            "paho.org",
            "wmo.int",
            "library.wmo.int",
            "www.icnirp.org",
            "icnirp.org",
            "www.gov.br"
    ));

    private static final Set<String> EMERGENCY_TEL = new HashSet<>(Arrays.asList("192", "193", "199"));

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private FrameLayout webContainer;
    private WebView web;
    private String appVersionName = "2.5.1";

    // Camada nativa do vídeo de abertura
    private FrameLayout splashLayer;
    private TextureView splashTexture;
    private TextView skipButton;
    private MediaPlayer mediaPlayer;
    private Surface splashSurface;
    private volatile boolean splashActive = true;
    private boolean activityResumed = false;
    private boolean splashPausedByLifecycle = false;
    private int videoWidth = 1080;
    private int videoHeight = 1920;
    private final Runnable splashFailsafe = () -> dismissSplash(true);

    protected WebView getAppWebView() {
        return web;
    }

    protected boolean isSplashActive() {
        return splashActive;
    }

    protected String getAppVersionName() {
        return appVersionName;
    }

    protected void onSplashFinished() {
        // Hook para subclasses (ex.: UpdateActivity)
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pi != null && pi.versionName != null && !pi.versionName.trim().isEmpty()) {
                appVersionName = pi.versionName.trim();
            }
        } catch (Exception ignored) {}

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(182, 152, 128));

        // 1. Container do WebView (carrega o app e busca APIs em paralelo durante a abertura)
        webContainer = new FrameLayout(this);
        webContainer.setBackgroundColor(Color.rgb(247, 249, 248));

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247, 249, 248));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (settings.getTextZoom() > 106) {
            settings.setTextZoom(106);
        }

        web.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        web.setWebViewClient(new LocalClient());

        webContainer.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        root.addView(webContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // 2. Camada do vídeo de abertura em tela cheia
        setupSplashLayer();
        root.addView(splashLayer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime()
                );
                left = bars.left;
                top = bars.top;
                right = bars.right;
                bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }

            webContainer.setPadding(left, top, right, bottom);

            if (skipButton != null) {
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) skipButton.getLayoutParams();
                lp.topMargin = top + dp(14);
                lp.rightMargin = right + dp(16);
                skipButton.setLayoutParams(lp);
            }

            return Build.VERSION.SDK_INT >= 30
                    ? WindowInsets.CONSUMED
                    : insets.consumeSystemWindowInsets();
        });

        setContentView(root);
        applyStatusBarForSplash(true);
        root.requestApplyInsets();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()
        ));
    }

    @SuppressWarnings("deprecation")
    private void applyStatusBarForSplash(boolean isSplash) {
        Window window = getWindow();
        if (window == null) return;

        if (Build.VERSION.SDK_INT < 35) {
            if (isSplash) {
                window.setStatusBarColor(Color.rgb(182, 152, 128));
                window.setNavigationBarColor(Color.rgb(42, 66, 82));
            } else {
                window.setStatusBarColor(Color.rgb(247, 249, 248));
                if (Build.VERSION.SDK_INT >= 26) {
                    window.setNavigationBarColor(Color.rgb(247, 249, 248));
                } else {
                    window.setNavigationBarColor(Color.rgb(20, 61, 68));
                }
            }
        }

        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                int appearance = isSplash
                        ? WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        : mask;
                controller.setSystemBarsAppearance(appearance, mask);
            }
        } else if (Build.VERSION.SDK_INT >= 23) {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                if (isSplash) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                } else {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
            }
            decor.setSystemUiVisibility(flags);
        }
    }

    private void setupSplashLayer() {
        splashLayer = new FrameLayout(this);
        GradientDrawable splashBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{
                        Color.rgb(182, 152, 128),
                        Color.rgb(181, 154, 135),
                        Color.rgb(42, 66, 82)
                }
        );
        splashLayer.setBackground(splashBg);
        splashLayer.setClickable(true);
        splashLayer.setFocusable(true);
        splashLayer.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            int pw = r - l;
            int ph = b - t;
            if (pw > 0 && ph > 0) {
                applyFitCenter(pw, ph, videoWidth, videoHeight);
            }
        });

        splashTexture = new TextureView(this);
        splashTexture.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override
            public void onSurfaceTextureAvailable(SurfaceTexture st, int width, int height) {
                int pw = splashLayer != null && splashLayer.getWidth() > 0 ? splashLayer.getWidth() : width;
                int ph = splashLayer != null && splashLayer.getHeight() > 0 ? splashLayer.getHeight() : height;
                applyFitCenter(pw, ph, videoWidth, videoHeight);
                startSplashVideo(st);
            }

            @Override
            public void onSurfaceTextureSizeChanged(SurfaceTexture st, int width, int height) {}

            @Override
            public boolean onSurfaceTextureDestroyed(SurfaceTexture st) {
                releaseMediaPlayer();
                return true;
            }

            @Override
            public void onSurfaceTextureUpdated(SurfaceTexture st) {}
        });

        FrameLayout.LayoutParams texLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
                Gravity.CENTER
        );
        splashLayer.addView(splashTexture, texLp);

        // Botão discreto "Pular ›" no canto superior direito
        skipButton = new TextView(this);
        skipButton.setText("Pular \u203A");
        skipButton.setTextColor(Color.WHITE);
        skipButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        skipButton.setTypeface(Typeface.DEFAULT_BOLD);
        skipButton.setPadding(dp(15), dp(8), dp(15), dp(8));

        GradientDrawable pill = new GradientDrawable();
        pill.setColor(Color.argb(165, 22, 40, 50));
        pill.setCornerRadius(dp(24));
        pill.setStroke(dp(1), Color.argb(120, 255, 255, 255));
        skipButton.setBackground(pill);
        skipButton.setOnClickListener(v -> dismissSplash(true));

        FrameLayout.LayoutParams skipLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.END
        );
        skipLp.topMargin = dp(36);
        skipLp.rightMargin = dp(16);
        splashLayer.addView(skipButton, skipLp);

        // Failsafe de segurança caso o dispositivo não inicialize a superfície de vídeo
        mainHandler.postDelayed(splashFailsafe, 13000);
    }

    private void startSplashVideo(SurfaceTexture st) {
        if (!splashActive) return;
        AssetFileDescriptor afd = null;
        try {
            releaseMediaPlayer();
            splashSurface = new Surface(st);
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                    .build());

            afd = getResources().openRawResourceFd(R.raw.abertura);
            if (afd == null) {
                dismissSplash(false);
                return;
            }
            mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            afd = null;

            mediaPlayer.setSurface(splashSurface);
            mediaPlayer.setLooping(false);

            mediaPlayer.setOnVideoSizeChangedListener((mp, w, h) -> {
                if (w > 0 && h > 0) {
                    videoWidth = w;
                    videoHeight = h;
                    if (splashLayer != null) {
                        applyFitCenter(splashLayer.getWidth(), splashLayer.getHeight(), w, h);
                    }
                }
            });

            mediaPlayer.setOnPreparedListener(mp -> {
                if (!splashActive || isFinishing() || isDestroyed()) {
                    releaseMediaPlayer();
                    return;
                }
                int w = mp.getVideoWidth();
                int h = mp.getVideoHeight();
                if (w > 0 && h > 0) {
                    videoWidth = w;
                    videoHeight = h;
                }
                if (splashLayer != null) {
                    applyFitCenter(splashLayer.getWidth(), splashLayer.getHeight(), videoWidth, videoHeight);
                }
                if (!activityResumed) {
                    splashPausedByLifecycle = true;
                    return;
                }
                int dur = mp.getDuration();
                mainHandler.removeCallbacks(splashFailsafe);
                mainHandler.postDelayed(splashFailsafe, dur > 0 ? dur + 2500L : 12500L);
                mp.start();
            });

            mediaPlayer.setOnCompletionListener(mp -> dismissSplash(true));
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                dismissSplash(false);
                return true;
            });

            mediaPlayer.prepareAsync();
        } catch (Exception e) {
            if (afd != null) {
                try { afd.close(); } catch (IOException ignored) {}
            }
            dismissSplash(false);
        }
    }

    private void applyFitCenter(int containerW, int containerH, int vidW, int vidH) {
        if (splashTexture == null || containerW <= 0 || containerH <= 0 || vidW <= 0 || vidH <= 0) return;
        float containerRatio = (float) containerW / (float) containerH;
        float videoRatio = (float) vidW / (float) vidH;
        int targetW;
        int targetH;
        if (videoRatio > containerRatio) {
            targetW = containerW;
            targetH = Math.round(containerW / videoRatio);
        } else {
            targetH = containerH;
            targetW = Math.round(containerH * videoRatio);
        }
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) splashTexture.getLayoutParams();
        if (lp == null || lp.width != targetW || lp.height != targetH || lp.gravity != Gravity.CENTER) {
            FrameLayout.LayoutParams next = new FrameLayout.LayoutParams(targetW, targetH, Gravity.CENTER);
            splashTexture.setLayoutParams(next);
        }
        splashTexture.setTransform(new Matrix());
    }

    private void releaseMediaPlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (splashSurface != null) {
            try {
                splashSurface.release();
            } catch (Exception ignored) {}
            splashSurface = null;
        }
    }

    private void dismissSplash(boolean animate) {
        mainHandler.post(() -> {
            if (!splashActive) return;
            splashActive = false;
            splashPausedByLifecycle = false;
            mainHandler.removeCallbacks(splashFailsafe);

            applyStatusBarForSplash(false);
            if (root != null) {
                root.setBackgroundColor(Color.rgb(247, 249, 248));
            }

            Runnable finishCleanup = () -> {
                releaseMediaPlayer();
                if (splashLayer != null) {
                    ViewParent parent = splashLayer.getParent();
                    if (parent instanceof ViewGroup) {
                        ((ViewGroup) parent).removeView(splashLayer);
                    }
                    splashLayer = null;
                    splashTexture = null;
                    skipButton = null;
                }
                if (!isFinishing() && !isDestroyed()) {
                    if (web != null) {
                        web.evaluateJavascript("window.aoTerminarAbertura && window.aoTerminarAbertura()", null);
                    }
                    onSplashFinished();
                }
            };

            if (animate && splashLayer != null && !isFinishing() && !isDestroyed()) {
                if (skipButton != null) skipButton.setEnabled(false);
                splashLayer.animate()
                        .alpha(0f)
                        .setDuration(350)
                        .withEndAction(finishCleanup)
                        .start();
            } else {
                finishCleanup.run();
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        activityResumed = true;
        if (splashActive) {
            long delay = 12500L;
            if (splashPausedByLifecycle && mediaPlayer != null) {
                splashPausedByLifecycle = false;
                try {
                    int remaining = mediaPlayer.getDuration() - mediaPlayer.getCurrentPosition();
                    if (remaining > 0) delay = remaining + 2500L;
                    mediaPlayer.start();
                } catch (Exception e) {
                    dismissSplash(false);
                }
            }
            if (splashActive) {
                mainHandler.removeCallbacks(splashFailsafe);
                mainHandler.postDelayed(splashFailsafe, delay);
            }
        }
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.retomar && window.retomar()", null);
        }
    }

    @Override
    protected void onPause() {
        activityResumed = false;
        mainHandler.removeCallbacks(splashFailsafe);
        if (splashActive && mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.pause();
                    splashPausedByLifecycle = true;
                }
            } catch (Exception ignored) {}
        }
        if (web != null) {
            web.onPause();
        }
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (splashActive) {
            dismissSplash(true);
            return;
        }
        if (web != null) {
            web.evaluateJavascript("window.voltar && window.voltar()", value -> {
                if (!"true".equals(value) && !isFinishing() && !isDestroyed()) {
                    finish();
                }
            });
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        activityResumed = false;
        mainHandler.removeCallbacks(splashFailsafe);
        if (splashLayer != null) {
            splashLayer.animate().cancel();
        }
        releaseMediaPlayer();
        if (web != null) {
            web.stopLoading();
            web.removeJavascriptInterface("AndroidBridge");
            ViewParent parent = web.getParent();
            if (parent instanceof ViewGroup) {
                ((ViewGroup) parent).removeView(web);
            }
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private Vibrator getVibratorService() {
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        @SuppressWarnings("deprecation")
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        return v;
    }

    private class AndroidBridge {

        @JavascriptInterface
        public boolean aberturaAtiva() {
            return splashActive;
        }

        @JavascriptInterface
        public boolean temVibrador() {
            try {
                Vibrator v = getVibratorService();
                return v != null && v.hasVibrator();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean vibrar(String nivel) {
            try {
                Vibrator v = getVibratorService();
                if (v == null || !v.hasVibrator()) return false;

                long[] timings;
                int[] amplitudes;
                String key = nivel == null ? "alerta" : nivel.toLowerCase(Locale.ROOT);
                switch (key) {
                    case "emergencia":
                    case "extremo":
                        timings = new long[]{0, 480, 140, 480, 140, 480, 180, 650};
                        amplitudes = new int[]{0, 255, 0, 255, 0, 255, 0, 255};
                        break;
                    case "alerta":
                        timings = new long[]{0, 340, 130, 340, 130, 420};
                        amplitudes = new int[]{0, 225, 0, 225, 0, 240};
                        break;
                    case "teste":
                        timings = new long[]{0, 260, 110, 360};
                        amplitudes = new int[]{0, 230, 0, 255};
                        break;
                    default: // atencao
                        timings = new long[]{0, 220, 110, 220};
                        amplitudes = new int[]{0, 180, 0, 195};
                        break;
                }

                if (Build.VERSION.SDK_INT >= 33) {
                    VibrationEffect effect = v.hasAmplitudeControl()
                            ? VibrationEffect.createWaveform(timings, amplitudes, -1)
                            : VibrationEffect.createWaveform(timings, -1);
                    VibrationAttributes attrs = new VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_NOTIFICATION)
                            .build();
                    v.vibrate(effect, attrs);
                } else if (Build.VERSION.SDK_INT >= 26) {
                    VibrationEffect effect = v.hasAmplitudeControl()
                            ? VibrationEffect.createWaveform(timings, amplitudes, -1)
                            : VibrationEffect.createWaveform(timings, -1);
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                            .build();
                    @SuppressWarnings("deprecation")
                    Runnable run = () -> v.vibrate(effect, attrs);
                    run.run();
                } else {
                    @SuppressWarnings("deprecation")
                    Runnable run = () -> v.vibrate(timings, -1);
                    run.run();
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String versaoApp() {
            return appVersionName;
        }
    }

    private class LocalClient extends WebViewClient {

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            String host = uri.getHost();
            String path = uri.getPath();
            String method = request.getMethod();

            if (!"https".equals(scheme) || !"GET".equals(method) || host == null || path == null) {
                return blocked();
            }

            if (HOST.equals(host)) {
                if (path.startsWith("/api/")) {
                    return handleApiProxy(path);
                }
                if (path.matches("/[a-zA-Z0-9_-]+\\.(html|js|css|ttf|svg|txt|webp|jpg|jpeg|png|gif)")) {
                    String asset = path.substring(1);
                    try {
                        InputStream in = getAssets().open(asset);
                        String type = mime(asset);
                        boolean binary = type.startsWith("font/")
                                || (type.startsWith("image/") && !"image/svg+xml".equals(type));
                        return new WebResourceResponse(type, binary ? null : "UTF-8", in);
                    } catch (IOException e) {
                        return notFound();
                    }
                }
                return notFound();
            }

            if ("api.open-meteo.com".equals(host) && "/v1/forecast".equals(path)) {
                return null;
            }

            if ("air-quality-api.open-meteo.com".equals(host) && "/v1/air-quality".equals(path)) {
                return null;
            }

            return blocked();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!request.isForMainFrame()) return true;
            String scheme = uri.getScheme();
            if ("tel".equals(scheme) && request.hasGesture()) {
                String num = uri.getSchemeSpecificPart();
                if (num != null && EMERGENCY_TEL.contains(num.trim())) {
                    try {
                        Intent dial = new Intent(Intent.ACTION_DIAL, uri);
                        startActivity(dial);
                    } catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }
            if ("https".equals(scheme) && request.hasGesture() && LINKS.contains(uri.getHost())) {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    intent.addCategory(Intent.CATEGORY_BROWSABLE);
                    startActivity(intent);
                } catch (ActivityNotFoundException ignored) {}
            }
            return true;
        }
    }

    private WebResourceResponse handleApiProxy(String path) {
        try {
            switch (path) {
                case "/api/inmet/previsao":
                    return jsonResponse(200, "OK", fetchInmetForecast());
                case "/api/inmet/avisos":
                    return jsonResponse(200, "OK", fetchInmetAlerts());
                case "/api/cptec/previsao":
                    return jsonResponse(200, "OK", fetchCptecForecast());
                default:
                    return notFound();
            }
        } catch (Exception e) {
            try {
                JSONObject err = new JSONObject();
                err.put("ok", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : "Falha na consulta");
                return jsonResponse(502, "Bad Gateway", err.toString());
            } catch (Exception ignored) {
                return jsonResponse(502, "Bad Gateway", "{\"ok\":false}");
            }
        }
    }

    private byte[] httpGet(String urlStr, int connectMs, int readMs) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(connectMs);
        conn.setReadTimeout(readMs);
        conn.setRequestProperty("User-Agent", "ClimaJuazeiro/" + appVersionName + " (Android)");
        conn.setRequestProperty("Accept", "application/json, application/xml, text/xml, */*");
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code);
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 20 * 1024 * 1024) {
                        throw new IOException("Resposta excedeu limite");
                    }
                    out.write(buf, 0, n);
                }
                return out.toByteArray();
            }
        } finally {
            conn.disconnect();
        }
    }

    private static boolean hasGeocode(String geocodes, String target) {
        if (geocodes == null || geocodes.isEmpty()) return false;
        String[] parts = geocodes.split(",");
        for (String part : parts) {
            if (target.equals(part.trim())) return true;
        }
        return false;
    }

    private String fetchInmetForecast() throws Exception {
        byte[] raw = httpGet(INMET_PREVISAO_URL, 8000, 10000);
        JSONObject root = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        JSONObject cityObj = root.optJSONObject(JUAZEIRO_IBGE);
        if (cityObj == null) throw new IOException("Municipio nao encontrado no INMET");

        JSONObject cleanedDays = new JSONObject();
        Iterator<String> dates = cityObj.keys();
        while (dates.hasNext()) {
            String dateKey = dates.next();
            Object dayVal = cityObj.opt(dateKey);
            if (!(dayVal instanceof JSONObject)) continue;
            JSONObject dayObj = (JSONObject) dayVal;
            if (dayObj.has("manha") || dayObj.has("tarde") || dayObj.has("noite")) {
                JSONObject periods = new JSONObject();
                for (String p : new String[]{"manha", "tarde", "noite"}) {
                    JSONObject pObj = dayObj.optJSONObject(p);
                    if (pObj != null) {
                        periods.put(p, stripInmetIcons(pObj));
                    }
                }
                cleanedDays.put(dateKey, periods);
            } else {
                cleanedDays.put(dateKey, stripInmetIcons(dayObj));
            }
        }

        JSONObject res = new JSONObject();
        res.put("ok", true);
        res.put("fonte", "INMET");
        res.put("municipio", JUAZEIRO_IBGE);
        res.put("dias", cleanedDays);
        return res.toString();
    }

    private JSONObject stripInmetIcons(JSONObject src) throws Exception {
        JSONObject out = new JSONObject();
        String[] keep = new String[]{
                "resumo", "tempo", "temp_max", "temp_min",
                "umidade_max", "umidade_min", "dir_vento", "int_vento",
                "dia_semana", "temp_max_tende", "temp_min_tende"
        };
        for (String k : keep) {
            if (src.has(k) && !src.isNull(k)) {
                out.put(k, src.get(k));
            }
        }
        return out;
    }

    private String fetchInmetAlerts() throws Exception {
        byte[] raw = httpGet(INMET_AVISOS_URL, 8000, 12000);
        JSONObject root = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        JSONArray matched = new JSONArray();
        Set<Integer> seen = new HashSet<>();

        for (String bucket : new String[]{"hoje", "futuro"}) {
            JSONArray arr = root.optJSONArray(bucket);
            if (arr == null) continue;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null || item.optBoolean("encerrado", false)) continue;
                String geocodes = item.optString("geocodes", "");
                String municipios = item.optString("municipios", "");
                if (!hasGeocode(geocodes, JUAZEIRO_IBGE) && !municipios.contains("(" + JUAZEIRO_IBGE + ")")) {
                    continue;
                }
                int avisoId = item.optInt("id_aviso", item.optInt("id", i));
                if (!seen.add(avisoId)) continue;

                JSONObject clean = new JSONObject();
                clean.put("id", avisoId);
                clean.put("codigo", item.optString("codigo", ""));
                clean.put("descricao", item.optString("descricao", "Aviso Meteorologico"));
                clean.put("severidade", item.optString("severidade", ""));
                clean.put("id_severidade", item.optInt("id_severidade", 0));
                clean.put("cor", item.optString("aviso_cor", ""));
                clean.put("inicio", item.optString("inicio", ""));
                clean.put("fim", item.optString("fim", ""));
                clean.put("vigencia", bucket);
                clean.put("riscos", item.optJSONArray("riscos") != null ? item.optJSONArray("riscos") : new JSONArray());
                clean.put("instrucoes", item.optJSONArray("instrucoes") != null ? item.optJSONArray("instrucoes") : new JSONArray());
                matched.put(clean);
            }
        }

        JSONObject res = new JSONObject();
        res.put("ok", true);
        res.put("fonte", "INMET");
        res.put("municipio", JUAZEIRO_IBGE);
        res.put("avisos", matched);
        return res.toString();
    }

    private String fetchCptecForecast() throws Exception {
        byte[] raw;
        try {
            raw = httpGet(CPTEC_7DIAS_URL, 6000, 8000);
        } catch (IOException e) {
            raw = httpGet(CPTEC_4DIAS_URL, 6000, 8000);
        }
        String xml = new String(raw, StandardCharsets.ISO_8859_1);

        XmlPullParserFactory factory = XmlPullParserFactory.newInstance();
        XmlPullParser parser = factory.newPullParser();
        parser.setInput(new StringReader(xml));

        String atualizacao = "";
        JSONArray dias = new JSONArray();
        JSONObject currentDay = null;
        String currentTag = null;
        StringBuilder textBuf = new StringBuilder();

        int event = parser.getEventType();
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG) {
                currentTag = parser.getName();
                textBuf.setLength(0);
                if ("previsao".equals(currentTag)) {
                    currentDay = new JSONObject();
                }
            } else if (event == XmlPullParser.TEXT && currentTag != null) {
                if (parser.getText() != null) {
                    textBuf.append(parser.getText());
                }
            } else if (event == XmlPullParser.END_TAG) {
                String tag = parser.getName();
                String text = textBuf.toString().trim();
                if (!text.isEmpty() && tag.equals(currentTag)) {
                    if ("atualizacao".equals(tag)) {
                        atualizacao = text;
                    } else if (currentDay != null) {
                        if ("dia".equals(tag) || "tempo".equals(tag)) {
                            currentDay.put(tag, text);
                        } else if ("maxima".equals(tag) || "minima".equals(tag) || "iuv".equals(tag)) {
                            try {
                                currentDay.put(tag, Double.parseDouble(text));
                            } catch (NumberFormatException ignored) {}
                        }
                    }
                }
                if ("previsao".equals(tag) && currentDay != null) {
                    if (currentDay.has("dia")) {
                        dias.put(currentDay);
                    }
                    currentDay = null;
                }
                currentTag = null;
                textBuf.setLength(0);
            }
            event = parser.next();
        }

        if (dias.length() == 0) {
            throw new IOException("CPTEC sem previsoes validas");
        }

        JSONObject res = new JSONObject();
        res.put("ok", true);
        res.put("fonte", "CPTEC/INPE");
        res.put("cidade_id", 2825);
        res.put("atualizacao", atualizacao);
        res.put("dias", dias);
        return res.toString();
    }

    private WebResourceResponse jsonResponse(int status, String reason, String json) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Access-Control-Allow-Origin", "https://" + HOST);
        return new WebResourceResponse(
                "application/json",
                "UTF-8",
                status,
                reason,
                headers,
                new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8))
        );
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Not Found",
                Collections.emptyMap(),
                new ByteArrayInputStream(new byte[0])
        );
    }

    private WebResourceResponse blocked() {
        return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                403,
                "Forbidden",
                Collections.emptyMap(),
                new ByteArrayInputStream(new byte[0])
        );
    }

    private String mime(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".ttf")) return "font/ttf";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".gif")) return "image/gif";
        return "text/plain";
    }
}
