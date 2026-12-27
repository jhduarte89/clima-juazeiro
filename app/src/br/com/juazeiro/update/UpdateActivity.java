package br.com.juazeiro.update;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import br.com.juazeiro.clima.MainActivity;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class UpdateActivity extends MainActivity {

    private static final long CHECK_INTERVAL = 3600000L;
    private static final long RETRY_INTERVAL = 900000L;
    private static final long CHUNK_SIZE = 2L * 1024L * 1024L;
    private static final int MAX_INDEX_BYTES = 8192;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Runnable periodic = this::automaticCheck;

    private SharedPreferences preferences;
    private long installed;
    private long nextCheck;
    private long prompted = -1L;
    private long settingsVersion = -1L;
    private long validatedPending = -1L;
    private long validatedModified = -1L;
    private boolean foreground;
    private boolean working;
    private AlertDialog dialog;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        preferences = getSharedPreferences("app_updates", MODE_PRIVATE);
        nextCheck = preferences.getLong("next_check", 0L);
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            installed = version(pi);
        } catch (PackageManager.NameNotFoundException e) {
            installed = Long.MAX_VALUE;
        }
        pruneInstalledFiles();
    }

    @Override
    public void setContentView(View view) {
        WebView web = findWebView(view);
        if (web != null) {
            web.addJavascriptInterface(new UpdateBridge(), "ClimaUpdate");
        }
        super.setContentView(view);
    }

    @Override
    protected void onSplashFinished() {
        super.onSplashFinished();
        if (canShowUi()) {
            handler.removeCallbacks(periodic);
            handler.postDelayed(periodic, 1500L);
        }
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView found = findWebView(group.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private boolean canShowUi() {
        return foreground && !isFinishing() && !isDestroyed();
    }

    public final class UpdateBridge {
        @JavascriptInterface
        public void abrir() {
            runOnUiThread(() -> {
                WebView w = getAppWebView();
                if (w == null) {
                    w = findWebView(findViewById(android.R.id.content));
                }
                if (w == null || !canShowUi()) return;
                String currentUrl = w.getUrl();
                if (currentUrl == null) return;
                Uri parsed = Uri.parse(currentUrl);
                if ("https".equals(parsed.getScheme()) && HOST.equals(parsed.getHost())) {
                    showOptions();
                }
            });
        }
    }

    private void showOptions() {
        if (!canShowUi()) return;
        if (dialog != null && dialog.isShowing()) return;

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(getResources().getDisplayMetrics().density * 24f);
        layout.setPadding(pad, pad / 2, pad, 0);

        TextView intro = new TextView(this);
        intro.setText("O app baixa a nova versão e o Android pede sua confirmação para instalar.");
        layout.addView(intro);

        CheckBox autoCheck = new CheckBox(this);
        autoCheck.setText("Baixar automaticamente em rede sem cobrança por dados");
        autoCheck.setChecked(preferences.getBoolean("auto", false));
        autoCheck.setOnCheckedChangeListener((buttonView, isChecked) -> {
            preferences.edit().putBoolean("auto", isChecked).apply();
            if (isChecked) {
                nextCheck = 0L;
                preferences.edit().putLong("next_check", 0L).apply();
                handler.removeCallbacks(periodic);
                handler.postDelayed(periodic, 500L);
            } else {
                handler.removeCallbacks(periodic);
            }
        });
        layout.addView(autoCheck);

        TextView footnote = new TextView(this);
        footnote.setText("A busca automática funciona enquanto o app estiver aberto.");
        layout.addView(footnote);

        long pendingVer = pending();
        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle("Atualização do aplicativo")
                .setView(layout)
                .setNegativeButton("Fechar", null);

        if (pendingVer > installed) {
            builder.setPositiveButton("Instalar", (d, which) -> launchInstaller(pendingVer));
            builder.setNeutralButton("Verificar mais nova", (d, which) -> check(true, true));
        } else {
            builder.setPositiveButton("Verificar e baixar", (d, which) -> check(true, false));
        }

        dialog = builder.create();
        dialog.setOnDismissListener(d -> {
            if (dialog == d) dialog = null;
        });
        dialog.show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        foreground = true;
        long target = settingsVersion;
        if (target > installed) {
            settingsVersion = -1L;
            if (Build.VERSION.SDK_INT >= 26 && getPackageManager().canRequestPackageInstalls()) {
                handler.post(() -> launchInstaller(target));
            }
        }
        handler.removeCallbacks(periodic);
        handler.postDelayed(periodic, isSplashActive() ? 12000L : 2000L);
    }

    @Override
    protected void onPause() {
        foreground = false;
        handler.removeCallbacks(periodic);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        foreground = false;
        handler.removeCallbacksAndMessages(null);
        if (dialog != null) {
            try {
                if (dialog.isShowing()) dialog.dismiss();
            } catch (Exception ignored) {}
            dialog = null;
        }
        WebView web = getAppWebView();
        if (web != null) {
            web.removeJavascriptInterface("ClimaUpdate");
        }
        executor.shutdownNow();
        super.onDestroy();
    }

    private void automaticCheck() {
        if (!canShowUi()) return;
        if (isSplashActive()) {
            handler.removeCallbacks(periodic);
            handler.postDelayed(periodic, 2000L);
            return;
        }
        if (pending() > installed) {
            announcePending(false);
        }
        if (preferences.getBoolean("auto", false)) {
            if (pending() <= installed && System.currentTimeMillis() >= nextCheck && isUnmetered()) {
                check(false, false);
            }
            handler.removeCallbacks(periodic);
            handler.postDelayed(periodic, RETRY_INTERVAL);
        }
    }

    private boolean isUnmetered() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        Network active = cm.getActiveNetwork();
        NetworkCapabilities caps = cm.getNetworkCapabilities(active);
        return caps != null
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private void check(boolean manual, boolean forceIndex) {
        long p = pending();
        if (!forceIndex && p > installed) {
            if (manual) launchInstaller(p);
            return;
        }
        if (working) {
            if (manual) toast("O app já está verificando ou baixando a atualização.");
            return;
        }
        if (executor.isShutdown()) return;

        working = true;
        if (manual) toast("Verificando se há uma versão nova…");
        executor.execute(() -> {
            try {
                ReleaseInfo info = ReleaseInfo.parse(readIndex());
                long currentPending = pending();
                long baseline = Math.max(installed, currentPending);
                if (info.versionCode <= baseline) {
                    post(() -> {
                        markChecked(CHECK_INTERVAL);
                        if (manual) {
                            if (currentPending > installed) {
                                toast("A versão mais recente já está baixada e pronta para instalar.");
                                launchInstaller(currentPending);
                            } else {
                                toast("Seu aplicativo já está atualizado.");
                            }
                        }
                    });
                    return;
                }
                if (!manual && (!preferences.getBoolean("auto", false) || !isUnmetered())) {
                    return;
                }
                post(() -> toast("Baixando Clima Juazeiro " + info.version + "…"));
                download(info, manual);
                preferences.edit().putLong("pending", info.versionCode).apply();
                pruneOlderPendingFiles(info.versionCode);
                post(() -> {
                    markChecked(CHECK_INTERVAL);
                    announcePending(true);
                });
            } catch (Exception e) {
                post(() -> {
                    markChecked(RETRY_INTERVAL);
                    if (manual) toast("Não foi possível obter ou validar a atualização. Tente novamente.");
                });
            } finally {
                post(() -> working = false);
            }
        });
    }

    private void markChecked(long delayMs) {
        nextCheck = System.currentTimeMillis() + delayMs;
        preferences.edit().putLong("next_check", nextCheck).apply();
    }

    private void post(Runnable r) {
        handler.post(() -> {
            if (!isDestroyed() && !isFinishing()) {
                r.run();
            }
        });
    }

    private static boolean isAllowedUpdateHost(URL url) {
        if (url == null || !"https".equalsIgnoreCase(url.getProtocol())) return false;
        String host = url.getHost();
        if (host == null) return false;
        String lower = host.toLowerCase(Locale.ROOT);
        return "raw.githubusercontent.com".equals(lower) || lower.endsWith(".githubusercontent.com");
    }

    private static HttpURLConnection connect(String urlStr, String rangeHeader) throws IOException {
        URL current = new URL(urlStr);
        for (int hops = 0; hops < 3; hops++) {
            if (!isAllowedUpdateHost(current)) {
                throw new IOException("Host de atualização não autorizado.");
            }
            HttpURLConnection conn = (HttpURLConnection) current.openConnection();
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(18000);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("User-Agent", "ClimaJuazeiro/Android");
            if (rangeHeader != null) {
                conn.setRequestProperty("Range", rangeHeader);
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirecionamento inválido.");
                }
                current = new URL(current, loc);
                continue;
            }
            return conn;
        }
        throw new IOException("Muitos redirecionamentos.");
    }

    private String readIndex() throws IOException {
        HttpURLConnection conn = connect(ReleaseInfo.INDEX, null);
        try {
            if (conn.getResponseCode() != 200) {
                throw new IOException("Índice indisponível.");
            }
            try (InputStream in = conn.getInputStream();
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[1024];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (out.size() + n > MAX_INDEX_BYTES) {
                        throw new IOException("Índice excede o limite.");
                    }
                    out.write(buf, 0, n);
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            conn.disconnect();
        }
    }

    private void download(ReleaseInfo info, boolean manual) throws Exception {
        File dir = UpdateProvider.directory(this);
        if (!dir.isDirectory() && !dir.mkdirs()) {
            throw new IOException("Armazenamento indisponível.");
        }
        File tmp = File.createTempFile("clima-", ".tmp.apk", dir);
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                long pos = 0L;
                while (pos < info.bytes) {
                    if (!manual && (!preferences.getBoolean("auto", false) || !isUnmetered())) {
                        throw new IOException("Conexão sem cobrança indisponível.");
                    }
                    long end = Math.min(pos + CHUNK_SIZE, info.bytes) - 1L;
                    pos += downloadPart(info, pos, end, out, md);
                }
                if (!info.sha256.equals(hex(md.digest()))) {
                    throw new IOException("A soma de verificação não corresponde.");
                }
                out.getFD().sync();
            }
            if (!matchesInstallation(tmp, info.versionCode)) {
                throw new IOException("Aplicativo ou assinatura incompatível.");
            }
            File dst = UpdateProvider.apk(this, info.versionCode);
            if (dst.exists()) {
                dst.delete();
            }
            if (!tmp.renameTo(dst)) {
                throw new IOException("Não foi possível conservar o APK validado.");
            }
        } finally {
            if (tmp.exists()) {
                tmp.delete();
            }
        }
    }

    private long downloadPart(ReleaseInfo info, long start, long end, FileOutputStream out, MessageDigest md) throws IOException {
        HttpURLConnection conn = connect(info.downloadUrl(), "bytes=" + start + "-" + end);
        try {
            int code = conn.getResponseCode();
            long expected = (end - start) + 1L;
            long total = 0L;
            if (code == 206) {
                String expectedRange = "bytes " + start + "-" + end + "/" + info.bytes;
                String actualRange = conn.getHeaderField("Content-Range");
                if (actualRange == null || !expectedRange.equals(actualRange.trim())) {
                    throw new IOException("Trecho de download inesperado.");
                }
            } else if (code == 200 && start == 0L) {
                expected = info.bytes;
            } else {
                throw new IOException("APK indisponível.");
            }
            try (InputStream in = conn.getInputStream()) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (Thread.currentThread().isInterrupted()) {
                        throw new IOException("Download interrompido.");
                    }
                    total += n;
                    if (total > expected) {
                        throw new IOException("Resposta maior que a esperada.");
                    }
                    out.write(buf, 0, n);
                    md.update(buf, 0, n);
                }
                if (total != expected) {
                    throw new IOException("Download incompleto.");
                }
                return total;
            }
        } finally {
            conn.disconnect();
        }
    }

    @SuppressWarnings("deprecation")
    private static Set<Signature> extractSignatures(PackageInfo pkg) {
        if (pkg == null) return null;
        if (Build.VERSION.SDK_INT >= 28 && pkg.signingInfo != null) {
            SigningInfo si = pkg.signingInfo;
            Signature[] sigs = si.hasMultipleSigners()
                    ? si.getApkContentsSigners()
                    : si.getSigningCertificateHistory();
            if (sigs != null && sigs.length > 0) {
                return new HashSet<>(Arrays.asList(sigs));
            }
        }
        if (pkg.signatures != null && pkg.signatures.length > 0) {
            return new HashSet<>(Arrays.asList(pkg.signatures));
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private boolean matchesInstallation(File apkFile, long expectedVersion) {
        try {
            PackageManager pm = getPackageManager();
            int flags = Build.VERSION.SDK_INT >= 28
                    ? PackageManager.GET_SIGNING_CERTIFICATES
                    : PackageManager.GET_SIGNATURES;

            PackageInfo archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
            if (archive == null && Build.VERSION.SDK_INT >= 28) {
                archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), PackageManager.GET_SIGNATURES);
            }
            if (archive == null
                    || !getPackageName().equals(archive.packageName)
                    || version(archive) != expectedVersion
                    || expectedVersion <= installed) {
                return false;
            }
            Set<Signature> archiveSigs = extractSignatures(archive);
            if (archiveSigs == null || archiveSigs.isEmpty()) {
                return false;
            }

            PackageInfo current = pm.getPackageInfo(getPackageName(), flags);
            Set<Signature> currentSigs = extractSignatures(current);
            if ((currentSigs == null || currentSigs.isEmpty()) && Build.VERSION.SDK_INT >= 28) {
                current = pm.getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
                currentSigs = extractSignatures(current);
            }
            return currentSigs != null && currentSigs.equals(archiveSigs);
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static long version(PackageInfo pi) {
        return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private long pending() {
        long p = preferences.getLong("pending", 0L);
        if (p <= installed) {
            return 0L;
        }
        File file = UpdateProvider.apk(this, p);
        if (!file.isFile()) {
            preferences.edit().remove("pending").apply();
            validatedPending = -1L;
            validatedModified = -1L;
            return 0L;
        }
        long mod = file.lastModified();
        if (validatedPending != p || validatedModified != mod) {
            if (!matchesInstallation(file, p)) {
                file.delete();
                preferences.edit().remove("pending").apply();
                validatedPending = -1L;
                validatedModified = -1L;
                return 0L;
            }
            validatedPending = p;
            validatedModified = mod;
        }
        return p;
    }

    private void pruneInstalledFiles() {
        File[] files = UpdateProvider.directory(this).listFiles();
        if (files == null) return;
        for (File file : files) {
            String name = file.getName();
            if (name.startsWith("clima-") && name.endsWith(".tmp.apk")) {
                if (!working) file.delete();
            } else if (name.matches(UpdateProvider.APK_NAME_PATTERN)) {
                try {
                    long ver = Long.parseLong(name.substring(15, name.length() - 4));
                    if (ver <= installed) {
                        file.delete();
                    }
                } catch (NumberFormatException ignored) {}
            }
        }
    }

    private void pruneOlderPendingFiles(long keepVersion) {
        File[] files = UpdateProvider.directory(this).listFiles();
        if (files == null) return;
        for (File file : files) {
            String name = file.getName();
            if (name.matches(UpdateProvider.APK_NAME_PATTERN)) {
                try {
                    long ver = Long.parseLong(name.substring(15, name.length() - 4));
                    if (ver < keepVersion) {
                        file.delete();
                    }
                } catch (NumberFormatException ignored) {}
            }
        }
    }

    private void announcePending(boolean justDownloaded) {
        long p = pending();
        if (!canShowUi() || p <= installed || prompted == p) return;
        if (dialog != null && dialog.isShowing()) return;

        prompted = p;
        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle("Atualização pronta")
                .setMessage(justDownloaded
                        ? "O download foi concluído. Confirme a instalação para atualizar o Clima Juazeiro."
                        : "Uma versão já baixada está pronta para instalar.")
                .setNegativeButton("Mais tarde", null)
                .setPositiveButton("Instalar", (d, which) -> launchInstaller(p));

        dialog = builder.create();
        dialog.setOnDismissListener(d -> {
            if (dialog == d) dialog = null;
        });
        dialog.show();
    }

    private void launchInstaller(long versionCode) {
        if (!canShowUi() || pending() != versionCode) return;
        prompted = versionCode;

        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            AlertDialog.Builder builder = new AlertDialog.Builder(this)
                    .setTitle("Permitir a instalação")
                    .setMessage("No Android, permita instalar aplicativos desta fonte para continuar.")
                    .setNegativeButton("Mais tarde", null)
                    .setPositiveButton("Abrir configurações", (d, which) -> {
                        settingsVersion = versionCode;
                        try {
                            Intent intent = new Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName())
                            );
                            startActivity(intent);
                        } catch (ActivityNotFoundException e) {
                            settingsVersion = -1L;
                            toast("Abra as configurações do Android para permitir a instalação.");
                        }
                    });
            dialog = builder.create();
            dialog.setOnDismissListener(d -> {
                if (dialog == d) dialog = null;
            });
            dialog.show();
            return;
        }

        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(UpdateProvider.uri(versionCode), UpdateProvider.MIME);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException e) {
            toast("Não foi possível abrir o instalador do Android.");
        }
    }

    private void toast(String message) {
        if (canShowUi()) {
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
        }
    }
}
