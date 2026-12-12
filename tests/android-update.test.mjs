import assert from 'node:assert/strict';
import test from 'node:test';
import { installedAndroidVersion, updateDownload } from '../src/android-update.ts';

test('the original APK gets an update prompt and desktop browsers stay outside the Android flow', () => {
  assert.equal(installedAndroidVersion('Mozilla/5.0', true), 1);
  assert.equal(installedAndroidVersion('Mozilla/5.0 ShongiAndroid/3', true), 3);
  assert.equal(installedAndroidVersion('Mozilla/5.0 ShongiAndroid/3', false), 3);
  assert.equal(installedAndroidVersion('Mozilla/5.0', false), undefined);
});

test('an update requires a newer version and a GitHub test-release APK link', () => {
  const downloadUrl = 'https://github.com/sabbirx06/Shongi-app/releases/download/v1.0.0-test.2/shongi.apk';
  const release = { versionCode: 3, downloadUrl };
  assert.equal(updateDownload(1, release), downloadUrl);
  assert.equal(updateDownload(3, release), undefined);
  assert.equal(updateDownload(4, release), undefined);
  assert.equal(updateDownload(1, {}), undefined);
  assert.equal(updateDownload(1, { ...release, downloadUrl: 'https://example.com/shongi.apk' }), undefined);
});

test('the update prompt offers installation on APKs with a native installer', async t => {
  const downloadUrl = 'https://github.com/sabbirx06/Shongi-app/releases/download/v1.0.0-test.3/shongi.apk';
  const link = { dataset: { en: 'Download update' } };
  let promptShown;
  const opened = new Promise(resolve => { promptShown = resolve; });
  const dialog = { querySelector: () => link, querySelectorAll: () => [link], showModal: promptShown };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ versionCode: 4, downloadUrl }) }));
  const navigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 ShongiAndroid/3 ShongiInAppUpdate' } });
  globalThis.window = {};
  globalThis.document = { querySelector: selector => selector === '#android-update' ? dialog : null,
    documentElement: { lang: 'en' }, addEventListener() {} };
  t.after(() => {
    Object.defineProperty(globalThis, 'navigator', navigator);
    delete globalThis.window;
    delete globalThis.document;
  });
  await import('../src/android-update.ts?installer');
  await opened;
  assert.equal(link.href, downloadUrl);
  assert.equal(link.textContent, 'Install update');
});
