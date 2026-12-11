import config from './config.js';
import { configured } from './api.js';
import { icon } from './icons.js';
import { dateKey, doseHistory, SHOPS, todayDoses } from './model.js';
import type { Care, FamilyLink, Food } from './model.js';
import { androidStatus, isAndroid } from './native.js';
import { avatar, dateText, doseTime, esc, prefs, t, tel } from './ui.js';

export type ScreenState = {
  email: string; user: string; familyOwner: string; care: Care; familyCare: Care; links: FamilyLink[];
  food: Food[]; reminderId: string; reminderDay: string; highlightedAlert: string; pendingInvite: string;
  status: string; android: Awaited<ReturnType<typeof androidStatus>> | null; pushOn: boolean;
  chat: { me: boolean; text: string }[];
};
export const btn = (label: string, action: string, style = 'primary', iconName = '', data = '') =>
  '<button type="button" class="btn ' + style + '" data-a="' + action + '" ' + data + '>' + (iconName ? icon(iconName) : '') + esc(label) + '</button>';
export const link = (label: string, href: string, style = 'soft', iconName = '') =>
  '<a class="btn ' + style + '" href="' + esc(href) + '">' + (iconName ? icon(iconName) : '') + esc(label) + '</a>';
export const head = (title: string, subtitle = '', art = '') =>
  '<header class="head">' + art + '<div><h1>' + esc(title) + '</h1>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div></header>';
export const idData = (id: string) => 'data-id="' + esc(id) + '"';
export const field = (label: string, name: string, value = '', attributes = '') =>
  '<label>' + esc(label) + '<input name="' + name + '" value="' + esc(value) + '" ' + attributes + '></label>';
const submit = (label: string, name = '', value = '') =>
  '<button class="pill-btn primary" ' + (name ? 'name="' + name + '" value="' + value + '"' : '') + '>' + esc(label) + '</button>';
export const empty = (bn: string, en: string) => '<p class="empty">' + t(bn, en) + '</p>';
export const doseName = (dose: { local_name: string; name: string }) => t(dose.local_name || dose.name, dose.name);
const doseStatus = (dose: { taken: boolean; due: boolean; snoozed: boolean }) =>
  dose.taken ? t('খেয়েছেন', 'Taken') : dose.snoozed ? t('পরে মনে করাবে', 'Snoozed') : dose.due ? t('এখন সময়', 'Due') : t('পরে', 'Later');
const typeForm = (kind: string, text: string, send: string) => '<form class="type" data-form="' + kind + '">' +
  '<input name="text" maxlength="200" required autocomplete="off" aria-label="' + esc(text) + '" placeholder="' + esc(text) + '">' +
  '<button class="btn soft small">' + esc(send) + '</button></form>';

export function authScreen(v: ScreenState) {
  return '<section class="screen setup auth">' + avatar('large') + '<h1>Shongi · সঙ্গী</h1><p>' +
    t('যত্ন ও পরিবারের সঙ্গে যোগাযোগ', 'Daily care and a connection to family') + '</p>' +
    (v.pendingInvite ? '<p>' + t('আমন্ত্রণ গ্রহণ করতে আমন্ত্রিত ইমেইল ব্যবহার করুন।', 'Use the invited email address to accept this invitation.') + '</p>' : '') +
    (configured ? '<form class="card fields" data-form="auth">' +
      field(t('ইমেইল', 'Email'), 'email', '', 'type="email" required maxlength="254" autocomplete="email"') +
      field(t('পাসওয়ার্ড', 'Password'), 'password', '', 'type="password" required minlength="8" autocomplete="current-password"') +
      '<div class="actions">' + submit(t('প্রবেশ করুন', 'Sign in'), 'mode', 'login') + submit(t('অ্যাকাউন্ট খুলুন', 'Create account'), 'mode', 'signup') + '</div></form>'
      : '<p role="status">' + t('যত্নের সার্ভার এখনো সংযুক্ত নয়।', 'The care server has not been configured.') + '</p>') + '</section>';
}

export function setupScreen(v: ScreenState, contact: boolean) {
  if (contact) {
    return '<section class="screen setup"><h1>' + t('দরকারে কাকে ফোন করবেন?', 'Who should you call for help?') + '</h1><p>' +
      t('এই নম্বরে ফোন করার বোতাম সঙ্গীতে দেখাবে।', 'Shongi will show a button to call this number.') + '</p>' +
      '<form class="card fields setup-card" data-form="setup-contact">' +
      field(t('পরিবারের ফোন (ঐচ্ছিক)', 'Family phone (optional)'), 'family_phone', v.care.profile.family_phone, 'type="tel" maxlength="24" autocomplete="tel"') +
      submit(t('সেটআপ শেষ করুন', 'Finish setup')) + '</form>' +
      link(t('ওষুধে ফিরুন', 'Back to medicines'), '#setup') + '</section>';
  }
  return '<section class="screen setup"><h1>' + t('প্রতিদিন কী ওষুধ খান?', 'What medicines do you take every day?') + '</h1><p>' +
    t('প্রতিটি ওষুধের নাম ও খাওয়ার সময় যোগ করুন।', 'Add the name and time for each daily medicine.') + '</p>' +
    '<div class="card setup-card">' + medForm() + '</div>' +
    (v.care.medicines.length ? '<div class="setup-card">' + doseList(v.care, false) + '</div>' : '') +
    link(v.care.medicines.length ? t('এগিয়ে যান', 'Continue') : t('ওষুধ ছাড়া এগিয়ে যান', 'Continue without medicines'),
      '#setup/contact') + '</section>';
}

export function homeScreen(v: ScreenState) {
  const doses = todayDoses(v.care);
  const next = doses.find(dose => dose.due) ?? doses.find(dose => !dose.taken);
  const greeting = t('স্বাগতম', 'Welcome') + (v.care.profile.name ? ', ' + v.care.profile.name : '');
  const checkin = link(t('আপনি কেমন আছেন?', 'Daily check-in'), '#checkin', 'primary', 'mic');
  return '<section class="screen home"><header class="head"><div><p>' + dateText(new Date(), true) + '</p><h1>' +
    esc(greeting) + '</h1></div>' + avatar() + '</header><div class="card next">' +
    (next ? '<div class="next-top"><div><p class="accent">' + doseStatus(next) + ' · ' + doseTime(next.local_time) +
      '</p><h2>' + esc(doseName(next)) + '</h2></div>' + btn(t('শুনুন', 'Listen'), 'say-dose', 'soft small', 'sound', idData(next.id)) + '</div>' +
      '<div class="strip" aria-hidden="true">' + '<i></i>'.repeat(10) + '<b>' + esc(next.name) + '</b></div>' +
      btn(t('খেয়েছি', 'Taken'), 'take', 'green big', 'check', idData(next.id) + ' data-day="' + esc(next.day) + '"') +
      btn(t('ডোজ দেখুন', 'View dose'), 'open-dose', 'soft', 'clock', idData(next.id) + ' data-day="' + esc(next.day) + '"') :
      '<div class="done">' + icon(doses.length ? 'check' : 'pill') + '<h2>' +
        (doses.length ? t('আজকের ওষুধ খাওয়া হয়েছে', 'All medicines taken today') : t('আজ কোনো ওষুধ নেই', 'No medicines today')) +
        '</h2>' + (!doses.length ? link(t('ওষুধ যোগ করুন', 'Set up medicine'), '#meds') : '') + '</div>') +
    '</div><div class="side"><div class="card ask">' + avatar('large') + checkin + '</div><div class="check-link">' + checkin +
    '</div><div class="card progress"><strong>' + esc(t('আজ খেয়েছেন', 'Taken today')) + ' · ' + doses.filter(dose => dose.taken).length +
    '/' + doses.length + '</strong><span class="dots" aria-hidden="true">' + doses.map(dose => '<i class="' + (dose.taken ? 'on' : '') + '"></i>').join('') +
    '</span></div>' + btn(t('আজকের কথা শুনুন', 'Read My Day'), 'read-day', 'soft', 'sound') +
    link(t('খাবারের ডায়েরি', 'Food diary'), '#food', 'soft', 'book') + '</div></section>';
}

export function reminderScreen(v: ScreenState) {
  const doses = todayDoses(v.care).filter(dose => !dose.taken);
  const dose = v.reminderId ? doses.find(item => item.id === v.reminderId && (!v.reminderDay || item.day === v.reminderDay)) :
    doses.find(item => item.due) ?? doses[0];
  if (!dose) return '<section class="screen reminder"><h1>' + (v.status ? t('ডোজ দেখতে ইন্টারনেটে যুক্ত হন', 'Connect to load this dose') :
    t('কোনো বাকি ডোজ নেই', 'No pending dose')) + '</h1>' + link(t('হোম', 'Home'), '#home') + '</section>';
  const data = idData(dose.id) + ' data-day="' + esc(dose.day) + '"';
  return '<section class="screen reminder"><a class="close" href="#home" aria-label="' + t('বন্ধ করুন', 'Close') + '">' + icon('x') +
    '</a><div class="card photo"><div class="strip" aria-hidden="true">' + '<i></i>'.repeat(10) + '</div><h2>' + esc(doseName(dose)) +
    '</h2></div><div class="reminder-main">' + avatar('large') + '<h1>' + doseTime(dose.local_time) + '</h1><p class="sub">' + doseStatus(dose) +
    '</p>' + btn(t('খেয়েছি', 'Taken'), 'take-home', 'green huge', 'check', data) +
    (dose.snoozed ? '' : btn(t('১০ মিনিট পরে', 'Snooze for 10 minutes'), 'snooze', 'amber big', 'clock', data)) +
    btn(t('আবার শুনুন', 'Play again'), 'say-dose', 'soft', 'sound', data) +
    (v.links.some(item => item.owner_id === v.user && item.family_id) ? btn(t('পরিবারের কণ্ঠ শুনুন', 'Play family recording'), 'play-voice', 'soft', 'sound') : '') + '</div></section>';
}

export const feelings = [
  ['ভালো আছি', 'I am fine', 'fine'], ['মাথা ঘুরছে', 'Dizzy', 'unwell'],
  ['ব্যথা করছে', 'In pain', 'unwell'], ['শ্বাসকষ্ট', 'Breathless', 'urgent'],
] as const;
export function checkinScreen() {
  return '<section class="screen checkin">' + avatar('xl') + '<h1>' + t('আপনি কেমন আছেন?', 'How are you feeling today?') +
    '</h1><div class="feelings">' + feelings.map(([bn, en, level], index) =>
      '<button type="button" class="feeling ' + level + '" data-a="feel" data-id="' + index + '">' + t(bn, en) + '</button>').join('') +
    '</div>' + btn(t('বলুন', 'Tap and speak'), 'speak-feeling', 'primary', 'mic') +
    typeForm('feeling', t('অথবা এখানে লিখুন', 'Or type how you feel'), t('পাঠান', 'Send')) + '</section>';
}

export function medForm(medicine?: Care['medicines'][number], kind = 'med') {
  return '<form class="fields" data-form="' + kind + '"' + (medicine ? ' data-id="' + esc(medicine.id) + '"' : '') + '>' +
    field(t('ওষুধের নাম', 'Medicine name'), 'name', medicine?.name, 'required maxlength="80"') +
    field(t('বাংলা নাম (ঐচ্ছিক)', 'Bangla name (optional)'), 'local_name', medicine?.local_name, 'maxlength="80"') +
    field(t('দৈনিক সময়', 'Daily time'), 'local_time', medicine?.local_time.slice(0, 5), 'type="time" required') +
    (kind === 'prescription' ? '<label class="toggle"><input type="checkbox" required>' +
      t('প্রেসক্রিপশনের সঙ্গে নাম ও সময় মিলিয়ে দেখেছি', 'I checked this name and time against the prescription') + '</label>' : '') +
    submit(medicine ? t('পরিবর্তন সংরক্ষণ করুন', 'Save change') : t('ওষুধ যোগ করুন', 'Add medicine')) + '</form>';
}
function doseList(care: Care, interactive: boolean) {
  const doses = todayDoses(care);
  if (!doses.length) return empty('আজ কোনো ওষুধ নেই।', 'No medicines scheduled today.');
  return '<ul class="list">' + doses.map(dose => {
    const status = dose.taken ? 'taken' : dose.due ? 'due' : '';
    const language = esc(doseName(dose));
    const carried = dose.day !== dateKey(new Date(), dose.zone) ? ' · ' + dateText(dose.day + 'T12:00:00', true) : '';
    const summary = '<span class="tile">' + icon(dose.taken ? 'check' : dose.due ? 'clock' : 'pill') +
      '</span><span class="label"><strong>' + language + '</strong><small>' + doseTime(dose.local_time) + ' · ' + doseStatus(dose) + '</small></span>';
    return '<li>' + (interactive && !dose.taken ? '<button type="button" class="card row ' + status + '" data-a="open-dose" ' + idData(dose.id) +
      ' data-day="' + esc(dose.day) + '">' + summary + carried + '</button>' : '<div class="card row ' + status + '">' + summary + carried + '</div>') + '</li>';
  }).join('') + '</ul>';
}
export function medsScreen(v: ScreenState) {
  const active = v.care.medicines.filter(medicine => medicine.last_day === null);
  return '<section class="screen meds">' + head(t('ওষুধ', 'Medicines'), t('আজকের ডোজ ও সময়সূচি', 'Today’s doses and schedule')) +
    '<div class="actions">' + doseList(v.care, true) + '</div><div class="actions"><details class="card" data-keep="add-med"><summary>' +
    t('ওষুধ যোগ করুন', 'Add medicine') + '</summary>' + medForm() + '</details>' +
    btn(t('প্রেসক্রিপশনের ছবি', 'Capture prescription'), 'prescription', 'soft', 'scan') +
    (active.length ? '<details class="card" data-keep="schedules"><summary>' + t('সময়সূচি সম্পাদনা', 'Edit schedules') + '</summary>' +
      '<p class="note">' + t('আজকের ডোজের সময় পেরিয়ে গেলে বা ডোজ নথিভুক্ত হলে পরিবর্তন পরের দিন শুরু হবে।',
        'A schedule change starts tomorrow if today’s dose was recorded or its scheduled time has passed.') + '</p>' +
      active.map(medicine => '<div class="schedule"><strong>' + esc(doseName(medicine)) + ' · ' + doseTime(medicine.local_time) +
        '</strong><div class="actions">' + btn(t('বদলান', 'Edit'), 'edit-med', 'soft small', '', idData(medicine.id)) +
        btn(t('বন্ধ করুন', 'Retire'), 'remove-med', 'soft small', '', idData(medicine.id)) + '</div></div>').join('') + '</details>' : '') +
    link(t('আরোগ্যে ফোন করুন', 'Call Arogga'), 'tel:' + SHOPS[2].tel, 'soft', 'phone') + '</div></section>';
}

export function talkScreen(v: ScreenState) {
  const greeting = t('আজ কেমন আছেন?', 'How are you today?');
  return '<section class="screen talk">' + head(t('কথা', 'Talk'), '', avatar()) +
    '<div class="chat" role="log" aria-label="' + t('কথোপকথন', 'Conversation') + '">' +
    [{ me: false, text: greeting }, ...v.chat].map(item => '<p class="bubble ' + (item.me ? 'me' : '') + '">' + esc(item.text) + '</p>').join('') +
    '</div><div class="card controls"><div class="chips">' +
    [t('ভালো আছি', 'I am fine'), t('একা লাগছে', 'I feel lonely'), t('ওষুধ কখন?', 'When is my medicine?')].map(text =>
      '<button type="button" class="chip" data-a="say" data-id="' + esc(text) + '">' + esc(text) + '</button>').join('') +
    '</div>' + btn(t('বলুন', 'Tap to talk'), 'speak-chat', 'soft', 'mic') +
    typeForm('chat', t('এখানে লিখুন', 'Write a message'), t('পাঠান', 'Send')) +
    (prefs.ai && config.ai ? '<p class="note">' + t('এআই কথোপকথন চালু', 'AI conversation is on') + '</p>' : '') + '</div></section>';
}

export const groceryText = (item: { name: string; quantity: string }) => [item.name, item.quantity].filter(Boolean).join(' · ');
function groceryList(v: ScreenState, monthly: boolean) {
  const items = v.care.groceries.filter(item => item.monthly === monthly);
  return '<div class="card saved"><h2>' + (monthly ? t('মাসিক প্রয়োজন', 'Monthly essentials') : t('আমার তালিকা', 'My list')) + '</h2>' +
    (items.length ? '<ul>' + items.map(item => '<li><div><strong>' + esc(groceryText(item)) + '</strong><form class="type" data-form="quantity" ' +
      idData(item.id) + '><input aria-label="' + t('পরিমাণ', 'Quantity') + '" name="quantity" maxlength="40" value="' + esc(item.quantity) + '">' +
      submit(t('রাখুন', 'Save')) + '</form></div>' + btn(t('মুছুন', 'Remove'), 'remove-item', 'soft small', '', idData(item.id)) + '</li>').join('') + '</ul>'
      : empty('তালিকা খালি।', 'The list is empty.')) + '</div>';
}
export function bazarScreen(v: ScreenState) {
  return '<section class="screen bazar">' + head(t('বাজার', 'Bazar'), t('তালিকা লিখুন, শুনুন ও দোকানে ফোন করুন', 'Save your list, read it aloud, and call a shop')) +
    '<div class="add"><button type="button" class="mic-card" data-a="speak-item"><span>' + icon('mic') + '</span><strong>' +
    t('কী লাগবে বলুন', 'Say what you need') + '</strong></button><form class="card fields" data-form="item">' +
    field(t('কী লাগবে', 'What do you need?'), 'text', '', 'maxlength="200" required') +
    field(t('পরিমাণ (ঐচ্ছিক)', 'Quantity (optional)'), 'quantity', '', 'maxlength="40"') +
    '<label class="toggle"><input type="checkbox" name="monthly">' + t('মাসিক তালিকায় রাখুন', 'Keep on the monthly list') + '</label>' +
    submit(t('যোগ করুন', 'Add to list')) + '</form>' + btn(t('তালিকা শুনুন', 'Read list aloud'), 'read-list', 'soft', 'sound') + '</div>' +
    '<div class="actions">' + groceryList(v, false) + groceryList(v, true) + '</div><div class="shops"><h2>' + t('দোকানে ফোন করুন', 'Call a shop') +
    '</h2><div>' + SHOPS.map(shop => '<a class="card shop" href="tel:' + shop.tel + '"><span>' + icon('phone') +
      '</span><strong>' + t(shop.bn, shop.en) + '</strong></a>').join('') + '</div></div></section>';
}

function alerts(care: Care, family: boolean, highlighted: string) {
  if (!care.alerts.length) return '<div class="card calm">' + icon('check') + t('কোনো সতর্কতা নেই', 'No alerts') + '</div>';
  return care.alerts.map(alert => '<article id="alert-' + esc(alert.id) + '" class="card alert ' + (highlighted === alert.id ? 'highlight' : '') + '">' +
    icon('alert') + '<div><strong>' + (alert.kind === 'sos' ? t('জরুরি সাহায্যের অনুরোধ', 'SOS request') : t('খোঁজের সতর্কতা', 'Check-in alert')) +
    '</strong>' + (alert.kind === 'checkin' ? '<p>' + esc(alert.text) + '</p>' : '') +
    '<p>' + t('সার্ভারে পৌঁছেছে', 'Received by server') + ' · ' + dateText(alert.received_at) + '</p><p>' +
    (alert.acknowledged_at ? t('পরিবার দেখেছে', 'Acknowledged by family') + ' · ' + dateText(alert.acknowledged_at) :
      t('পরিবারের স্বীকৃতির অপেক্ষায়', 'Waiting for family acknowledgement')) + '</p></div>' +
    (family && !alert.acknowledged_at ? '<button type="button" class="pill-btn primary" data-a="ack" ' + idData(alert.id) + '>' +
      t('দেখেছি', 'Acknowledge') + '</button>' : '') + '</article>').join('');
}
export function familyScreen(v: ScreenState) {
  const family = Boolean(v.familyOwner);
  const care = family ? v.familyCare : v.care;
  const available = v.links.filter(item => item.family_id === v.user);
  const blocked = family && !available.some(item => item.owner_id === v.familyOwner);
  const owned = v.links.filter(item => item.owner_id === v.user);
  const today = dateKey(new Date(), care.medicines[0]?.zone);
  const person = care.profile.name || (family ? t('অভিভাবক', 'Parent') : t('আমার যত্ন', 'My care'));
  return '<section class="screen family">' + head(t('পরিবার', 'Family view'), person) +
    '<div class="alerts">' + (blocked ? empty('এই পরিবারের অ্যাক্সেস নেই।', 'This family link is unavailable.') : alerts(care, family, v.highlightedAlert)) + '</div>' +
    '<div class="actions"><div class="card"><h2>' + t('পরিবারের অ্যাক্সেস', 'Family access') + '</h2>' +
    (v.pendingInvite ? btn(t('আমন্ত্রণ গ্রহণ করুন', 'Accept invitation'), 'accept', 'primary') : '') +
    (available.length ? '<div class="actions">' +
      available.map((item, index) => link(t('অভিভাবকের যত্ন দেখুন', 'View parent’s care') + (available.length > 1 ? ' ' + (index + 1) : ''),
        '#family/' + item.owner_id, item.owner_id === v.familyOwner ? 'primary' : 'soft')).join('') + link(t('আমার যত্ন', 'My care'), '#family') + '</div>' : '') +
    (family ? '' : '<form class="fields" data-form="invite">' + field(t('পরিবারের ইমেইল', 'Family email'), 'email', '', 'type="email" required maxlength="254"') +
      submit(t('আমন্ত্রণ লিঙ্ক তৈরি করুন', 'Create invitation link')) + '</form><ul>' + owned.map(item => '<li class="schedule"><p>' +
      esc(item.email) + ' · ' + (item.family_id ? t('যুক্ত', 'Linked') : t('অপেক্ষায়', 'Pending')) + '</p><div class="actions">' +
      (item.family_id ? '' : btn(t('লিঙ্ক দেখুন', 'Show link'), 'invite-link', 'soft small', '', idData(item.code))) +
      btn(t('অ্যাক্সেস বাতিল', 'Revoke access'), 'revoke', 'soft small', '', idData(item.code)) + '</div></li>').join('') + '</ul>') +
    '</div>' + (blocked ? '' : '<div class="card today"><h2>' + t('আজকের ওষুধ', 'Today’s medicines') + '</h2>' + doseList(care, false) + '</div>' +
      '<div class="card"><h2>' + t('গত ৭ দিন', 'Last 7 days') + '</h2><ol class="week">' + doseHistory(care, today).map(entry =>
        '<li><span class="day ' + (entry.taken ? entry.taken === entry.total ? 'all' : 'some' : '') + '">' +
        entry.taken + '/' + entry.total + '</span><small>' + dateText(entry.date + 'T12:00:00', true) + '</small></li>').join('') + '</ol></div>') + '</div>' +
    (blocked ? '' : '<div class="aside"><div class="card"><h2>' + t('খোঁজ নেওয়া', 'Check-ins') + '</h2>' +
      (care.checkins.length ? '<ul>' + care.checkins.map(item => '<li class="schedule">' + esc(item.text) + '<p class="note">' +
        dateText(item.received_at) + '</p></li>').join('') + '</ul>' : empty('কোনো খোঁজ নথিভুক্ত নেই।', 'No check-ins yet.')) +
      '</div><div class="card"><h2>' + t('জরুরি তথ্য', 'Emergency profile') + '</h2><p>' +
      t('রক্তের গ্রুপ', 'Blood group') + ' · ' + esc(care.profile.blood || '—') + '</p><p>' +
      t('অ্যালার্জি', 'Allergies') + ' · ' + esc(care.profile.allergy || '—') + '</p>' +
      (family && tel(care.profile.parent_phone) ? link(t('অভিভাবককে ফোন করুন', 'Call parent'), tel(care.profile.parent_phone), 'soft', 'phone') : '') +
      (!family ? link(t('তথ্য সম্পাদনা করুন', 'Edit profile'), '#settings') : '') +
      '</div><div class="card"><h2>' + t('বাজারের তালিকা', 'Grocery list') + '</h2>' +
      (care.groceries.length ? '<ul>' + care.groceries.map(item => '<li>' + esc(groceryText(item)) +
        (item.monthly ? ' · ' + t('মাসিক', 'Monthly') : '') + '</li>').join('') + '</ul>' : empty('তালিকা খালি।', 'The list is empty.')) + '</div>' +
      (family ? '<div class="card"><h2>' + t('কণ্ঠে মনে করিয়ে দিন', 'Record a voice reminder') + '</h2><p class="note">' +
        t('সর্বোচ্চ ২০ সেকেন্ড। অভিভাবক ওষুধের পাতায় আপনার কণ্ঠ শুনতে পারবেন।', 'Record up to 20 seconds. The parent can play it from a dose reminder.') +
        '</p>' + btn(t('রেকর্ড করুন', 'Record'), 'record-voice', 'soft', 'mic') + '</div>' : '') + '</div>') + '</section>';
}

export function settingsScreen(v: ScreenState) {
  const p = v.care.profile;
  const toggle = (name: 'large' | 'contrast' | 'motion' | 'ai', label: string) =>
    '<label class="toggle"><input type="checkbox" name="' + name + '" ' + (prefs[name] ? 'checked' : '') + '>' + label + '</label>';
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosHome = iphone && !matchMedia('(display-mode: standalone)').matches;
  return '<section class="screen settings">' + head(t('সেটিংস', 'Settings'), v.email) + '<div class="card"><h2>' +
    t('ভাষা ও পড়ার সুবিধা', 'Language and accessibility') + '</h2><form class="fields" data-form="preferences"><label>' + t('ভাষা', 'Language') +
    '<select name="language"><option value="bn">বাংলা</option><option value="en" ' + (prefs.language === 'en' ? 'selected' : '') + '>English</option></select></label>' +
    toggle('large', t('বড় লেখা', 'Larger text')) + toggle('contrast', t('বেশি কনট্রাস্ট', 'Higher contrast')) +
    toggle('motion', t('কম নড়াচড়া', 'Reduced motion')) +
    (config.ai ? toggle('ai', t('এআই কথোপকথন (বার্তা এআই সেবায় যাবে)', 'Optional AI Talk (sends Talk messages to the AI provider)')) : '') +
    submit(t('সংরক্ষণ করুন', 'Save preferences')) + '</form></div>' +
    (v.user ? '<div class="card"><h2>' + t('নোটিফিকেশন', 'Notifications') + '</h2><div class="actions"><p>' +
      (isAndroid ? (v.android?.notifications ? t('অ্যান্ড্রয়েড নোটিফিকেশন অনুমোদিত।', 'Android notifications allowed.') :
        t('নোটিফিকেশন অনুমতি দিন, নাহলে রিমাইন্ডার ও পুশ দেখা যাবে না।', 'Allow notifications to see local reminders and care pushes.')) :
        t('ওষুধের ডোজ অ্যাপে দেখা যাবে। পরিবারের সতর্কতার জন্য ওয়েব পুশ চালু করুন।', 'Dose status appears in the app. Enable Web Push for family care alerts.')) + '</p>' +
      (isAndroid && !v.android?.exact ? '<p>' + t('সঠিক অ্যালার্ম অনুমতি ছাড়া অ্যান্ড্রয়েডে রিমাইন্ডার দেরি হতে পারে।',
        'Android reminders can arrive late without exact alarm permission.') + '</p>' + btn(t('অ্যালার্ম সেটিংস', 'Exact alarm settings'), 'alarms', 'soft') : '') +
      (iosHome ? '<p>' + t('পুশের জন্য Safari থেকে সঙ্গী হোম স্ক্রিনে যোগ করুন।', 'On iPhone, add Shongi to your Home Screen from Safari for browser push.') + '</p>' : '') +
      (isAndroid && v.android && !v.android.fcm ? '<p>' + t('এই বিল্ডে পরিবার পুশ কনফিগার করা হয়নি।', 'Family push is unavailable in this Android build.') + '</p>' : '') +
      btn(isAndroid ? t('নোটিফিকেশন চালু করুন', 'Enable notifications') : t('পুশ চালু করুন', 'Enable push'), 'push', 'soft', 'alert') +
      (v.pushOn ? '<p role="status">' + t('পরিবারের পুশ এই ডিভাইসে চালু।', 'Care push is enabled on this device.') + '</p>' : '') +
      '</div></div><div class="card"><h2>' + t('জরুরি তথ্য', 'Emergency profile') + '</h2><form class="fields" data-form="profile">' +
      field(t('নাম', 'Name'), 'name', p.name, 'maxlength="60"') +
      field(t('নিজের ফোন', 'Parent phone'), 'parent_phone', p.parent_phone, 'type="tel" maxlength="24"') +
      field(t('পরিবারের ফোন', 'Family phone'), 'family_phone', p.family_phone, 'type="tel" maxlength="24"') +
      field(t('রক্তের গ্রুপ', 'Blood group'), 'blood', p.blood, 'maxlength="12"') +
      field(t('অ্যালার্জি', 'Allergies'), 'allergy', p.allergy, 'maxlength="120"') +
      submit(t('সংরক্ষণ করুন', 'Save profile')) + '</form></div><div class="actions">' +
      btn(t('বের হন', 'Sign out'), 'sign-out', 'soft') + '</div>' : '') + '</section>';
}

export function foodScreen(v: ScreenState) {
  return '<section class="screen diary">' + head(t('খাবারের ডায়েরি', 'Food diary')) +
    '<form class="card fields" data-form="food">' + field(t('তারিখ', 'Date'), 'day', dateKey(), 'type="date" required') +
    field(t('কী খেয়েছেন?', 'What did you eat?'), 'text', '', 'maxlength="240" required') + submit(t('যোগ করুন', 'Add entry')) +
    '</form><div class="card"><h2>' + t('খাবার নথি', 'Food entries') + '</h2>' +
    (v.food.length ? '<ul>' + v.food.map(item => '<li class="schedule"><p><strong>' + esc(item.text) + '</strong> · ' +
      dateText(item.day + 'T12:00:00', true) + '</p>' + btn(t('মুছুন', 'Remove'), 'remove-food', 'soft small', '', idData(item.id)) + '</li>').join('') +
      '</ul>' : empty('কোনো খাবার নথি নেই।', 'No food entries yet.')) + '</div></section>';
}
