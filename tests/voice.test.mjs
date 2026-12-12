import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

test('Android Talk can listen and read aloud without browser speech APIs', async t => {
  const src = new URL('../src/', import.meta.url).href;
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(src) && specifier === './config.js') {
      return { url: 'data:text/javascript,export default {}', shortCircuit: true };
    }
    if (context.parentURL?.startsWith(src) && specifier.startsWith('./') && specifier.endsWith('.js')) {
      return next(specifier.slice(0, -3) + '.ts', context);
    }
    return next(specifier, context);
  } });
  const requests = [];
  let inputError;
  const bridge = { postMessage(message) {
    const request = JSON.parse(message);
    requests.push(request);
    this.onmessage({ data: JSON.stringify({ request: request.request, error: inputError,
      text: request.action === 'listen' ? 'আমি ভালো আছি' : undefined }) });
  } };
  const classes = new Set();
  const button = { classList: { add: value => classes.add(value), remove: value => classes.delete(value) } };
  const notice = {};
  let focused = false;
  const input = { focus() { focused = true; } };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 ShongiNativeVoice' } });
  t.mock.method(globalThis, 'setTimeout', () => 1);
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
  globalThis.window = { ShongiAndroid: bridge };
  globalThis.document = { querySelector: selector => ({ '#toast': notice, '.listening': button, '.type input': input })[selector] };
  t.after(() => {
    hooks.deregister();
    Object.defineProperty(globalThis, 'navigator', descriptor);
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
    delete globalThis.window;
    delete globalThis.document;
  });
  const { listen, speak } = await import('../src/ui.ts');
  let heard;
  listen(button, text => { heard = text; });
  speak('শুভ সকাল');
  await Promise.resolve();
  assert.equal(heard, 'আমি ভালো আছি');
  assert.deepEqual(requests.map(({ request, ...payload }) => payload), [
    { action: 'listen', language: 'bn' },
    { action: 'speak', language: 'bn', text: 'শুভ সকাল', lowPitch: false },
  ]);
  assert.equal(classes.size, 0);
  assert.equal(notice.textContent, undefined);
  inputError = 'Speech provider unavailable';
  listen(button, () => assert.fail('The unavailable provider must not submit text'));
  await Promise.resolve();
  assert.equal(classes.size, 0);
  assert.equal(focused, true);
});
