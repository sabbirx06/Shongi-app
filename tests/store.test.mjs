import test from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../store.js';

const noon = new Date(2026, 11, 4, 14, 0);

test('sample day has two doses taken and one due', () => {
  const state = store.seed(noon);
  assert.equal(store.todaysDoses(state, noon).filter(dose => dose.taken).length, 2);
  assert.equal(store.dueDose(state, noon).id, 'napa');
});

test('snooze hides the reminder for ten minutes, taking it clears it', () => {
  const state = store.seed(noon);
  store.snooze(state, 'napa', noon);
  assert.equal(store.dueDose(state, noon), undefined);
  assert.equal(store.dueDose(state, new Date(noon.getTime() + 11 * 60_000)).id, 'napa');
  store.markTaken(state, 'napa', noon);
  assert.equal(store.nextDose(state, noon).id, 'atorva');
});

test('week marks full, partial and unfinished days', () => {
  assert.deepEqual(store.week(store.seed(noon), noon).map(day => day.status), ['all', 'all', 'all', 'some', 'all', 'all', 'some']);
});

test('spoken lists split on separators only', () => {
  assert.deepEqual(store.parseItems('৫ কেজি চাল, ডিম আর দুধ এবং চিনি'), ['৫ কেজি চাল', 'ডিম', 'দুধ', 'চিনি']);
  assert.deepEqual(store.parseItems('আরবি খেজুর'), ['আরবি খেজুর']);
  assert.deepEqual(store.parseItems('  , '), []);
});

test('health concerns are recognised', () => {
  assert.equal(store.healthConcern('আমার শ্বাস নিতে কষ্ট হচ্ছে'), 'urgent');
  assert.equal(store.healthConcern('মাথা ঘুরছে'), 'unwell');
  assert.equal(store.healthConcern('ভালো নেই'), 'unwell');
  assert.equal(store.healthConcern('ভালো আছি'), null);
});

test('state survives a save and load, and bad data falls back to a sample', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const state = store.seed(noon);
  state.companion = 'boy';
  store.save(state, storage);
  assert.equal(store.load(storage).companion, 'boy');
  memory.set(store.KEY, '{broken');
  assert.equal(store.load(storage).companion, null);
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  store.save(state, blocked);
  assert.equal(store.load(blocked, state), state);
});
