package app.shongi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.regex.Pattern;

final class AppUpdate {
    private static final String PENDING = "update-pending";
    private static final Pattern RELEASE = Pattern.compile("https://github\\.com/" +
        Pattern.quote(BuildConfig.UPDATE_REPOSITORY) + "/releases/download/v\\d+\\.\\d+\\.\\d+-test\\.\\d+/shongi\\.apk");
    private static final int MAX_BYTES = 32 * 1024 * 1024;
    private final Activity activity;
    private String pending;
    private AlertDialog progress;

    AppUpdate(Activity activity, Bundle state) {
        this.activity = activity;
        pending = state == null ? null : state.getString(PENDING);
    }

    static boolean isRelease(String url) { return RELEASE.matcher(url).matches(); }

    void start(String url, int settingsRequest) {
        if (!isRelease(url) || pending != null || progress != null) return;
        if (activity.getPackageManager().canRequestPackageInstalls()) {
            download(url);
            return;
        }
        pending = url;
        try {
            activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.fromParts("package", activity.getPackageName(), null)), settingsRequest);
        } catch (ActivityNotFoundException | SecurityException error) {
            pending = null;
            failed();
        }
    }

    void save(Bundle state) { state.putString(PENDING, pending); }

    void onPermissionReturn() {
        String url = pending;
        pending = null;
        if (url != null && isRelease(url) && activity.getPackageManager().canRequestPackageInstalls()) download(url);
    }

    private void download(String url) {
        progress = new AlertDialog.Builder(activity).setMessage(R.string.update_downloading).setCancelable(false).show();
        new Thread(() -> {
            File apk = new File(activity.getCacheDir(), "update/shongi.apk");
            boolean valid = false;
            try {
                Files.createDirectories(apk.getParentFile().toPath());
                downloadApk(url, apk);
                valid = isSignedUpgrade(apk);
            } catch (IOException | PackageManager.NameNotFoundException | IllegalArgumentException ignored) {}
            if (!valid) apk.delete();
            boolean verified = valid;
            activity.runOnUiThread(() -> {
                if (activity.isDestroyed() || activity.isFinishing()) return;
                progress.dismiss();
                progress = null;
                if (!verified) { failed(); return; }
                Uri content = FileProvider.getUriForFile(activity, activity.getPackageName() + ".photos", apk);
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(content, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                } catch (ActivityNotFoundException | SecurityException error) { failed(); }
            });
        }, "shongi-update").start();
    }

    private static void downloadApk(String link, File apk) throws IOException {
        URI url = URI.create(link);
        for (int attempt = 0; attempt < 3; attempt++) {
            HttpURLConnection connection = (HttpURLConnection) url.toURL().openConnection();
            try {
                connection.setConnectTimeout(10_000);
                connection.setReadTimeout(15_000);
                connection.setInstanceFollowRedirects(false);
                int status = connection.getResponseCode();
                if (status == HttpURLConnection.HTTP_OK) {
                    try (var input = connection.getInputStream(); var output = Files.newOutputStream(apk.toPath())) {
                        byte[] buffer = new byte[16_384];
                        long start = System.nanoTime();
                        int total = 0;
                        int count;
                        while ((count = input.read(buffer)) != -1) {
                            total += count;
                            if (total > MAX_BYTES || System.nanoTime() - start > 90_000_000_000L) throw new IOException("Update exceeds download limits");
                            output.write(buffer, 0, count);
                        }
                    }
                    return;
                }
                String location = connection.getHeaderField("Location");
                if (status < 300 || status >= 400 || location == null) break;
                url = url.resolve(location);
                if (!"https".equals(url.getScheme()) || url.getUserInfo() != null || url.getPort() != -1 ||
                    !("release-assets.githubusercontent.com".equals(url.getHost()) || "objects.githubusercontent.com".equals(url.getHost()))) break;
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException("Release asset unavailable");
    }

    private boolean isSignedUpgrade(File apk) throws PackageManager.NameNotFoundException {
        PackageManager packages = activity.getPackageManager();
        PackageInfo installed = packages.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo candidate = packages.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNING_CERTIFICATES);
        return candidate != null && installed.packageName.equals(candidate.packageName) &&
            candidate.getLongVersionCode() > installed.getLongVersionCode() && installed.signingInfo != null &&
            candidate.signingInfo != null && Arrays.equals(installed.signingInfo.getApkContentsSigners(),
                candidate.signingInfo.getApkContentsSigners());
    }

    private void failed() {
        new AlertDialog.Builder(activity).setMessage(R.string.update_failed).setPositiveButton(android.R.string.ok, null).show();
    }
}
