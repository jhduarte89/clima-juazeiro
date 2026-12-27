package br.com.juazeiro.update;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

public final class UpdateProvider extends ContentProvider {

    static final String AUTHORITY = "br.com.juazeiro.clima.dengue.updates";
    static final String MIME = "application/vnd.android.package-archive";
    static final String APK_NAME_PATTERN = "Clima-Juazeiro-[0-9]{1,10}\\.apk";

    static File directory(Context context) {
        return new File(context.getFilesDir(), "app-updates");
    }

    static File apk(Context context, long versionCode) {
        return new File(directory(context), "Clima-Juazeiro-" + versionCode + ".apk");
    }

    static Uri uri(long versionCode) {
        return Uri.parse("content://" + AUTHORITY + "/Clima-Juazeiro-" + versionCode + ".apk");
    }

    private File resolve(Uri uri) {
        if (uri == null) {
            throw new IllegalArgumentException("Arquivo desconhecido.");
        }
        Context context = getContext();
        List<String> segments = uri.getPathSegments();
        if (context == null
                || !AUTHORITY.equals(uri.getAuthority())
                || segments == null
                || segments.size() != 1
                || !segments.get(0).matches(APK_NAME_PATTERN)) {
            throw new IllegalArgumentException("Arquivo desconhecido.");
        }
        return new File(directory(context), segments.get(0));
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        resolve(uri);
        return MIME;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) {
            throw new FileNotFoundException("Somente leitura.");
        }
        return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File file = resolve(uri);
        String[] cols = projection != null
                ? projection
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) {
                row[i] = file.getName();
            } else if (OpenableColumns.SIZE.equals(cols[i])) {
                row[i] = file.length();
            }
        }
        cursor.addRow(row);
        return cursor;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException();
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException();
    }
}
