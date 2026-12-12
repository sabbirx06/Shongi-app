package app.shongi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

public final class MainActivity extends Activity {
    private static final URI HOME = URI.create(BuildConfig.APP_URL);
    private static final int DEFAULT_PORT = HOME.getScheme().equals("https") ? 443 : 80;
    private static final int PORT = HOME.getPort() == -1 ? DEFAULT_PORT : HOME.getPort();
    private static final String ORIGIN = HOME.getScheme() + "://" + HOME.getHost() + (PORT == DEFAULT_PORT ? "" : ":" + PORT);
    private static final int NOTIFICATIONS = 11;
    private static final int MICROPHONE = 12;
    private static final int PHOTO = 13;
    private static final int INSTALL_PERMISSION = 14;
    private static final int VOICE_INPUT = 15;
    private WebView web;
    private AppUpdate update;
    private OnBackInvokedCallback webBack;
    private View retry;
    private PermissionRequest microphone;
    private record PushPermission(JavaScriptReplyProxy reply, JSONObject result) {}
    private record VoiceInput(JavaScriptReplyProxy reply, JSONObject result) {}
    private PushPermission pushPermission;
    private VoiceInput voiceInput;
    private TextToSpeech speech;
    private final CompletableFuture<Boolean> speechReady = new CompletableFuture<>();
    private ValueCallback<Uri[]> chooser;
    private Uri captured;
    private File capturedFile;
    private boolean firebase;
    private String startUrl;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        update = new AppUpdate(this, savedState);
        File[] photos = new File(getCacheDir(), "prescription").listFiles((dir, name) -> name.startsWith("capture-") && name.endsWith(".jpg"));
        if (photos != null) for (File photo : photos) {
            if (photo.lastModified() < System.currentTimeMillis() - 86_400_000) photo.delete();
        }
        firebase = !FirebaseApp.getApps(this).isEmpty();
        Reminders.channels(this);
        web = new WebView(this);
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() +
            " ShongiAndroid/" + BuildConfig.VERSION_CODE + " ShongiInAppUpdate ShongiNativeVoice");
        speech = new TextToSpeech(this, status -> web.post(() -> speechReady.complete(status == TextToSpeech.SUCCESS)));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "ShongiAndroid", Set.of(ORIGIN), (view, message, origin, main, reply) -> {
                if (main && sameOrigin(origin) && containsPage(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) {
                    String json = message.getData();
                    if (json != null && json.length() <= 512_000) receive(json, reply);
                }
            });
        }
        web.setWebViewClient(new WebViewClient() {
            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                updateBackNavigation();
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return true;
                Uri url = request.getUrl();
                if (containsPage(url)) return false;
                if (AppUpdate.isRelease(url.toString())) {
                    if (request.hasGesture() && view.getUrl() != null && containsPage(Uri.parse(view.getUrl()))) {
                        update.start(url.toString(), INSTALL_PERMISSION);
                    }
                    return true;
                }
                String scheme = url.getScheme();
                try {
                    if ("tel".equals(scheme) && url.getSchemeSpecificPart().matches("\\+?[0-9]{3,24}")) {
                        startActivity(new Intent(Intent.ACTION_DIAL, url));
                    } else if ("https".equals(scheme) && url.getHost() != null && url.getUserInfo() == null) {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    }
                } catch (ActivityNotFoundException ignored) {}
                return true;
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                web.setVisibility(View.INVISIBLE);
                retry.setVisibility(View.VISIBLE);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!sameOrigin(request.getOrigin()) || !containsPage(Uri.parse(web.getUrl() == null ? "" : web.getUrl()))
                    || request.getResources().length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(request.getResources()[0])) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(request.getResources());
                    return;
                }
                if (microphone != null) microphone.deny();
                microphone = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE);
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (microphone == request) microphone = null;
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!containsPage(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) {
                    callback.onReceiveValue(null);
                    return true;
                }
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                clearPhoto();
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                Intent combined = Intent.createChooser(pick, getString(R.string.select_photo));
                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                if (camera.resolveActivity(getPackageManager()) != null) {
                    try {
                        File folder = new File(getCacheDir(), "prescription");
                        if (folder.isDirectory() || folder.mkdir()) {
                            capturedFile = File.createTempFile("capture-", ".jpg", folder);
                            captured = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".photos", capturedFile);
                            camera.putExtra(MediaStore.EXTRA_OUTPUT, captured);
                            camera.setClipData(android.content.ClipData.newRawUri("", captured));
                            camera.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                            combined.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                        }
                    } catch (IOException ignored) {}
                }
                try { startActivityForResult(combined, PHOTO); }
                catch (ActivityNotFoundException ignored) { chooser.onReceiveValue(null); chooser = null; clearPhoto(); }
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        LinearLayout message = new LinearLayout(this);
        message.setOrientation(LinearLayout.VERTICAL);
        message.setGravity(android.view.Gravity.CENTER);
        message.setPadding(32, 32, 32, 32);
        TextView notice = new TextView(this);
        notice.setText(R.string.server_unavailable);
        Button again = new Button(this);
        again.setText(R.string.retry);
        again.setOnClickListener(view -> load(startUrl));
        message.addView(notice);
        message.addView(again);
        root.addView(message);
        retry = message;
        setContentView(root);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        if (savedState != null && web.restoreState(savedState) != null) {
            startUrl = BuildConfig.APP_URL;
            retry.setVisibility(View.GONE);
            updateBackNavigation();
        } else load(target(getIntent()));
    }

    private void receive(String json, JavaScriptReplyProxy reply) {
        JSONObject result = new JSONObject();
        try {
            JSONObject request = new JSONObject(json);
            result.put("request", request.getInt("request"));
            String action = request.getString("action");
            boolean hasNotifications = Reminders.notifications(this);
            result.put("notifications", hasNotifications).put("exact", Reminders.exact(this)).put("fcm", firebase);
            switch (action) {
                case "status": break;
                case "listen":
                    if (voiceInput != null) throw new IllegalArgumentException("Voice input already open");
                    startActivityForResult(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, speechLanguage(request.getString("language")))
                        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1), VOICE_INPUT);
                    voiceInput = new VoiceInput(reply, result);
                    return;
                case "speak":
                    speak(request, reply, result);
                    return;
                case "schedule": Reminders.replace(this, request); break;
                case "clear":
                    Reminders.clear(this);
                    clearPhoto();
                    if (firebase) FirebaseMessaging.getInstance().deleteToken();
                    break;
                case "clear-photo": clearPhoto(); break;
                case "alarm-settings":
                    if (Build.VERSION.SDK_INT >= 31 && !Reminders.exact(this)) {
                        startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
                    }
                    break;
                case "enable-push":
                    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        pushPermission = new PushPermission(reply, result);
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
                        return;
                    }
                    if (!hasNotifications) {
                        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                        break;
                    }
                    // Fall through to token lookup when notifications are allowed.
                case "token":
                    if (firebase && hasNotifications) {
                        replyWithToken(reply, result);
                        return;
                    }
                    break;
                default: return;
            }
        } catch (JSONException | IllegalArgumentException | ActivityNotFoundException error) {
            try { result.put("error", "Android action could not be completed."); } catch (JSONException ignored) {}
        }
        reply.postMessage(result.toString());
    }

    private static String speechLanguage(String language) {
        if ("bn".equals(language)) return "bn-BD";
        if ("en".equals(language)) return "en-US";
        throw new IllegalArgumentException("Unsupported speech language");
    }

    private void speak(JSONObject request, JavaScriptReplyProxy reply, JSONObject result) throws JSONException {
        String text = request.getString("text");
        Locale language = Locale.forLanguageTag(speechLanguage(request.getString("language")));
        float pitch = request.optBoolean("lowPitch") ? 0.85f : 1.1f;
        if (text.trim().isEmpty() || text.length() > TextToSpeech.getMaxSpeechInputLength()) throw new IllegalArgumentException("Invalid speech text");
        speechReady.thenAccept(ready -> {
            if (isDestroyed() || isFinishing()) return;
            boolean spoken = false;
            if (ready && speech.setLanguage(language) >= TextToSpeech.LANG_AVAILABLE) {
                speech.setPitch(pitch);
                speech.setSpeechRate(0.9f);
                spoken = speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, result.optString("request")) == TextToSpeech.SUCCESS;
            }
            try {
                if (!spoken) result.put("error", "Android speech is unavailable for this language.");
                reply.postMessage(result.toString());
            } catch (JSONException ignored) {}
        });
    }

    private void replyWithToken(JavaScriptReplyProxy reply, JSONObject result) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            try {
                if (task.isSuccessful()) result.put("token", task.getResult());
                else result.put("error", "Firebase could not register this device.");
                reply.postMessage(result.toString());
            } catch (JSONException ignored) {}
        });
    }

    private static boolean sameOrigin(Uri uri) {
        return HOME.getScheme().equals(uri.getScheme()) && HOME.getHost().equalsIgnoreCase(uri.getHost())
            && uri.getUserInfo() == null && (uri.getPort() == -1 ? DEFAULT_PORT : uri.getPort()) == PORT;
    }

    private static boolean containsPage(Uri uri) {
        String path = uri.getEncodedPath();
        return sameOrigin(uri) && path != null && (path.equals(HOME.getRawPath()) || path.equals(HOME.getRawPath() + "index.html"));
    }

    private static String target(Intent intent) {
        Uri uri = intent.getData();
        if (uri != null && containsPage(uri)) {
            String hash = uri.getFragment();
            String id = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
            if (hash != null && (hash.matches("family/" + id + "/" + id) || hash.matches("reminder/" + id + "/[0-9]{4}-[0-9]{2}-[0-9]{2}"))) return BuildConfig.APP_URL + "#" + hash;
        }
        return BuildConfig.APP_URL;
    }

    private void load(String url) {
        startUrl = url;
        retry.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(url);
    }

    private void clearPhoto() {
        if (captured != null) revokeUriPermission(captured, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if (capturedFile != null) capturedFile.delete();
        captured = null;
        capturedFile = null;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == INSTALL_PERMISSION) update.onPermissionReturn();
        if (request == VOICE_INPUT && voiceInput != null) {
            VoiceInput input = voiceInput;
            voiceInput = null;
            List<String> matches = result == RESULT_OK && data != null ?
                data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            try {
                if (matches != null && !matches.isEmpty() && matches.get(0) != null) input.result.put("text", matches.get(0));
                else if (result != RESULT_CANCELED) input.result.put("error", "Android voice input did not recognize speech.");
                input.reply.postMessage(input.result.toString());
            } catch (JSONException ignored) {}
        }
        if (request != PHOTO || chooser == null) return;
        Uri selected = result != RESULT_OK ? null : data != null && data.getData() != null ? data.getData() : captured;
        chooser.onReceiveValue(selected == null ? null : new Uri[]{selected});
        chooser = null;
        if (selected == null || !selected.equals(captured)) clearPhoto();
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == MICROPHONE && microphone != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED
                && containsPage(Uri.parse(web.getUrl() == null ? "" : web.getUrl()))) microphone.grant(microphone.getResources());
            else microphone.deny();
            microphone = null;
        }
        if (request == NOTIFICATIONS) {
            Reminders.replan(this, false);
            PushPermission pending = pushPermission;
            pushPermission = null;
            if (pending == null) return;
            boolean allowed = Reminders.notifications(this);
            try { pending.result.put("notifications", allowed); } catch (JSONException ignored) {}
            if (allowed && firebase) replyWithToken(pending.reply, pending.result);
            else pending.reply.postMessage(pending.result.toString());
        }
    }

    @Override protected void onResume() { super.onResume(); Reminders.replan(this, false); }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); load(target(intent)); }
    @Override protected void onSaveInstanceState(Bundle state) {
        update.save(state);
        web.saveState(state);
        super.onSaveInstanceState(state);
    }

    private void updateBackNavigation() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        if (web.canGoBack()) {
            if (webBack != null) return;
            webBack = web::goBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, webBack);
        } else if (webBack != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(webBack);
            webBack = null;
        }
    }

    @SuppressLint("GestureBackNavigation") // The WebView uses this path on Android 12 and earlier.
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && webBack != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(webBack);
        }
        clearPhoto();
        speech.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
