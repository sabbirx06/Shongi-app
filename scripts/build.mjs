import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';

const publicConfig = {
  url: process.env.SHONGI_SUPABASE_URL ?? '',
  key: process.env.SHONGI_SUPABASE_PUBLISHABLE_KEY ?? '',
  vapid: process.env.SHONGI_VAPID_PUBLIC_KEY ?? '',
  ai: process.env.SHONGI_ENABLE_AI === 'true',
};
const tag = process.env.SHONGI_ANDROID_RELEASE_TAG;
let androidUpdate = {};
if (tag) {
  const repository = process.env.GITHUB_REPOSITORY ?? '';
  const versionCode = Number(process.env.GITHUB_RUN_NUMBER);
  if (!/^v\d+\.\d+\.\d+-test\.\d+$/.test(tag) || !/^[\w-]+\/[\w.-]+$/.test(repository) ||
      !Number.isInteger(versionCode) || versionCode < 2 || versionCode > 2100000000) {
    throw new Error('Invalid Android test release metadata.');
  }
  androidUpdate = { versionCode, downloadUrl: 'https://github.com/' + repository + '/releases/download/' + tag + '/shongi.apk' };
}
if (publicConfig.url) {
  const url = new URL(publicConfig.url);
  if (url.protocol !== 'https:' && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url.origin)) {
    throw new Error('Use HTTPS for the backend, or localhost for development.');
  }
  if (url.origin !== publicConfig.url || !publicConfig.key || /^(sb_secret_|service_role)/.test(publicConfig.key)) {
    throw new Error('Provide the Supabase origin and a public API key.');
  }
  if (publicConfig.key.startsWith('ey') && JSON.parse(Buffer.from(publicConfig.key.split('.')[1], 'base64url')).role !== 'anon') {
    throw new Error('Only the legacy anon JWT is safe for public builds.');
  }
}
await mkdir('dist', { recursive: true });
const assets = ['index.html', 'styles.css', 'manifest.webmanifest', 'images'];
for (const asset of assets) await cp(asset, 'dist/' + asset, { recursive: true });
const page = await readFile('index.html', 'utf8');
const policy = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; " +
  "font-src https://fonts.gstatic.com; img-src 'self' blob:; media-src 'self' blob:; " +
  "connect-src 'self' " + publicConfig.url + "; base-uri 'none'; form-action 'self'; object-src 'none'";
const meta = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
const worker = await readFile('sw.js', 'utf8');
const version = createHash('sha256').update(JSON.stringify(publicConfig)).update(page).update(worker);
const modules = new Map();
for (const file of (await readdir('src')).filter(name => name.endsWith('.ts') && !name.endsWith('.d.ts')).sort()) {
  const source = await readFile('src/' + file, 'utf8');
  modules.set('./' + file.replace(/\.ts$/, '.js'), stripTypeScriptTypes(source));
  version.update(file).update(source);
}
const assetsToCache = ['./styles.css', './manifest.webmanifest', './images/boy.webp', './images/girl.webp', './images/shongi-192.png', './images/shongi-512.png'];
for (const asset of assetsToCache) version.update(await readFile('dist/' + asset));
const buildId = version.digest('hex').slice(0, 16);
const appAssets = new Set(['./styles.css', './config.js', ...modules.keys()]);
const versioned = path => appAssets.has(path) ? path + '?v=' + buildId : path;
// New HTML must miss the previous service worker's cache for its scripts and styles.
const versionReferences = source => source.replace(/(["'])(\.\/[\w.-]+)\1/g,
  (_, quote, path) => quote + versioned(path) + quote);
await writeFile('dist/index.html', versionReferences(page).replace('<title>', meta + '\n  <title>'));
for (const [path, source] of modules) await writeFile('dist/' + path, versionReferences(source), 'utf8');
const shell = ['./', './index.html', ...assetsToCache, './config.js', ...modules.keys()].map(versioned);
await writeFile('dist/config.js', 'export default ' + JSON.stringify(publicConfig) + ';\n');
await writeFile('dist/android-update.json', JSON.stringify(androidUpdate) + '\n');
await writeFile('dist/sw.js', worker.replace('__SHONGI_CACHE__', 'shongi-' + buildId).replace('__SHONGI_SHELL__', JSON.stringify(shell)));
