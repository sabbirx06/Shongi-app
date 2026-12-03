# Shongi

An Aethermind Hackathon 2026 project. Shongi is a Bangla, voice-first companion for elderly parents in Bangladesh: medicine reminders, daily check-ins, an emergency button, groceries and gentle memory games, with a family view for children who live far away.

**Live prototype:** https://sabbirx06.github.io/shongi-app/

## About this prototype

This is a frontend-only prototype. There is no server: accounts, medicine schedules, check-ins and dose confirmations are stored in your browser (`localStorage`) by `local-api.js`, so everything you add stays on your device. The Talk page uses scripted demo replies generated on the device.

Open the site to explore a sample day, or create an account to add your own medicines and check-ins.

## Run locally

Any static file server works. From the repository root:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000/.

## Credits

- Conversation clip by [Yan Krukau via Pexels](https://www.pexels.com/video/a-senior-couple-talking-while-holding-hands-6818204/), used under the [Pexels license](https://www.pexels.com/license/).
- [Three.js](https://threejs.org/) r180 (MIT) for the companion avatar.
- [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) font (SIL Open Font License).

## License

[MIT](LICENSE)
