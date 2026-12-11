# Shongi · সঙ্গী

Shongi is a Bangla-first care app for older adults and the family members they invite. The responsive web app and Android WebView use the same hosted build and Supabase data.

Parents manage medicine schedules, record Taken or Snooze, check in, and send an SOS. Linked family can review care activity, acknowledge alerts, and record a voice reminder. Bazar, Talk, Games, Read My Day, the food diary, and prescription photo review are available in the parent experience. Settings offers English and Bangla, larger text, higher contrast, and reduced motion.

## Run the web app

Use Node 24 or newer. Set `SHONGI_SUPABASE_URL` to the project origin and `SHONGI_SUPABASE_PUBLISHABLE_KEY` to its publishable key. Apply the migrations and configure Auth as described in the release guide.

```sh
npm test
npm run lint
npm run build
npm start
```

Open `http://127.0.0.1:8000/`. You can build without backend settings to inspect the sign-in and accessibility screens. Fresh accounts have empty care records.

See the [demo release guide](docs/demo-release.md) for Supabase, push, the hosted build, Android signing, and the two-account smoke test.

The companion portraits and original web styling come from the Shongi prototype. The app uses [Hind Siliguri](https://fonts.google.com/specimen/Hind+Siliguri) and [Inter](https://fonts.google.com/specimen/Inter). The source is distributed under the [MIT license](LICENSE).
