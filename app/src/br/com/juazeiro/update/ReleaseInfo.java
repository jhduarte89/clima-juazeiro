package br.com.juazeiro.update;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;
import java.util.regex.Pattern;

final class ReleaseInfo {

    static final String PACKAGE = "br.com.juazeiro.clima.dengue";
    static final String ROOT = "https://raw.githubusercontent.com/jhduarte89/clima-juazeiro/";
    static final String INDEX = ROOT + "main/update.json";
    static final long MAX_APK = 40L * 1024L * 1024L;

    private static final Pattern SEMVER = Pattern.compile("[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}");
    private static final Pattern HASH = Pattern.compile("[0-9a-f]{64}");

    final int versionCode;
    final String version;
    final String sha256;
    final long bytes;

    private ReleaseInfo(int versionCode, String version, String sha256, long bytes) {
        this.versionCode = versionCode;
        this.version = version;
        this.sha256 = sha256;
        this.bytes = bytes;
    }

    static ReleaseInfo parse(String json) throws JSONException {
        JSONObject obj = new JSONObject(json);
        if (obj.getInt("schema") != 1 || !PACKAGE.equals(obj.getString("package"))) {
            throw new IllegalArgumentException("Canal desconhecido.");
        }
        int versionCode = obj.getInt("versionCode");
        String version = obj.getString("version").trim();
        String sha256 = obj.getString("sha256").trim().toLowerCase(Locale.ROOT);
        long bytes = obj.getLong("bytes");
        if (versionCode < 1
                || !SEMVER.matcher(version).matches()
                || !HASH.matcher(sha256).matches()
                || bytes < 1L
                || bytes > MAX_APK) {
            throw new IllegalArgumentException("Dados de versão inválidos.");
        }
        return new ReleaseInfo(versionCode, version, sha256, bytes);
    }

    String downloadUrl() {
        String tag = "v" + version;
        return ROOT + tag + "/downloads/" + tag + "/Clima-Juazeiro-" + tag + "-Dengue.apk";
    }
}
