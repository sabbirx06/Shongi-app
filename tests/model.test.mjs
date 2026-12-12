import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, careSetupKey, dateKey, doseHistory, emptyCare, healthConcern, loadPreferences, mentionsMedicine, needsCareSetup, parseItems, todayDoses } from '../src/model.ts';

const medicine = {
  id: 'original', owner_id: 'parent', name: 'Example medicine', local_name: '',
  local_time: '08:00:00', zone: 'Asia/Dhaka', first_day: '2026-12-11', last_day: null,
};
const eightInDhaka = new Date('2026-12-11T02:00:00Z');

test('empty care and legacy preferences do not seed test medicines or profile details', () => {
  assert.deepEqual(todayDoses(emptyCare(), eightInDhaka), []);
  const prefs = loadPreferences({ getItem: key => key === 'shongi.v2' ? '{"companion":"boy","meds":["sample"]}' : null });
  assert.equal(prefs.companion, 'boy');
  assert.equal(emptyCare().profile.name, '');
});

test('care setup is tracked per account and linked family can go straight to the app', () => {
  const storage = new Map([[careSetupKey('returning-parent'), '1']]);
  const browser = { getItem: key => storage.get(key) ?? null };
  const links = [{ owner_id: 'new-parent', family_id: 'family', email: 'family@example.test', code: 'invite' }];
  assert.equal(needsCareSetup('new-parent', links, browser), true);
  assert.equal(needsCareSetup('returning-parent', links, browser), false);
  assert.equal(needsCareSetup('family', links, browser), false);
});

test('dose identity uses its schedule time zone, including across midnight', () => {
  assert.equal(dateKey(new Date('2026-12-10T18:00:00Z'), 'Asia/Dhaka'), '2026-12-11');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  const care = { ...emptyCare(), medicines: [medicine] };
  assert.equal(todayDoses(care, new Date(eightInDhaka - 1000))[0].due, false);
  const [due] = todayDoses(care, eightInDhaka);
  assert.equal(due.due, true);
  assert.equal(due.day, '2026-12-11');
});

test('snoozed doses are due again at the snooze boundary, and Taken remains confirmed', () => {
  const log = { medicine_id: medicine.id, day: '2026-12-11', snooze_until: '2026-12-11T02:10:00Z', taken_at: null };
  const care = { ...emptyCare(), medicines: [medicine], logs: [log] };
  assert.equal(todayDoses(care, eightInDhaka)[0].snoozed, true);
  assert.equal(todayDoses(care, new Date(log.snooze_until))[0].due, true);
  log.taken_at = '2026-12-11T02:11:00Z';
  assert.equal(todayDoses(care, new Date(log.taken_at))[0].taken, true);
  assert.equal(todayDoses(care, new Date(log.taken_at))[0].due, false);
});

test('revised schedules preserve historic doses and do not count twice', () => {
  const original = { ...medicine, last_day: '2026-12-11' };
  const revision = { ...medicine, id: 'new', first_day: '2026-12-12' };
  const care = { ...emptyCare(), medicines: [original, revision], logs: [
    { medicine_id: original.id, day: '2026-12-11', taken_at: eightInDhaka.toISOString(), snooze_until: null },
  ] };
  assert.deepEqual(todayDoses(care, eightInDhaka).map(dose => dose.id), ['original']);
  assert.deepEqual(doseHistory(care, '2026-12-12', 2), [
    { date: '2026-12-11', total: 1, taken: 1 }, { date: '2026-12-12', total: 1, taken: 0 },
  ]);
});

test('a midnight snooze keeps the previous dose identity', () => {
  const care = { ...emptyCare(), medicines: [{ ...medicine, local_time: '23:55:00' }], logs: [
    { medicine_id: medicine.id, day: '2026-12-11', taken_at: null, snooze_until: '2026-12-11T18:05:00Z' },
  ] };
  const doses = todayDoses(care, new Date('2026-12-11T18:05:00Z'));
  assert.deepEqual(doses.map(({ day, due }) => [day, due]), [['2026-12-11', true], ['2026-12-12', false]]);
});

test('spoken lists keep quantities and Bangla and English concerns are recognized', () => {
  assert.deepEqual(parseItems('৫ কেজি চাল, ডিম আর দুধ and tea'), ['৫ কেজি চাল', 'ডিম', 'দুধ', 'tea']);
  assert.deepEqual(parseItems('আরবি খেজুর'), ['আরবি খেজুর']);
  assert.equal(healthConcern('আমার শ্বাস নিতে কষ্ট হচ্ছে'), 'urgent');
  assert.equal(healthConcern('I am not well'), 'unwell');
  assert.equal(healthConcern('ভালো আছি'), null);
});

test('Talk recognizes medicine questions transcribed in Bangla and English', () => {
  for (const phrase of ['মেডিসিন কখন', 'হোয়েন ইজ মাই মেডিসিন', 'ওষুধ কখন?', 'ঔষধ কখন?', 'When are my medicines?']) {
    assert.equal(mentionsMedicine(phrase), true, phrase);
  }
  assert.equal(mentionsMedicine('আজ কী করলেন?'), false);
});
