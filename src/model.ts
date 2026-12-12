export type Medicine = {
  id: string; owner_id: string; name: string; local_name: string; local_time: string;
  zone: string; first_day: string; last_day: string | null;
};
export type DoseLog = { medicine_id: string; day: string; taken_at: string | null; snooze_until: string | null };
export type Profile = { id?: string; name: string; parent_phone: string; family_phone: string; blood: string; allergy: string };
export type FamilyLink = { owner_id: string; email: string; code: string; family_id: string | null };
export type Alert = { id: string; owner_id: string; kind: 'sos' | 'checkin'; text: string; received_at: string; acknowledged_at: string | null };
export type Checkin = { id: string; text: string; level: 'fine' | 'unwell' | 'urgent'; received_at: string };
export type Grocery = { id: string; name: string; quantity: string; monthly: boolean };
export type Food = { id: string; day: string; text: string };
export type Care = { profile: Profile; medicines: Medicine[]; logs: DoseLog[]; alerts: Alert[]; checkins: Checkin[]; groceries: Grocery[] };
export type Preferences = { language: 'bn' | 'en'; large: boolean; contrast: boolean; motion: boolean; companion: 'girl' | 'boy' | null; ai: boolean };
export const emptyProfile: Profile = { name: '', parent_phone: '', family_phone: '', blood: '', allergy: '' };
export const emptyCare = (): Care => ({ profile: { ...emptyProfile }, medicines: [], logs: [], alerts: [], checkins: [], groceries: [] });
export const defaults: Preferences = { language: 'bn', large: false, contrast: false, motion: false, companion: null, ai: false };
export const KEY = 'shongi.v2';
// shortcut: completion is stored per browser, move it to the profile if it needs to follow the account across devices.
export const careSetupKey = (user: string) => 'shongi.care-setup.' + user;
export function needsCareSetup(user: string, links: FamilyLink[], storage: Pick<Storage, 'getItem'> = localStorage) {
  return !storage.getItem(careSetupKey(user)) && !links.some(link => link.family_id === user);
}
export const SHOPS = [
  { bn: 'স্বপ্ন', en: 'Shwapno', tel: '16469' },
  { bn: 'মীনা বাজার', en: 'Meena Bazar', tel: '01933117755' },
  { bn: 'আরোগ্য · ওষুধ', en: 'Arogga', tel: '09610016778' },
];

const zoned = new Map<string, Intl.DateTimeFormat>();
export function wallClock(now: Date, zone?: string) {
  const key = zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  let format = zoned.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('sv-SE', { timeZone: key, dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
    zoned.set(key, format);
  }
  const [day, time] = format.format(now).split(' ');
  return { day, time };
}
export function dateKey(date = new Date(), zone?: string) {
  return wallClock(date, zone).day;
}
export function addDays(day: string, amount: number) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
export function scheduled(medicine: Medicine, day: string) {
  return day >= medicine.first_day && (medicine.last_day === null || day <= medicine.last_day);
}
export function todayDoses(care: Care, now = new Date()) {
  return care.medicines.flatMap(medicine => {
    const { day, time } = wallClock(now, medicine.zone);
    const yesterday = addDays(day, -1);
    return [yesterday, day].flatMap(occurrence => {
      if (!scheduled(medicine, occurrence)) return [];
      const log = care.logs.find(row => row.medicine_id === medicine.id && row.day === occurrence);
      const snooze = Date.parse(log?.snooze_until ?? '');
      if (occurrence === yesterday && (!Number.isFinite(snooze) || dateKey(new Date(snooze), medicine.zone) !== day || log?.taken_at)) return [];
      const taken = Boolean(log?.taken_at);
      const snoozed = !taken && snooze > now.getTime();
      return [{ ...medicine, day: occurrence, taken, snoozed, due: !taken && !snoozed && (Number.isFinite(snooze) || medicine.local_time <= time) }];
    });
  }).sort((a, b) => a.day.localeCompare(b.day) || a.local_time.localeCompare(b.local_time));
}
export function doseHistory(care: Care, day: string, count = 7) {
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(day, index + 1 - count);
    const total = care.medicines.filter(medicine => scheduled(medicine, date)).length;
    const taken = care.logs.filter(row => row.day === date && row.taken_at).length;
    return { date, total, taken };
  });
}

export function loadPreferences(storage: Pick<Storage, 'getItem'> = localStorage): Preferences {
  try {
    const prior = JSON.parse(storage.getItem(KEY) || 'null');
    const prefs = JSON.parse(storage.getItem('shongi.preferences') || 'null');
    const companion = prefs?.companion ?? prior?.companion;
    return { language: prefs?.language === 'en' ? 'en' : 'bn',
      companion: companion === 'girl' || companion === 'boy' ? companion : null,
      large: prefs?.large === true, contrast: prefs?.contrast === true, motion: prefs?.motion === true, ai: prefs?.ai === true };
  } catch { return { ...defaults }; }
}

export const parseItems = (text: string) => text.split(/[,\n।]|(?:^|\s)(?:আর|এবং|and)(?=\s|$)/i).map(item => item.trim()).filter(Boolean);
export const mentionsMedicine = (text: string) => /ওষুধ|ঔষধ|মেডিসিন|\bmedicines?\b/i.test(text.normalize('NFC'));
export function healthConcern(text: string): 'urgent' | 'unwell' | null {
  const value = text.normalize('NFC');
  if (/শ্বাস|দম বন্ধ|breath/i.test(value)) return 'urgent';
  return /ভালো (?:নেই|না|লাগছে না)|খারাপ|ব্যথা|মাথা ?(?:ঘুর|ঘোর|ধর)|অসুস্থ|কষ্ট|বুক|dizzy|pain|not well|sick/i.test(value) ? 'unwell' : null;
}
export const isId = (value: string) => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
