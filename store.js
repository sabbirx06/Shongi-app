// All data lives in this browser. Parent and family tabs share it through localStorage.
export const KEY = 'shongi.v2';

export const SHOPS = [
  { bn: 'স্বপ্ন', en: 'Shwapno', tel: '16469' },
  { bn: 'মীনা বাজার', en: 'Meena Bazar', tel: '01933117755' },
  { bn: 'আরোগ্য · ওষুধ', en: 'Arogga', tel: '09610016778' },
];

export const dateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const clock = (date = new Date()) => date.toTimeString().slice(0, 5);
const daysAgo = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function seed(now = new Date()) {
  const since = dateKey(daysAgo(now, 6));
  const meds = [
    { id: 'metformin', bn: 'মেটফরমিন ৫০০', en: 'Metformin 500', time: '08:00', since },
    { id: 'amlodipine', bn: 'অ্যামলোডিপিন ৫', en: 'Amlodipine 5', time: '09:00', since },
    { id: 'napa', bn: 'নাপা ৫০০', en: 'Napa 500', time: '13:00', since },
    { id: 'atorva', bn: 'অ্যাটরভা ১০', en: 'Atorvastatin 10', time: '21:00', since },
  ];
  const taken = {};
  for (let n = 1; n <= 6; n++) {
    const day = taken[dateKey(daysAgo(now, n))] = {};
    meds.slice(0, n === 3 ? 2 : meds.length).forEach(med => { day[med.id] = true; });
  }
  // At most two sample doses are pre-marked, so there is always something left to try.
  const today = taken[dateKey(now)] = {};
  meds.filter(med => med.time <= clock(now)).slice(0, 2).forEach(med => { today[med.id] = true; });
  return {
    companion: null,
    meds,
    taken,
    snooze: {},
    alerts: [],
    bazar: [],
    chat: [],
    profile: { name: 'আম্মা', parentPhone: '', familyPhone: '', blood: 'B+', allergy: 'Penicillin' },
  };
}

export function load(storage, fallback) {
  try {
    const state = JSON.parse((storage ?? localStorage).getItem(KEY));
    if (state?.meds && state.profile) return state;
  } catch { /* Use the fallback below. */ }
  return fallback ?? seed();
}

export function save(state, storage) {
  try { (storage ?? localStorage).setItem(KEY, JSON.stringify(state)); } catch { /* Blocked or full: keep this visit working. */ }
}

export function todaysDoses(state, now = new Date()) {
  const taken = state.taken[dateKey(now)] ?? {};
  return [...state.meds]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(med => ({ ...med, taken: Boolean(taken[med.id]), due: !taken[med.id] && med.time <= clock(now) }));
}

export const nextDose = (state, now = new Date()) => todaysDoses(state, now).find(dose => !dose.taken);

export const dueDose = (state, now = new Date()) =>
  todaysDoses(state, now).find(dose => dose.due && !(state.snooze[dose.id] > now.getTime()));

export function markTaken(state, id, now = new Date()) {
  (state.taken[dateKey(now)] ??= {})[id] = true;
  delete state.snooze[id];
}

export function snooze(state, id, now = new Date()) {
  state.snooze[id] = now.getTime() + 10 * 60_000;
}

export function week(state, now = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = daysAgo(now, 6 - index);
    const key = dateKey(date);
    const meds = state.meds.filter(med => med.since <= key);
    const count = meds.filter(med => state.taken[key]?.[med.id]).length;
    return { date, status: !count ? 'none' : count === meds.length ? 'all' : 'some' };
  });
}

// Only list separators split: "৫ কেজি চাল" must stay one item.
export const parseItems = text => String(text)
  .split(/[,\n।]|(?:^|\s)(?:আর|এবং|and)(?=\s|$)/)
  .map(item => item.trim())
  .filter(Boolean);

const breathless = /শ্বাস|দম বন্ধ|breath/i;
const unwell = /ভালো (?:নেই|না|লাগছে না)|খারাপ|ব্যথা|মাথা ?(?:ঘুর|ঘোর|ধর)|অসুস্থ|কষ্ট|বুক|dizzy|pain|not well|sick/i;

export function healthConcern(text) {
  const value = String(text).normalize('NFC');
  if (breathless.test(value)) return 'urgent';
  return unwell.test(value) ? 'unwell' : null;
}

export function addAlert(state, alert, now = new Date()) {
  const entry = { id: newId(), at: now.toISOString(), resolved: false, ...alert };
  state.alerts.unshift(entry);
  state.alerts.length = Math.min(state.alerts.length, 20);
  return entry;
}

export function reply(message) {
  const text = String(message).normalize('NFC');
  if (healthConcern(text)) return 'শুনে খারাপ লাগছে। একটু বিশ্রাম নিন। কষ্ট বাড়লে এখনই পরিবারের কাউকে ফোন করুন, বা জরুরি বোতাম চাপুন।';
  if (/ওষুধ|ঔষধ|medicine/i.test(text)) return 'ওষুধের তালিকা "ওষুধ" পাতায় আছে। খাওয়ার পর "খেয়েছি" চাপুন।';
  if (/একা|মন খারাপ|নিঃসঙ্গ|lonely/i.test(text)) return 'আমি আছি আপনার সাথে। আজ ছেলে বা মেয়েকে একবার ফোন করবেন?';
  if (/ভালো|আলহামদুলিল্লাহ|ঠিক আছি|fine|good/i.test(text)) return 'শুনে খুব ভালো লাগলো! আজ কি একটু হেঁটেছেন?';
  return 'আপনার কথা শুনছি। আরেকটু বলুন, আজ সারাদিন কী কী করলেন?';
}
