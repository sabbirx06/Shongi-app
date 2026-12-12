# Shongi demo release

## Deploy the demo backend

Use an isolated Supabase project for judge accounts. Run `supabase link --project-ref <demo-ref>` and `supabase db push` from the repository root. Set the Auth Site URL to the chosen HTTPS app URL and allow the same URL as an email confirmation redirect. A user confirms their email and then signs in with their password on whichever device they want to use. A parent can share a family invitation link from Family view. The recipient uses the confirmed email named in that invitation.

Apply migrations to your local Supabase stack and run `psql <local-database-url> -v ON_ERROR_STOP=1 -f supabase/tests/care.sql` for the transactional care and permissions tests. The test rolls back its fixtures.

### Push

Generate a VAPID key pair for the app. Set the following Edge Function secrets with the Supabase CLI or dashboard.

| Secret | Value |
| --- | --- |
| `SHONGI_DISPATCH_SECRET` | A randomly generated secret shared with the scheduled SQL call |
| `SHONGI_VAPID_SUBJECT` | A contact URI such as `mailto:care@example.org` |
| `SHONGI_VAPID_PUBLIC_KEY` | VAPID public key |
| `SHONGI_VAPID_PRIVATE_KEY` | VAPID private key |
| `SHONGI_FCM_SERVICE_ACCOUNT` | JSON for a service account authorized to send FCM messages to the demo Firebase project |

Deploy `dispatch` with `supabase functions deploy dispatch`. Supabase provides the Edge Function's URL and service role environment variables. Enable `pg_cron` and `pg_net`, and create Vault secrets named `shongi_demo_url` and `shongi_dispatch_secret`. Use the Supabase project origin and the same dispatcher secret, respectively. Then schedule the call once per minute.

```sql
select cron.schedule('shongi-care-push', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'shongi_demo_url') || '/functions/v1/dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-shongi-dispatch', (select decrypted_secret from vault.decrypted_secrets where name = 'shongi_dispatch_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 45000
  );
$job$);
```

The alert receipt is the database timestamp. Family acknowledgement has a separate database timestamp. A push can arrive after receipt and depends on device settings and the push provider. An Android dose reminder uses the device's last synced schedule. Browser background dose reminders are outside this release. For browser push on iPhone, open the site from Safari, add it to the Home Screen, and enable push from Shongi Settings. [Supabase function scheduling](https://supabase.com/docs/guides/functions/schedule-functions) · [iPhone Web Push](https://webkit.org/blog/13878/)

### Optional AI Talk

Set `OPENAI_API_KEY`, `SHONGI_OPENAI_MODEL`, and `SHONGI_SITE_ORIGINS` in Edge Function secrets. The origins value is a comma-separated list of permitted HTTPS origins without paths. Run `supabase functions deploy talk`. Set `SHONGI_ENABLE_AI=true` when building the web app. Each user then chooses whether to enable it in Settings.

## Host the web build

Set `SHONGI_SUPABASE_URL`, `SHONGI_SUPABASE_PUBLISHABLE_KEY`, and `SHONGI_VAPID_PUBLIC_KEY` as repository Actions variables. Enable GitHub Actions as the Pages source. The **Publish Shongi test release** workflow uses the configured Pages URL to build the Android wrapper from the same commit as the hosted app. [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Publish to the test channel

Set these repository Actions secrets using Base64-encoded file contents. Keep the signing files private and reuse the same keystore for later test APKs.

| Secret | Source file |
| --- | --- |
| `SHONGI_FIREBASE_CONFIG_BASE64` | `android/app/google-services.json` |
| `SHONGI_ANDROID_KEYSTORE_BASE64` | `android/signing/shongi-demo.jks` |
| `SHONGI_ANDROID_SIGNING_PROPERTIES_BASE64` | `android/signing/keystore.properties` |

Keep `storeFile=signing/shongi-demo.jks` in the signing properties so it matches the CI path. With GitHub CLI installed and authenticated, add the secrets from the repository root.

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path android/app/google-services.json).Path)) | gh secret set SHONGI_FIREBASE_CONFIG_BASE64
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path android/signing/shongi-demo.jks).Path)) | gh secret set SHONGI_ANDROID_KEYSTORE_BASE64
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path android/signing/keystore.properties).Path)) | gh secret set SHONGI_ANDROID_SIGNING_PROPERTIES_BASE64
```

Run the workflow from `main` with an unused tag such as `v1.0.0-test.2`. It tests the web build, verifies the signed APK, and publishes it with its SHA-256 checksum as a [GitHub prerelease](https://github.com/sabbirx06/Shongi-app/releases). The workflow then deploys Pages, which can offer the APK to older installs once it is available. Open the website from the release notes and install `shongi.apk` on an Android phone. Use the linked parent and family accounts to check that activity syncs between them.

## Build and sign Android

1. Use JDK 17 or newer and Android SDK 36. Set `ANDROID_HOME` or create `android/local.properties` with your SDK path.
2. Add the Android app `app.shongi` to the demo Firebase project and save its downloaded client configuration to `android/app/google-services.json`.
3. Create or select the Shongi demo signing key. Copy `android/keystore.properties.example` to `android/signing/keystore.properties` and fill in the local values. Keep this directory private.
4. From `android/`, run `./gradlew :app:assembleDebug :app:lintDebug -PappUrl=https://YOUR_HOST/`. Run `./gradlew :app:assembleRelease :app:lintRelease -PappUrl=https://YOUR_HOST/` from the same commit used by the web build. On Windows, use `gradlew.bat`.
5. Verify `app/build/outputs/apk/release/app-release.apk` with `apksigner verify --print-certs`. Record the exact Git SHA, hosted URL, APK SHA-256, and device test results together.

A local debug build can use `adb reverse tcp:8000 tcp:8000` and the default `http://127.0.0.1:8000/` URL while `npm start` runs. Use the hosted URL for permission and delivery testing. The signed release requires HTTPS, Firebase client configuration, and the signing key. [Firebase Android setup](https://firebase.google.com/docs/android/setup) · [Android exact alarms](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms)

## Judge accounts and smoke test

Create one pair for judge use and a separate pair for destructive or repeatable smoke steps. With `SHONGI_DEMO_SERVICE_ROLE_KEY` and `SHONGI_DEMO_PUBLISHABLE_KEY` set locally for the isolated demo project, run the following once per pair. Create `.validation/` locally first and share the resulting judge credentials privately.

```sh
node scripts/demo-accounts.mjs https://DEMO-PROJECT.supabase.co .validation/judge-accounts.json
```

Run this journey twice using the same web commit. Use the signed APK for one parent run and the website for the other. Sign in as family on a separate device or browser profile.

1. Use an empty parent account to create an invitation and accept it with the verified family email, or use the provisioned pair to verify the existing link. Add a demo medicine, snooze it, then confirm it as Taken. Repeat the confirmation request using the same schedule and date. Verify one stored confirmation, then edit the schedule and check that the original history remains visible.
2. Save a check-in. Use SOS with the Internet disabled, verify the app says the alert has not reached the server, and keep the direct-call options visible. Reconnect and retry the same alert. Confirm that Family shows the receipt timestamp. Acknowledge it from Family and check that the parent sees the acknowledgement time.
3. On Android, schedule a dose a few minutes ahead and lock the phone. Repeat with the app closed. Verify the notification opens the correct dose. Snooze it and confirm that it appears again. Repeat with notifications denied and with exact alarms denied. Verify the Settings explanation. Check closed-app Family push and its notification tap on Android and a supported browser. Check iPhone Home Screen push when an iPhone is available.
4. Revoke family access. Confirm parent data disappears from the Family view and that a previously opened alert can no longer be acknowledged. Verify a new parent alert is never shown on the revoked account.
5. At a phone and desktop width, turn on larger Bangla text and check the sticky SOS and call controls. Try Bazar quantity and monthly readback, the pinned Talk composer, matching pairs, Read My Day, a family recording, food diary, and prescription photo review. Confirm a photo entry is saved only after its review checkbox is checked. Keep test emergency calls at the dialer screen.
6. On Android with gesture navigation turned on, open a second Shongi screen and swipe Back to return to the previous screen. When the WebView history is empty, verify Back returns to the previous task or Home.
7. Open an older signed Android build after publishing a new release. On builds with **Install update**, allow Shongi to install the APK if Android asks, then confirm the update in Android’s installer. Earlier builds use **Download update** in the browser once to get onto this update path. Open the updated app and confirm the prompt is gone and the account is still signed in.

Distribute the verified hosted URL, the signed APK from the same commit, and the untouched judge account pair.
