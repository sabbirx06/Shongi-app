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
