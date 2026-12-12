import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('updated app assets bypass an earlier service worker cache', async t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const work = await mkdtemp(join(tmpdir(), 'shongi-build-'));
  t.after(() => rm(work, { recursive: true }));
  for (const path of ['src', 'images', 'index.html', 'styles.css', 'manifest.webmanifest', 'sw.js']) {
    await cp(join(root, path), join(work, path), { recursive: true });
  }
  const file = path => readFile(join(work, 'dist', path), 'utf8');
  const build = async () => {
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs')], { cwd: work });
    return Promise.all(['index.html', 'app.js', 'sw.js'].map(file));
  };
  const [oldPage] = await build();
  const model = join(work, 'src/model.ts');
  await writeFile(model, await readFile(model, 'utf8') + '\n// Feature update\n');
  const [page, app, worker] = await build();
  const path = (html, name) => html.match(new RegExp(`"(\\./${name}\\.js[^"\\s]*)"`))?.[1];
  const oldEntry = path(oldPage, 'app');
  const entry = path(page, 'app');
  assert.notEqual(entry, oldEntry);
  const suffix = entry.match(/\?v=[a-f0-9]{16}$/)?.[0];
  assert.ok(suffix, 'The new entry URL must miss the previous cache key');
  for (const asset of ['./app.js', './model.js', './config.js', './styles.css', './android-update.js']) {
    assert.ok(worker.includes(JSON.stringify(asset + suffix)), 'Precache ' + asset + ' for offline openings');
  }
  assert.ok(app.includes("'./model.js" + suffix + "'"));
  assert.ok(app.includes("'./config.js" + suffix + "'"));
  assert.ok(!worker.includes('android-update.json'), 'Release metadata must stay outside the precache');
});
