# Shongi

An Aethermind Hackathon 2026 project. Shongi (সঙ্গী, "companion") is a Bangla, voice-first care app for elderly parents in Bangladesh, with a family view for children who live far away.

**Live prototype:** https://sabbirx06.github.io/Shongi-app/

## What it does

- **Companion:** choose a girl or boy companion.
- **Medicines:** a full-screen Bangla reminder with "taken" and "remind me later".
- **Check-in and SOS:** a worrying answer or the SOS button raises an alert in the family view.
- **Bazar:** say or type a grocery list, then call a shop (Shwapno, Meena Bazar, Arogga).
- **Talk and games:** scripted companion replies and short memory, proverb and song games.
- **Family view** (`#family`): today's doses, the last seven days, alerts with location, emergency profile and grocery list.

## About this prototype

It is frontend only: no server, no accounts. Everything is stored in your browser (`localStorage`), so the family view updates only in another tab or window of the **same browser**. Nobody is actually notified. Medicine scanning is a demo with sample strips, and companion replies are scripted. The sample names and health details are made up.

Voice input uses the browser's speech recognition (best in Chrome, may send audio to the browser vendor). Spoken Bangla depends on a Bangla voice being available on the device. Every voice feature has a tap or typing alternative.

## Run locally

Any static file server works. From the repository root:

```sh
python -m http.server 8000
```

Then open http://localhost:8000/. Logic tests need only Node:

```sh
node --test tests/store.test.mjs
```

## Credits

- Companion portraits were generated with AI in Figma.
- [Hind Siliguri](https://fonts.google.com/specimen/Hind+Siliguri) and [Inter](https://fonts.google.com/specimen/Inter) from Google Fonts (SIL Open Font License).

## License

[MIT](LICENSE)
