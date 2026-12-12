import config from './config.js';
import * as api from './api.js';
import { icon } from './icons.js';
import { careSetupKey, emptyCare, healthConcern, isId, mentionsMedicine, needsCareSetup, parseItems, todayDoses } from './model.js';
import type { Checkin } from './model.js';
import { androidAlarmSettings, androidStatus, clearNotifications, enablePush, isAndroid, refreshNativePush, releasePhoto, syncNative } from './native.js';
import * as screens from './screens.js';
import type { ScreenState } from './screens.js';
import { gamesScreen, gameActions, closeGame } from './play.js';
import { $, applyPreferences, avatar, dateText, doseTime, esc, listen, prefs, speak, stopListening, t, tel, toast } from './ui.js';

const main = $('#main');
const dialog = $<HTMLDialogElement>('#dialog');
const state: ScreenState = {
  user: '', email: '', care: emptyCare(), familyCare: emptyCare(), familyOwner: '', links: [], food: [],
  reminderId: '', reminderDay: '', highlightedAlert: '', pendingInvite: '', status: '',
  android: null, pushOn: Boolean(localStorage.getItem('shongi.push.device')), chat: [],
};
const routes: Record<string, (state: ScreenState) => string> = {
  auth: screens.authScreen, setup: (view) => screens.setupScreen(view, location.hash === '#setup/contact'),
  home: screens.homeScreen, reminder: screens.reminderScreen,
  checkin: screens.checkinScreen, meds: screens.medsScreen, talk: screens.talkScreen, bazar: screens.bazarScreen,
  games: gamesScreen, family: screens.familyScreen, settings: screens.settingsScreen, food: screens.foodScreen,
};
const tabs = [
  ['home', 'home', 'হোম', 'Home'], ['games', 'game', 'খেলা', 'Games'], ['meds', 'pill', 'ওষুধ', 'Meds'],
  ['bazar', 'bowl', 'বাজার', 'Bazar'], ['talk', 'talk', 'কথা', 'Talk'],
];
const btn = screens.btn;
const link = screens.link;
const phoneKey = (owner: string) => 'shongi.family-phone.' + owner;
const inviteKey = 'shongi.pending-invite';
const sosKey = (owner: string) => 'shongi.sos.' + owner;

function parseRoute() {
  const [name, id, alert] = location.hash.slice(1).split('/');
  const family = name === 'family' && isId(id ?? '') ? id : '';
  if (family !== state.familyOwner) {
    state.familyOwner = family;
    state.familyCare = emptyCare();
  }
  state.highlightedAlert = family && isId(alert ?? '') ? alert : '';
  state.reminderId = name === 'reminder' && isId(id ?? '') ? id : '';
  state.reminderDay = name === 'reminder' && alert && /^\d{4}-\d{2}-\d{2}$/.test(alert) ? alert : '';
}
function route() {
  const name = location.hash.slice(1).split('/')[0];
  if (name === 'settings') return name;
  if (!state.user) return 'auth';
  if (name === 'family' || name === 'reminder') return name;
  if (needsCareSetup(state.user, state.links)) return 'setup';
  if (name === 'setup') return 'home';
  return Object.hasOwn(routes, name) && name !== 'auth' ? name : 'home';
}
function familyPhone() {
  return state.care.profile.family_phone || (state.user ? localStorage.getItem(phoneKey(state.user)) ?? '' : '');
}
let scrollToAlert = '';
function render() {
  const name = route();
  const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-a]');
  const open = Array.from(main.querySelectorAll<HTMLDetailsElement>('details[open][data-keep]'), el => el.dataset.keep);
  const bare = ['auth', 'setup', 'reminder', 'family'].includes(name);
  $('#app').className = 'app ' + (bare ? 'bare ' : '') + 'on-' + name;
  const nav = $('#nav');
  nav.hidden = bare;
  nav.innerHTML = '<a class="brand" href="#home">' + avatar() + '<span>Shongi · সঙ্গী</span></a>' +
    tabs.map(([key, glyph, bn, en]) => '<a class="tab tab-' + key + '" href="#' + key + '" ' +
      (key === name || (key === 'home' && name === 'checkin') ? 'aria-current="page"' : '') +
      '><span>' + icon(glyph) + '</span>' + t(bn, en) + '</a>').join('');
  const parent = state.familyOwner && tel(state.familyCare.profile.parent_phone);
  const family = tel(familyPhone());
  const call = parent ? t('অভিভাবককে ফোন করুন', 'Call parent') : family ? t('পরিবারকে ফোন করুন', 'Call family') : t('৯৯৯-এ ফোন করুন', 'Call 999');
  $('#tools').innerHTML = '<div class="tools-inner">' +
    (bare && state.user ? '<a href="#home">' + icon('home') + '<span>' + t('হোম', 'Home') + '</span></a>' : '') +
    (state.user ? '<a href="#family">' + icon('users') + '<span>' + t('পরিবার', 'Family') + '</span></a>' : '') +
    '<a href="#settings">' + t('সেটিংস', 'Settings') + '</a><a class="tool-call" href="' + (parent || family || 'tel:999') + '">' +
    icon('phone') + '<span>' + call + '</span></a><button type="button" class="tool-sos" data-a="sos">' + icon('alert') + ' SOS</button></div>';
  main.innerHTML = (state.status ? '<p class="connection" role="status">' + esc(state.status) + '</p>' : '') + routes[name](state);
  for (const key of open) if (key) main.querySelector('details[data-keep="' + CSS.escape(key) + '"]')?.setAttribute('open', '');
  if (focused?.dataset.a && !dialog.open) {
    const selector = '[data-a="' + CSS.escape(focused.dataset.a) + '"]' +
      (focused.dataset.id ? '[data-id="' + CSS.escape(focused.dataset.id) + '"]' : '');
    const replacement = document.querySelector<HTMLElement>(selector);
    if (name === 'games' && (!replacement || replacement.matches(':disabled'))) {
      main.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    } else replacement?.focus({ preventScroll: true });
  }
  const chat = main.querySelector<HTMLElement>('.chat');
  if (chat) chat.scrollTop = chat.scrollHeight;
  if (state.highlightedAlert && scrollToAlert !== state.highlightedAlert) {
    const alert = document.getElementById('alert-' + state.highlightedAlert);
    if (alert) { scrollToAlert = state.highlightedAlert; alert.scrollIntoView({ block: 'center' }); }
  }
}

function showDialog(title: string, contents: string) {
  dialog.innerHTML = '<div class="dialog-top"><h2 id="dialog-title">' + esc(title) + '</h2><button type="button" class="remove" data-a="close" aria-label="' +
    t('বন্ধ করুন', 'Close') + '">' + icon('x') + '</button></div>' + contents;
  if (!dialog.open) dialog.showModal();
}
function showError(error: unknown) {
  if (!navigator.onLine) return toast(t('ইন্টারনেট নেই। আবার চেষ্টা করুন।', 'You are offline. Try again when connected.'));
  toast(error instanceof Error ? error.message : t('আবার চেষ্টা করুন।', 'Please try again.'));
}
let lastNativeSync = '';
let checkinRetry: { id: string; answer: string } | undefined;
function updateUser() {
  const user = api.currentUser();
  if (state.user !== (user?.id ?? '')) {
    state.user = user?.id ?? '';
    state.email = user?.email ?? '';
    state.care = emptyCare();
    state.familyCare = emptyCare();
    state.links = [];
    state.food = [];
    state.chat = [];
    state.status = '';
    lastNativeSync = '';
    checkinRetry = undefined;
  }
}
function syncSchedule() {
  if (!isAndroid || !state.user) return;
  const schedule = JSON.stringify([state.user, prefs.language, state.care.medicines, state.care.logs]);
  if (schedule === lastNativeSync) return;
  lastNativeSync = schedule;
  void syncNative(state.user, state.care, prefs.language).catch(() => {
    if (lastNativeSync === schedule) lastNativeSync = '';
  });
}

let read: Promise<void> | undefined;
let deferred = false;
function editing() { return Boolean(main.querySelector('input:focus, textarea:focus, select:focus')); }
function refresh(force = false) {
  if (!state.user) return Promise.resolve();
  if (read) return force ? read.then(() => refresh(true)) : read;
  let repaint = force;
  const user = state.user;
  const parent = state.familyOwner;
  const food = route() === 'food';
  read = (async () => {
    try {
      const [care, links, entries] = await Promise.all([api.careFor(user), api.familyLinks(), food ? api.foodFor() : state.food]);
      if (user !== state.user) return;
      const shared = parent && parent === state.familyOwner && links.some(item => item.owner_id === parent && item.family_id === user)
        ? await api.careFor(parent) : emptyCare();
      if (user !== state.user) return;
      repaint ||= state.status !== '' || JSON.stringify([care, links, entries]) !== JSON.stringify([state.care, state.links, state.food]);
      state.care = care;
      state.links = links;
      state.food = entries;
      if (parent === state.familyOwner) {
        repaint ||= JSON.stringify(shared) !== JSON.stringify(state.familyCare);
        state.familyCare = shared;
      }
      state.status = '';
      if (care.profile.family_phone) localStorage.setItem(phoneKey(user), care.profile.family_phone);
      else localStorage.removeItem(phoneKey(user));
      syncSchedule();
      void refreshNativePush().catch(() => {});
    } catch (error) {
      if (user !== state.user) return;
      if (error instanceof api.ApiError && error.status === 401) {
        await clearNotifications();
        await api.signOut();
        updateUser();
      }
      const status = navigator.onLine ? t('যত্নের তথ্য আপডেট করা যায়নি।', 'Care activity could not sync.') :
        t('অফলাইন · সার্ভারের তথ্য আপডেট হয়নি।', 'Offline. Care activity could not sync.');
      repaint ||= status !== state.status;
      state.status = status;
    }
  })().finally(() => {
    read = undefined;
    if (!repaint) return;
    if (force || !editing()) render();
    else deferred = true;
  });
  return read;
}
main.addEventListener('focusout', () => setTimeout(() => {
  if (deferred && !editing()) { deferred = false; render(); }
}));
let sosBusy = false;
function showSos(message: string, retry: boolean) {
  const family = tel(familyPhone());
  showDialog(t('জরুরি সাহায্য', 'Emergency SOS'), '<div data-sos class="actions">' +
    link(t('৯৯৯ নম্বরে ফোন করুন', 'Call 999 emergency'), 'tel:999', 'red big', 'phone') +
    (family ? link(t('পরিবারকে ফোন করুন', 'Call family'), family, 'soft', 'phone') : '') +
    '<p role="status">' + esc(message) + '</p>' + (retry ? btn(t('আবার পাঠান', 'Retry alert'), 'sos', 'soft') : '') + '</div>');
}
async function sos() {
  if (sosBusy) return;
  if (!state.user) return showSos(t('সতর্কতা পাঠাতে প্রবেশ করুন।', 'Sign in to send an alert to the server.'), false);
  const owner = state.user;
  const key = sosKey(owner);
  let attempt: { id: string; attempted: boolean; created: number };
  try { attempt = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { attempt = { id: crypto.randomUUID(), attempted: false, created: Date.now() }; }
  if (!attempt?.id || !attempt.created || Date.now() - attempt.created > 10 * 60_000) attempt = { id: crypto.randomUUID(), attempted: false, created: Date.now() };
  if (!navigator.onLine) {
    localStorage.setItem(key, JSON.stringify(attempt));
    return showSos(attempt.attempted ? t('সার্ভার সতর্কতা পেয়েছে কি না নিশ্চিত নয়।', 'Server receipt could not be confirmed.') :
      t('আপনি অফলাইনে আছেন। সতর্কতা সার্ভারে পৌঁছায়নি।', 'You are offline. The alert has not reached the server.'), true);
  }
  sosBusy = true;
  attempt.attempted = true;
  localStorage.setItem(key, JSON.stringify(attempt));
  showSos(t('সার্ভারে পাঠানো হচ্ছে…', 'Sending alert to the server…'), false);
  const stillOpen = () => state.user === owner && dialog.open && dialog.querySelector('[data-sos]');
  try {
    const receipt = await api.sendSos(owner, attempt.id);
    localStorage.removeItem(key);
    if (stillOpen()) showSos(t('সার্ভারে পৌঁছেছে', 'Received by server') + ' · ' + dateText(receipt.received_at), false);
    void refresh(true);
  } catch {
    if (stillOpen()) showSos(t('সার্ভার সতর্কতা পেয়েছে কি না নিশ্চিত নয়। এখন ফোন করতে পারেন।',
      'Server receipt could not be confirmed. You can call for help now.'), true);
  } finally { sosBusy = false; }
}

async function checkin(answer: string, level: Checkin['level'] = healthConcern(answer) ?? 'fine') {
  if (!answer.trim()) return;
  const details = checkinRetry?.answer === answer ? checkinRetry : { id: crypto.randomUUID(), answer };
  checkinRetry = details;
  try {
    await api.rpc('record_checkin', { event_id: details.id, answer, severity: level });
    if (checkinRetry === details) checkinRetry = undefined;
    toast(level === 'fine' ? t('খোঁজ নথিভুক্ত হয়েছে।', 'Check-in saved.') :
      t('খোঁজ সার্ভারে পৌঁছেছে।', 'Check-in alert received by the server.'));
    await refresh(true);
    if (route() === 'checkin') location.hash = '#home';
  } catch (error) {
    showError(error);
    if (level !== 'fine') showSos(t('খোঁজ সার্ভারে পৌঁছেছে কি না নিশ্চিত নয়। এখন ফোন করতে পারেন।',
      'Check-in receipt could not be confirmed. You can call for help now.'), false);
  }
}
async function recordDose(id: string, day: string, take: boolean, goHome: boolean) {
  await api.rpc('record_dose', { medicine: id, scheduled_day: day, take });
  await refresh(true);
  toast(take ? t('খেয়েছেন বলে নথিভুক্ত হয়েছে।', 'Marked as taken.') :
    t('ডোজ ১০ মিনিট পিছিয়েছে।', 'Dose snoozed for 10 minutes.'));
  if (goHome) location.hash = '#home';
}
function doseSpeech(id: string) {
  const dose = state.care.medicines.find(medicine => medicine.id === id);
  if (dose) speak(screens.doseName(dose) + ' · ' + doseTime(dose.local_time));
}
const readList = () => state.care.groceries.map(screens.groceryText).join(', ') || t('তালিকা খালি।', 'Your grocery list is empty.');
function readDay() {
  const doses = todayDoses(state.care);
  const next = doses.find(dose => dose.due) ?? doses.find(dose => !dose.taken);
  const latest = state.care.checkins[0];
  speak([dateText(new Date(), true), t('আজ খেয়েছেন ', 'Doses taken today ') + doses.filter(dose => dose.taken).length + ' / ' + doses.length,
    next && t('পরের ওষুধ ', 'Next medicine ') + screens.doseName(next) + ', ' + doseTime(next.local_time),
    latest && t('শেষ খোঁজ ', 'Last check-in ') + latest.text,
    t('বাজারের তালিকা। ', 'Grocery list. ') + readList()].filter(Boolean).join('. '));
}
async function say(message: string) {
  const concern = healthConcern(message);
  const owner = state.user;
  state.chat.push({ me: true, text: message });
  render();
  let answer = t('আমি শুনছি। আজ কী করলেন?', 'I’m listening. What did you do today?');
  if (concern) {
    answer = t('আপনি পরিবারকে ফোন করতে পারেন বা SOS চাপতে পারেন।', 'You can call your family or press SOS.');
    void checkin(message, concern);
  } else if (mentionsMedicine(message)) {
    answer = t('ওষুধের পাতায় আপনার সময়সূচি দেখুন।', 'Open Medicines to see your schedule.');
  } else if (prefs.ai && config.ai) {
    try {
      const result = await api.functions<{ text: string }>('talk', { message, language: prefs.language });
      if (result.text) answer = result.text;
    } catch { toast(t('এআই কথোপকথন এখন পাওয়া যাচ্ছে না।', 'AI Talk is temporarily unavailable.')); }
  } else if (/একা|lonely/i.test(message)) {
    answer = t('চাইলে পরিবারের কাউকে ফোন করতে পারেন।', 'Would you like to call someone in your family?');
  }
  if (owner !== state.user) return;
  state.chat.push({ me: false, text: answer });
  state.chat = state.chat.slice(-30);
  if (route() === 'talk' && !editing()) { render(); speak(answer); }
  else if (route() === 'talk') deferred = true;
}
function inviteLink(code: string) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('invite', code);
  url.hash = 'family';
  showDialog(t('পরিবারের আমন্ত্রণ', 'Family invitation'), '<p>' +
    t('আমন্ত্রিত ব্যক্তিকে এই লিঙ্ক দিন। তাঁকে একই ইমেইল দিয়ে প্রবেশ করতে হবে।', 'Share this link with the invited person. They need to sign in with that email address.') +
    '</p><label>' + t('আমন্ত্রণ লিঙ্ক', 'Invitation link') + '<input id="invite-url" readonly value="' + esc(url.href) + '"></label>' +
    btn(t('লিঙ্ক কপি করুন', 'Copy link'), 'copy-invite', 'soft'));
}

let previewUrl = '';
function prescription() {
  showDialog(t('প্রেসক্রিপশনের ছবি', 'Capture prescription'), '<p class="note">' +
    t('ছবি তুলুন বা বেছে নিন। ছবি দেখে প্রতিটি ওষুধের নাম ও সময় লিখে নিশ্চিত করুন।',
      'Take or choose a photo. Read it here and confirm each medicine name and time before saving.') +
    '</p><label>' + t('প্রেসক্রিপশন ছবি', 'Prescription photo') +
    '<input id="prescription-photo" type="file" accept="image/*" capture="environment"></label><img id="prescription-preview" alt="' +
    t('প্রেসক্রিপশনের ছবি', 'Prescription preview') + '" hidden><div id="prescription-entry" hidden>' + screens.medForm(undefined, 'prescription') + '</div>');
}
let recorder: MediaRecorder | undefined;
let recordingLimit: ReturnType<typeof setTimeout>;
let voiceClip: Blob | undefined;
let voicePlayback: HTMLAudioElement | undefined;
let voiceOwner = '';
function voiceDialog() {
  voiceOwner = state.familyOwner;
  voiceClip = undefined;
  showDialog(t('পরিবারের কণ্ঠ', 'Family voice reminder'), '<p>' +
    t('শুরু চাপুন, তারপর সর্বোচ্চ ২০ সেকেন্ড কথা বলুন।', 'Press Start, then speak for up to 20 seconds.') + '</p>' +
    '<div class="actions" id="record-controls">' + btn(t('শুরু', 'Start'), 'voice-start') + '</div>');
}
async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error(t('এই ডিভাইসে রেকর্ড করা যায় না।', 'Recording is unavailable on this device.'));
  }
  const format = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
  if (!format) throw new Error(t('সমর্থিত অডিও ফরম্যাট নেই।', 'No supported recording format.'));
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  if (!dialog.open || !dialog.querySelector('#record-controls')) return stopTracks();
  const chunks: Blob[] = [];
  let active: MediaRecorder;
  try { active = new MediaRecorder(stream, { mimeType: format }); active.start(); }
  catch (error) { stopTracks(); throw error; }
  recorder = active;
  active.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  active.onstop = () => {
    stopTracks();
    clearTimeout(recordingLimit);
    recorder = undefined;
    if (!dialog.open || !dialog.querySelector('#record-controls') || !chunks.length) return;
    voiceClip = new Blob(chunks, { type: format });
    $('#record-controls').innerHTML = btn(t('সংরক্ষণ করুন', 'Save recording'), 'voice-save') +
      btn(t('আবার রেকর্ড করুন', 'Record again'), 'voice-start', 'soft');
  };
  $('#record-controls').innerHTML = '<p role="status">' + t('রেকর্ড হচ্ছে…', 'Recording…') + '</p>' + btn(t('থামুন', 'Stop'), 'voice-stop');
  recordingLimit = setTimeout(() => { if (active.state === 'recording') active.stop(); }, 20_000);
}
async function playVoice() {
  const owner = state.user;
  const members = state.links.filter(item => item.owner_id === owner && item.family_id);
  for (const member of members) {
    let clip: Blob;
    try { clip = await api.readVoice(owner, member.family_id!); } catch { continue; }
    if (owner !== state.user || route() !== 'reminder') return;
    const url = URL.createObjectURL(clip);
    const clean = () => URL.revokeObjectURL(url);
    voicePlayback?.pause();
    voicePlayback = new Audio(url);
    for (const event of ['ended', 'error', 'pause']) voicePlayback.addEventListener(event, clean, { once: true });
    try { await voicePlayback.play(); } catch (error) { clean(); throw error; }
    return;
  }
  toast(t('এখনো পরিবারের রেকর্ডিং নেই।', 'No family recording yet.'));
}

async function saveMedicine(body: Record<string, string>, previous: string | null, retire = false) {
  await api.rpc('save_medicine', {
    previous, medicine_name: body.name ?? null, translated_name: body.local_name ?? null,
    scheduled_time: body.local_time ?? null, timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone, retire,
  });
  await refresh(true);
  toast(t('সময়সূচি সংরক্ষিত।', 'Schedule saved.'));
}
function saveProfile(owner: string, body: Record<string, string>) {
  return api.insert('profiles?on_conflict=id', { ...body, id: owner }, 'resolution=merge-duplicates,return=minimal');
}
type Action = (data: DOMStringMap, target: HTMLElement) => unknown;
const actions: Record<string, Action> = {
  close: () => dialog.close(),
  sos,
  'open-dose': ({ id, day }) => { location.hash = '#reminder/' + id + '/' + day; },
  take: ({ id, day }) => recordDose(id!, day!, true, false),
  'take-home': ({ id, day }) => recordDose(id!, day!, true, true),
  snooze: ({ id, day }) => recordDose(id!, day!, false, true),
  'say-dose': ({ id }) => doseSpeech(id!),
  'edit-med': ({ id }) => {
    const medicine = state.care.medicines.find(item => item.id === id);
    if (medicine) showDialog(t('ওষুধের সময়সূচি বদলান', 'Edit medicine schedule'), screens.medForm(medicine));
  },
  'remove-med': ({ id }) => {
    if (confirm(t('এই সময়সূচি বন্ধ করবেন?', 'Retire this schedule?'))) return saveMedicine({}, id!, true);
  },
  feel: ({ id }) => {
    const [bn, en, level] = screens.feelings[Number(id)];
    return checkin(t(bn, en), level);
  },
  'speak-feeling': (_, element) => listen(element, message => void checkin(message)),
  'speak-chat': (_, element) => listen(element, message => void say(message)),
  'speak-item': (_, element) => listen(element, message => {
    const input = $<HTMLInputElement>('form[data-form="item"] [name="text"]');
    input.value = message.slice(0, 200);
    input.focus();
  }),
  say: ({ id }) => say(id!),
  accept: async () => {
    const parent = await api.rpc<string>('accept_invite', { invite: state.pendingInvite });
    state.pendingInvite = '';
    localStorage.removeItem(inviteKey);
    location.hash = '#family/' + parent;
  },
  'invite-link': ({ id }) => inviteLink(id!),
  'copy-invite': async () => {
    const input = $<HTMLInputElement>('#invite-url');
    input.select();
    await navigator.clipboard.writeText(input.value);
    toast(t('লিঙ্ক কপি হয়েছে।', 'Invitation link copied.'));
  },
  revoke: async ({ id }) => {
    if (!confirm(t('এই অ্যাক্সেস বাতিল করবেন?', 'Revoke this family access?'))) return;
    await api.remove('family_links', 'code=eq.' + id);
    await refresh(true);
  },
  ack: async ({ id }) => {
    await api.rpc('acknowledge_alert', { parent: state.familyOwner, alert: id });
    await refresh(true);
  },
  prescription,
  'read-day': readDay,
  'read-list': () => speak(readList()),
  'remove-item': async ({ id }) => { await api.remove('groceries', 'id=eq.' + id); await refresh(true); },
  'remove-food': async ({ id }) => { await api.remove('food', 'id=eq.' + id); await refresh(true); },
  'record-voice': voiceDialog,
  'voice-start': startRecording,
  'voice-stop': () => { if (recorder?.state === 'recording') recorder.stop(); },
  'voice-save': async () => {
    if (!voiceClip || !voiceOwner) return;
    await api.saveVoice(voiceOwner, state.user, voiceClip);
    dialog.close();
    toast(t('কণ্ঠ সংরক্ষণ হয়েছে।', 'Voice reminder saved.'));
  },
  'play-voice': playVoice,
  alarms: () => androidAlarmSettings(),
  push: async () => {
    state.pushOn = await enablePush();
    if (isAndroid) state.android = await androidStatus();
    render();
    if (!state.pushOn) toast(t('পরিবার পুশ চালু হয়নি।', 'Care push could not be enabled on this device.'));
  },
  'sign-out': async () => {
    const owner = state.user;
    await clearNotifications();
    await api.signOut();
    localStorage.removeItem(phoneKey(owner));
    state.pushOn = false;
    updateUser();
    location.hash = '';
    render();
  },
};
type FormAction = (body: Record<string, string>, form: HTMLFormElement, target: HTMLElement | null) => Promise<void> | void;
const forms: Record<string, FormAction> = {
  auth: async ({ email, password }, _form, target) => {
    const user = await api.authenticate(email, password, (target as HTMLButtonElement)?.value === 'signup');
    if (!user) return toast(t('ইমেইল যাচাই করে প্রবেশ করুন।', 'Check your email to verify the account, then sign in.'));
    updateUser();
    if (state.pendingInvite) location.hash = '#family';
    await refresh(true);
  },
  profile: async (body) => {
    await saveProfile(state.user, body);
    await refresh(true);
    toast(t('তথ্য সংরক্ষিত।', 'Profile saved.'));
  },
  'setup-contact': async ({ family_phone }) => {
    const owner = state.user;
    if (family_phone) {
      if (!/^[+0-9 ()-]+$/.test(family_phone) || !tel(family_phone)) {
        throw new Error(t('সঠিক ফোন নম্বর লিখুন।', 'Enter a valid phone number.'));
      }
      await saveProfile(owner, { family_phone });
    }
    if (state.user !== owner) return;
    localStorage.setItem(careSetupKey(owner), '1');
    location.hash = '#home';
  },
  preferences: (body) => {
    const language = body.language === 'en' ? 'en' : 'bn';
    applyPreferences({ language, large: Boolean(body.large), contrast: Boolean(body.contrast), motion: Boolean(body.motion), ai: Boolean(body.ai) });
    syncSchedule();
    render();
  },
  med: async (body, form) => {
    await saveMedicine(body, form.dataset.id ?? null);
    form.reset();
    if (dialog.open) dialog.close();
  },
  prescription: async (body, form) => {
    const photo = $<HTMLInputElement>('#prescription-photo');
    if (!photo.files?.length) return;
    await saveMedicine(body, null);
    form.reset();
    $('#prescription-entry input').focus();
  },
  invite: async ({ email }) => {
    const normalized = email.trim().toLowerCase();
    if (normalized === state.email.toLowerCase()) throw new Error(t('অন্য ইমেইল ব্যবহার করুন।', 'Enter a different email address.'));
    const [record] = await api.insert<{ code: string }[]>('family_links', { email: normalized }, 'return=representation');
    await refresh(true);
    inviteLink(record.code);
  },
  feeling: ({ text }) => checkin(text),
  chat: ({ text }, form) => { if (text) { form.reset(); return say(text); } },
  item: async ({ text, quantity, monthly }, form) => {
    const items = parseItems(text).map(name => ({ name: name.slice(0, 120), quantity, monthly: Boolean(monthly) }));
    if (!items.length) return;
    await api.insert('groceries', items);
    form.reset();
    await refresh(true);
  },
  quantity: async ({ quantity }, form) => {
    await api.rest('groceries?id=eq.' + form.dataset.id, { method: 'PATCH', body: JSON.stringify({ quantity }) });
    await refresh(true);
  },
  food: async ({ text, day }, form) => {
    if (!text) return;
    await api.insert('food', { text, day });
    form.reset();
    await refresh(true);
  },
};

document.addEventListener('click', async event => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button[data-a]');
  const name = target?.dataset.a;
  if (!target || !name || target.disabled) return;
  const action = actions[name];
  if (!action) {
    if (gameActions[name]?.(target.dataset.id ?? '')) render();
    return;
  }
  try {
    const result = action(target.dataset, target);
    if (result instanceof Promise) {
      target.disabled = true;
      await result;
    }
  } catch (error) { showError(error); }
  finally { target.disabled = false; }
});
document.addEventListener('submit', async event => {
  const form = event.target as HTMLFormElement;
  const action = form.dataset.form && forms[form.dataset.form];
  if (!action) return;
  event.preventDefault();
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  const controls = Array.from(form.querySelectorAll<HTMLButtonElement>('button'));
  controls.forEach(control => { control.disabled = true; });
  try {
    const body = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, String(value).trim()]));
    // Password whitespace is significant.
    if (form.dataset.form === 'auth') body.password = (form.elements.namedItem('password') as HTMLInputElement).value;
    await action(body, form, (event as SubmitEvent).submitter);
  } catch (error) { showError(error); }
  finally {
    delete form.dataset.busy;
    controls.forEach(control => { control.disabled = false; });
  }
});

dialog.addEventListener('change', event => {
  const input = event.target as HTMLInputElement;
  if (input.id !== 'prescription-photo') return;
  const file = input.files?.[0];
  const picture = $<HTMLImageElement>('#prescription-preview');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = file ? URL.createObjectURL(file) : '';
  if (previewUrl) picture.src = previewUrl;
  else picture.removeAttribute('src');
  picture.hidden = !file;
  $('#prescription-entry').hidden = !file;
});
dialog.addEventListener('close', () => {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    void releasePhoto().catch(() => {});
  }
  if (recorder?.state === 'recording') recorder.stop();
});

function settingsStatus() {
  if (isAndroid && route() === 'settings') void androidStatus().then(status => {
    state.android = status;
    if (route() === 'settings' && !editing()) render();
  }).catch(() => {});
}
$('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
window.addEventListener('hashchange', () => {
  stopListening();
  window.speechSynthesis?.cancel();
  voicePlayback?.pause();
  if (dialog.open) dialog.close();
  if (route() !== 'games') closeGame();
  parseRoute();
  window.scrollTo(0, 0);
  render();
  main.focus({ preventScroll: true });
  void refresh();
  settingsStatus();
});
window.addEventListener('online', () => void refresh(true));
window.addEventListener('offline', () => void refresh());
window.addEventListener('focus', () => { void refresh(); settingsStatus(); });
window.addEventListener('storage', event => {
  if (event.key !== 'shongi.session') return;
  const prior = state.user;
  updateUser();
  if (prior !== state.user) { render(); void refresh(true); }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { void refresh(); settingsStatus(); }
});
let lastDoses = '';
setInterval(() => {
  if (document.hidden) return;
  void refresh();
  if (dialog.open || editing() || !['home', 'meds', 'reminder'].includes(route())) return;
  const status = todayDoses(state.care).map(dose => dose.id + dose.day + dose.due + dose.snoozed).join(',');
  if (lastDoses !== status) { lastDoses = status; render(); }
}, 8000);
document.addEventListener('shongi:game', () => { if (route() === 'games') render(); });

async function start() {
  applyPreferences();
  const url = new URL(location.href);
  const invite = url.searchParams.get('invite');
  if (invite && isId(invite)) {
    localStorage.setItem(inviteKey, invite);
    url.searchParams.delete('invite');
    history.replaceState(null, '', url.href);
  }
  state.pendingInvite = localStorage.getItem(inviteKey) ?? '';
  const authResult = new URLSearchParams(location.hash.slice(1));
  if (authResult.has('access_token') || authResult.has('error_description')) {
    history.replaceState(null, '', location.pathname + location.search);
    toast(authResult.get('error_description') || t('ইমেইল নিশ্চিত হয়েছে। এখন প্রবেশ করুন।', 'Email verified. You can now sign in.'));
  }
  updateUser();
  if (state.pendingInvite && state.user && !location.hash) location.hash = '#family';
  parseRoute();
  render();
  settingsStatus();
  void refresh(true);
  if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
}
void start();
