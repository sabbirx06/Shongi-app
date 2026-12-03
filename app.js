import * as store from './store.js';

const paths = {
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 0 0-7-7l-10 10a4.95 4.95 0 0 0 7 7z"/><path d="m8.5 8.5 7 7"/>',
  game: '<rect x="2" y="6" width="20" height="12" rx="6"/><path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0zM8 3v4M12 3v4M16 3v4"/>',
  talk: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10a7 7 0 0 1-14 0M12 17v5"/>',
  sound: '<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.6 2.8a2 2 0 0 1-.6 1.9L7.9 9.6a16 16 0 0 0 6.5 6.5l1.2-1.2a2 2 0 0 1 1.9-.6l2.8.6a2 2 0 0 1 1.7 2z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M18 14a7 7 0 0 1 4 7"/>',
};
const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const digits = value => String(value).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const telHref = phone => {
  const cleaned = String(phone ?? '').replace(/[^\d+]/g, '');
  return /\d{3,}/.test(cleaned) ? `tel:${cleaned}` : '';
};

const $ = selector => document.querySelector(selector);
const main = $('#main');
const nav = $('#nav');
const dialog = $('#dialog');
let state = store.load();
store.save(state);

/* ---------- shared pieces ---------- */
const companionImage = (name = state.companion ?? 'girl') => `./images/${name === 'boy' ? 'boy' : 'girl'}.webp`;
const avatar = (size = '') => `<img class="avatar ${size}" src="${companionImage()}" alt="">`;
const label = (bn, en) => `<span class="label"><strong>${bn}</strong><small lang="en">${en}</small></span>`;
const button = (bn, en, action, { style = 'primary', glyph, data = '' } = {}) =>
  `<button type="button" class="btn ${style}" data-a="${action}" ${data}>${glyph ? icon(glyph) : ''}${label(bn, en)}</button>`;
const linkButton = (bn, en, href, { style = 'primary', glyph } = {}) =>
  `<a class="btn ${style}" href="${href}">${glyph ? icon(glyph) : ''}${label(bn, en)}</a>`;
const heading = (bn, en, extra = '') => `<header class="head">${extra}<div><h1>${bn}</h1><p lang="en">${en}</p></div>
  <button type="button" class="sos-round" data-a="sos" aria-label="জরুরি সাহায্য · Emergency SOS">${icon('alert')}</button></header>`;
const dayPart = time => { const h = Number(time.slice(0, 2)); return h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 19 ? 'বিকাল' : 'রাত'; };
const timeBn = time => { const [h, m] = time.split(':').map(Number); return `${dayPart(time)} ${digits(h % 12 || 12)}:${digits(String(m).padStart(2, '0'))}`; };
const timeEn = time => new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const pillStrip = name => `<div class="strip" aria-hidden="true">${'<i></i>'.repeat(10)}<b lang="en">${esc(name)}</b></div>`;
const progress = doses => {
  const taken = doses.filter(dose => dose.taken).length;
  return `<div class="card progress"><strong>${digits(doses.length)}টির মধ্যে ${digits(taken)}টি খেয়েছেন</strong>
    <span class="dots" aria-hidden="true">${doses.map(dose => `<i class="${dose.taken ? 'on' : ''}"></i>`).join('')}</span></div>`;
};

function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { box.textContent = ''; }, 5000);
}

/* Reload before changing, so a change made in the other tab is never overwritten. */
function update(change) {
  state = store.load(undefined, state);
  const result = change(state);
  store.save(state);
  render();
  return result;
}

/* ---------- voice ---------- */
function speak(text) {
  const synth = window.speechSynthesis;
  if (!synth) return toast('এই ব্রাউজারে কণ্ঠ নেই · No voice in this browser');
  const voice = synth.getVoices().find(item => item.lang.toLowerCase().startsWith('bn'));
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'bn-BD';
  if (voice) utterance.voice = voice;
  else if (synth.getVoices().length) toast('এই ডিভাইসে বাংলা কণ্ঠ নেই · No Bangla voice on this device');
  utterance.pitch = state.companion === 'boy' ? 0.85 : 1.15;
  utterance.rate = 0.9;
  synth.cancel();
  synth.speak(utterance);
}

let recognition;
function stopListening() {
  const active = recognition;
  recognition = undefined;
  active?.abort();
  document.querySelector('.listening')?.classList.remove('listening');
}
function listen(target, onText) {
  const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const fallback = () => {
    toast('শোনা যাচ্ছে না, নিচে লিখুন · Voice unavailable, please type');
    main.querySelector('.type input')?.focus();
  };
  if (!Recognition) return fallback();
  if (recognition) return stopListening();
  const active = recognition = new Recognition();
  active.lang = 'bn-BD';
  active.onresult = event => { const text = event.results[0][0].transcript; stopListening(); onText(text); };
  active.onerror = () => { if (recognition === active) { stopListening(); fallback(); } };
  active.onend = () => { if (recognition === active) stopListening(); };
  target.classList.add('listening');
  try { active.start(); } catch { stopListening(); fallback(); }
}
const typeForm = (kind, placeholder) => `<form class="type" data-form="${kind}">
  <input name="text" maxlength="200" required autocomplete="off" aria-label="${placeholder}" placeholder="${placeholder}">
  <button class="btn soft small" type="submit">${kind === 'item' ? 'যোগ' : 'পাঠান'}</button></form>`;

/* ---------- screens ---------- */
let picked;
function setupScreen() {
  picked ??= state.companion ?? 'girl';
  const card = (key, bn, en) => `<button type="button" class="model ${picked === key ? 'on' : ''}" data-a="pick" data-v="${key}" aria-pressed="${picked === key}">
    <img src="${companionImage(key)}" alt="">${label(bn, en)}<span class="tick">${picked === key ? icon('check') : ''}</span></button>`;
  return `<section class="screen setup"><h1>আপনার সঙ্গী বেছে নিন</h1><p lang="en">Choose your companion</p>
    <div class="models">${card('girl', 'মেয়ে', 'Girl')}${card('boy', 'ছেলে', 'Boy')}</div>
    <div class="actions">${button('কণ্ঠ শুনুন', 'Hear the voice', 'voice-sample', { style: 'soft', glyph: 'sound' })}${button('শুরু করুন', 'Get started', 'start')}</div>
    <p class="hint">পরে বদলাতে পারবেন · You can change this later</p></section>`;
}

function homeScreen() {
  const doses = store.todaysDoses(state);
  const next = doses.find(dose => !dose.taken);
  const today = new Intl.DateTimeFormat('bn-BD', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'সুপ্রভাত' : hour < 17 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';
  return `<section class="screen home">
    <header class="head"><div><p>${today}</p><h1>${hello}, ${esc(state.profile.name)}</h1></div>
      <a class="avatar-link" href="#setup" aria-label="সঙ্গী বদলান · Change companion">${avatar()}</a></header>
    <div class="card next">${next ? `
      <div class="next-top"><div><p class="accent">পরের ওষুধ · ${timeBn(next.time)}</p><h2>${esc(next.bn)}</h2></div>
        <button type="button" class="round" data-a="say-dose" data-id="${esc(next.id)}" aria-label="শুনুন · Listen">${icon('sound')}</button></div>
      ${pillStrip(next.en)}
      ${button('খেয়েছি', 'Taken', 'take', { style: 'green big', glyph: 'check', data: `data-id="${esc(next.id)}"` })}`
    : `<div class="done">${icon('check')}<h2>${doses.length ? 'আজকের সব ওষুধ খাওয়া হয়েছে' : 'কোনো ওষুধ যোগ করা নেই'}</h2><p lang="en">${doses.length ? 'All done for today' : 'Add medicines in Family view'}</p></div>`}
    </div>
    <div class="side">
      ${button('জরুরি সাহায্য', 'Emergency SOS', 'sos', { style: 'red mobile-only', glyph: 'alert' })}
      <div class="card ask">${avatar('large')}<h2>আপনি কেমন আছেন?</h2>${linkButton('বলুন', 'Daily check-in', '#checkin', { glyph: 'mic' })}</div>
      ${linkButton('আপনি কেমন আছেন?', 'Daily check-in', '#checkin', { style: 'primary check-link', glyph: 'mic' })}
      ${progress(doses)}
      ${button('প্রেসক্রিপশন স্ক্যান', 'Scan prescription', 'scan', { style: 'soft', glyph: 'scan' })}
      <a class="switch mobile-only" href="#family" lang="en">${icon('users')} Family view</a>
    </div></section>`;
}

let reminderId;
function reminderScreen() {
  const doses = store.todaysDoses(state);
  const dose = doses.find(item => item.id === reminderId && !item.taken) ?? store.dueDose(state) ?? store.nextDose(state);
  reminderId = dose?.id;
  if (!dose) return `<section class="screen reminder"><div class="reminder-main">${avatar('large')}<h1>আজকের সব ওষুধ খাওয়া হয়েছে</h1>${linkButton('হোম', 'Home', '#home', { style: 'soft' })}</div></section>`;
  const data = `data-id="${esc(dose.id)}"`;
  return `<section class="screen reminder">
    <a class="close" href="#home" aria-label="বন্ধ করুন · Close">${icon('x')}</a>
    <div class="card photo">${pillStrip(dose.en)}<h2>${esc(dose.bn)} · ১টি</h2><p lang="en">${esc(dose.en)}</p></div>
    <div class="reminder-main">${avatar('large')}<h1>${timeBn(dose.time)}</h1><p class="sub">${dose.due ? 'ওষুধ খাওয়ার সময় হয়েছে' : 'পরের ওষুধ'}</p>
      ${button('খেয়েছি', 'Taken', 'take-home', { style: 'green huge', glyph: 'check', data })}
      ${button('পরে খাব', 'Remind me in 10 min', 'snooze', { style: 'amber big', glyph: 'clock', data })}
      <button type="button" class="replay" data-a="say-dose" ${data}>${icon('sound')} আবার শুনুন · Play again</button></div></section>`;
}

const feelings = [['ভালো আছি', 'I am fine', 'fine'], ['মাথা ঘুরছে', 'Dizzy', 'unwell'], ['ব্যথা করছে', 'In pain', 'unwell'], ['শ্বাসকষ্ট', 'Breathless', 'urgent']];
function checkinScreen() {
  return `<section class="screen checkin">${avatar('xl')}<h1>আপনি কেমন আছেন?</h1><p lang="en">How are you feeling today?</p>
    <div class="feelings">${feelings.map(([bn, en, level], i) => `<button type="button" class="feeling ${level}" data-a="feel" data-v="${i}">${label(bn, en)}</button>`).join('')}</div>
    ${button('বলুন', 'Tap and speak', 'speak-feeling', { glyph: 'mic' })}
    ${typeForm('feeling', 'অথবা এখানে লিখুন')}
    ${button('জরুরি সাহায্য', 'Emergency SOS', 'sos', { style: 'red mobile-only', glyph: 'alert' })}</section>`;
}

function medsScreen() {
  const doses = store.todaysDoses(state);
  return `<section class="screen meds">${heading('ওষুধ', 'Today’s medicines')}
    <ul class="list">${doses.map(dose => `<li><button type="button" class="card row ${dose.taken ? 'taken' : dose.due ? 'due' : ''}" data-a="open-dose" data-id="${esc(dose.id)}" ${dose.taken ? 'disabled' : ''}>
      <span class="tile">${icon(dose.taken ? 'check' : dose.due ? 'clock' : 'pill')}</span>
      ${label(esc(dose.bn), `${timeEn(dose.time)} · ${esc(dose.en)} · ${dose.taken ? 'Taken' : dose.due ? 'Due' : 'Later'}`)}</button></li>`).join('')}</ul>
    <div class="actions">${button('প্রেসক্রিপশন স্ক্যান', 'Scan prescription', 'scan', { style: 'soft', glyph: 'scan' })}
    ${linkButton('আরোগ্যে ফোন করুন', `Call Arogga · ${store.SHOPS[2].tel}`, `tel:${store.SHOPS[2].tel}`, { glyph: 'phone' })}</div></section>`;
}

function talkScreen() {
  const bubbles = [{ from: 'shongi', text: `${state.profile.name}, আজ কেমন আছেন?` }, ...state.chat]
    .map(item => `<p class="bubble ${item.from === 'me' ? 'me' : ''}">${esc(item.text)}</p>`).join('');
  return `<section class="screen talk">${heading('কথা', 'Talk with Shongi', avatar())}
    <div class="chat" role="log" aria-label="কথোপকথন">${bubbles}</div>
    <div class="controls">
      <div class="chips">${['ভালো আছি', 'একা লাগছে', 'ওষুধ কখন?'].map(text => `<button type="button" class="chip" data-a="say" data-v="${text}">${text}</button>`).join('')}</div>
      <button type="button" class="mic" data-a="speak-chat" aria-label="বলুন · Tap to talk">${icon('mic')}</button><p class="accent">চেপে বলুন · Tap to talk</p>
      ${typeForm('chat', 'অথবা এখানে লিখুন')}
    </div></section>`;
}

function bazarScreen() {
  return `<section class="screen bazar">${heading('বাজার', 'Say it, save it, call the shop')}
    <div class="add"><button type="button" class="mic-card" data-a="speak-item"><span>${icon('mic')}</span>${label('কী লাগবে বলুন', 'Say what you need')}</button>${typeForm('item', 'অথবা এখানে লিখুন')}</div>
    <div class="card saved"><div class="card-top"><h2>আমার তালিকা</h2>${state.bazar.length ? `<span class="badge">${icon('check')} সেভ হয়েছে</span>` : ''}</div>
      ${state.bazar.length ? `<ul>${state.bazar.map(item => `<li><span>${esc(item.text)}</span><button type="button" class="remove" data-a="remove-item" data-id="${esc(item.id)}" aria-label="মুছুন · Remove ${esc(item.text)}">${icon('x')}</button></li>`).join('')}</ul>` : '<p class="empty">তালিকা খালি · Your list is empty</p>'}</div>
    <div class="shops"><h2>ফোন করে অর্ডার দিন</h2><div>${store.SHOPS.map(shop => `<a class="card shop" href="tel:${shop.tel}"><span>${icon('phone')}</span>${label(shop.bn, `${shop.en} · ${shop.tel}`)}</a>`).join('')}</div></div></section>`;
}

const quizzes = {
  proverb: { title: 'প্রবাদ', questions: [['যত গর্জে তত ___ না', ['বর্ষে', 'হাসে', 'চলে'], 'বর্ষে'], ['অতি লোভে ___ নষ্ট', ['মাঝি', 'তাঁতি', 'চাষি'], 'তাঁতি'], ['দশের লাঠি একের ___', ['বোঝা', 'ছাতা', 'খেলা'], 'বোঝা']] },
  song: { title: 'গান', questions: [['আমার সোনার বাংলা, আমি তোমায় ___', ['ডাকি', 'ভালোবাসি', 'দেখি'], 'ভালোবাসি'], ['আয় আয় চাঁদ ___, টিপ দিয়ে যা', ['মামা', 'ভাই', 'দাদা'], 'মামা']] },
};
const groceries = ['চাল', 'ডাল', 'ডিম', 'দুধ', 'মাছ', 'লবণ', 'তেল', 'আলু'];
const shuffle = list => list.map(value => [Math.random(), value]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
let game;
function newGame(kind) {
  if (kind !== 'memory') return { kind, index: 0, message: '' };
  const mixed = shuffle(groceries);
  return { kind, wanted: mixed.slice(0, 3), choices: shuffle(mixed.slice(0, 6)), found: [], hidden: false, message: '' };
}
function gameBody() {
  if (game.kind === 'memory') {
    if (!game.hidden) return `<p class="question">মনে রাখুন</p><div class="remember">${game.wanted.map(item => `<span class="chip">${item}</span>`).join('')}</div>${button('মনে রেখেছি', 'I am ready', 'hide-list')}`;
    const done = game.found.length === game.wanted.length;
    return `<p class="question">${done ? 'দারুণ! সব মনে আছে' : 'তালিকায় কী কী ছিল?'}</p><div class="options">${game.choices.map(item => `<button type="button" class="feeling ${game.found.includes(item) ? 'fine' : ''}" data-a="guess" data-v="${item}" ${game.found.includes(item) ? 'disabled' : ''}>${item}</button>`).join('')}</div>`;
  }
  const question = quizzes[game.kind].questions[game.index];
  if (!question) return '<p class="question">দারুণ খেলেছেন!</p>';
  return `<p class="question">${question[0]}</p><div class="options">${question[1].map(item => `<button type="button" class="feeling" data-a="answer" data-v="${item}">${item}</button>`).join('')}</div>`;
}
function gamesScreen() {
  if (game) return `<section class="screen games">${heading(game.kind === 'memory' ? 'বাজারের তালিকা' : quizzes[game.kind].title, '2-minute brain game')}
    <div class="card play">${gameBody()}<p class="message" role="status">${game.message}</p>
    <div class="actions">${button('আবার', 'Play again', 'play', { style: 'soft', data: `data-v="${game.kind}"` })}${button('সব খেলা', 'All games', 'quit', { style: 'soft', glyph: 'back' })}</div></div></section>`;
  const card = (kind, glyph, bn, en) => `<button type="button" class="card game-card ${kind}" data-a="play" data-v="${kind}"><span class="tile">${icon(glyph)}</span>${label(bn, en)}${icon('next')}</button>`;
  return `<section class="screen games">${heading('খেলা', '2-minute brain games')}<div class="game-list">
    ${card('memory', 'bag', 'বাজারের তালিকা', 'Memory game')}${card('proverb', 'book', 'প্রবাদ', 'Finish the proverb')}${card('song', 'music', 'গান', 'Finish the song')}</div></section>`;
}

function familyScreen() {
  const { profile } = state;
  const doses = store.todaysDoses(state);
  const open = state.alerts.filter(alert => !alert.resolved);
  const call = telHref(profile.parentPhone);
  const alerts = open.length ? open.map(alert => `<div class="card alert" role="alert">${icon('alert')}<div><strong>${alert.type === 'sos' ? 'SOS pressed' : 'Red alert'} · ${new Date(alert.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</strong><p>${esc(alert.text)}</p>
      ${Number.isFinite(alert.lat) && Number.isFinite(alert.lng) ? `<a href="https://www.google.com/maps?q=${alert.lat},${alert.lng}" target="_blank" rel="noreferrer">Open location in Maps</a>` : ''}</div>
      <div class="alert-actions">${call ? `<a class="pill-btn red" href="${call}">${icon('phone')} Call now</a>` : '<a class="pill-btn red" href="#family" data-a="to-profile">Add phone number</a>'}<button type="button" class="pill-btn" data-a="resolve" data-id="${esc(alert.id)}">Mark resolved</button></div></div>`).join('')
    : `<div class="card calm">${icon('check')}<strong>No open alerts</strong></div>`;
  return `<section class="screen family" lang="en">
    <header class="head"><div><p>Family view · Sample data</p><h1>${esc(profile.name)}’s day</h1></div><a class="switch" href="#home">${icon('back')} Parent view</a></header>
    <div class="alerts">${alerts}</div>
    <div class="card today"><h2>Today · ${doses.filter(dose => dose.taken).length} of ${doses.length} taken</h2><ul>${doses.map(dose => `<li><div><strong>${esc(dose.en)}</strong><small>${timeEn(dose.time)}</small></div>
      <span class="status ${dose.taken ? 'taken' : dose.due ? 'due' : ''}">${dose.taken ? 'Taken' : dose.due ? 'Due' : 'Later'}</span>
      <button type="button" class="remove" data-a="remove-med" data-id="${esc(dose.id)}" aria-label="Remove ${esc(dose.en)}">${icon('x')}</button></li>`).join('')}</ul>
      <details data-keep="add-med"><summary>Add a medicine</summary><form data-form="med" class="fields"><label>Name in English<input name="en" required maxlength="60"></label><label>Name in Bangla<input name="bn" maxlength="60"></label><label>Time<input name="time" type="time" required></label><button class="pill-btn primary" type="submit">Add</button></form></details></div>
    <div class="aside">
      <div class="card"><h2>Last 7 days</h2><ol class="week">${store.week(state).map(day => `<li><span class="day ${day.status}">${day.status === 'all' ? icon('check') : ''}</span><small>${day.date.toLocaleDateString('en-US', { weekday: 'short' })}</small><span class="sr">${day.status === 'all' ? 'all taken' : day.status === 'some' ? 'some taken' : 'none taken'}</span></li>`).join('')}</ol></div>
      <div class="card"><h2>Emergency profile</h2><p>Blood group ${esc(profile.blood || 'not set')} · Allergy: ${esc(profile.allergy || 'none')}</p>
        <details data-keep="profile" id="profile"><summary>Edit details and phone numbers</summary><form data-form="profile" class="fields">
          <label>Parent’s name<input name="name" required maxlength="40" value="${esc(profile.name)}"></label>
          <label>Parent’s phone<input name="parentPhone" type="tel" maxlength="24" value="${esc(profile.parentPhone)}"></label>
          <label>Family phone (shown on SOS)<input name="familyPhone" type="tel" maxlength="24" value="${esc(profile.familyPhone)}"></label>
          <label>Blood group<input name="blood" maxlength="8" value="${esc(profile.blood)}"></label>
          <label>Allergies<input name="allergy" maxlength="80" value="${esc(profile.allergy)}"></label>
          <button class="pill-btn primary" type="submit">Save</button></form></details></div>
      <div class="card"><h2>Grocery list</h2><p>${state.bazar.length ? state.bazar.map(item => esc(item.text)).join(', ') : 'Nothing on the list yet.'}</p></div>
    </div></section>`;
}

/* ---------- dialogs: SOS and scan ---------- */
function showDialog(title, content) {
  dialog.innerHTML = `<div class="dialog-top"><h2 id="dialog-title">${title}</h2><button type="button" class="remove" data-a="close" aria-label="বন্ধ করুন · Close">${icon('x')}</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
}

function sos() {
  const alert = update(s => store.addAlert(s, { type: 'sos', text: `Emergency button pressed. Blood group ${s.profile.blood || 'not set'}, allergy: ${s.profile.allergy || 'none'}. Medicines: ${s.meds.map(med => med.en).join(', ') || 'none'}.` }));
  const family = telHref(state.profile.familyPhone);
  showDialog('জরুরি সাহায্য', `<a class="btn red big" href="tel:999">${icon('phone')}${label('৯৯৯ নম্বরে ফোন করুন', 'Call 999 emergency')}</a>
    ${family ? linkButton('পরিবারকে ফোন করুন', 'Call family', family, { glyph: 'phone' }) : ''}
    <p id="location" role="status">অবস্থান নেওয়া হচ্ছে… · Getting location…</p>
    <p class="note" lang="en">Prototype: the alert appears only in the Family view of this browser. Nobody else is notified, so call for help.</p>`);
  const status = text => { const box = $('#location'); if (box) box.textContent = text; };
  const failed = () => status('অবস্থান পাওয়া যায়নি · Location unavailable');
  if (!navigator.geolocation) return failed();
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    update(s => Object.assign(s.alerts.find(item => item.id === alert.id) ?? {}, { lat: coords.latitude, lng: coords.longitude }));
    status('অবস্থান যোগ হয়েছে · Location added');
  }, failed, { timeout: 10_000 });
}

const strips = [
  { bn: 'নাপা ৫০০', en: 'Napa 500', generic: 'Paracetamol', use: 'জ্বর ও ব্যথার ওষুধ' },
  { bn: 'এইস ৫০০', en: 'Ace 500', generic: 'Paracetamol', use: 'জ্বর ও ব্যথার ওষুধ' },
  { bn: 'সেকলো ২০', en: 'Seclo 20', generic: 'Omeprazole', use: 'গ্যাস্ট্রিকের ওষুধ' },
];
function scan(choice) {
  const found = strips[choice];
  const twin = found && strips.find(other => other !== found && other.generic === found.generic && state.meds.some(med => med.en.toLowerCase().startsWith(other.en.split(' ')[0].toLowerCase())));
  showDialog('ওষুধ চোখ', `<p class="note" lang="en">Demo: choose a sample strip. The camera is not used.</p>
    <div class="chips">${strips.map((item, i) => `<button type="button" class="chip" data-a="scan-pick" data-v="${i}">${item.bn}</button>`).join('')}</div>
    ${found ? `<div class="result"><h3>${found.bn}</h3><p>${found.use}</p><p lang="en">${found.en} · ${found.generic}</p></div>
      ${twin ? `<div class="result warn" role="alert"><h3>সাবধান! একই ওষুধ</h3><p>${twin.bn} আর ${found.bn} দুটোই প্যারাসিটামল। দুটো একসাথে খাবেন না, ডাক্তারকে জিজ্ঞেস করুন।</p><p lang="en">Same medicine under two brand names.</p></div>` : ''}` : ''}`);
  if (found) speak(`${found.bn}। ${found.use}।${twin ? ' সাবধান, একই ওষুধ দুবার খাবেন না।' : ''}`);
}

/* ---------- routing ---------- */
const screens = { setup: setupScreen, home: homeScreen, reminder: reminderScreen, checkin: checkinScreen, meds: medsScreen, talk: talkScreen, bazar: bazarScreen, games: gamesScreen, family: familyScreen };
const tabs = [['home', 'home', 'হোম'], ['games', 'game', 'খেলা'], ['meds', 'pill', 'ওষুধ'], ['bazar', 'bowl', 'বাজার'], ['talk', 'talk', 'কথা']];

function route() {
  const name = location.hash.slice(1);
  if (name !== 'family' && !state.companion) return 'setup';
  return Object.hasOwn(screens, name) ? name : 'home';
}

function render() {
  const name = route();
  const open = [...main.querySelectorAll('details[open]')].map(item => item.dataset.keep);
  const focused = main.contains(document.activeElement) ? document.activeElement.closest('[data-a]') : null;
  const bare = ['setup', 'reminder', 'family'].includes(name);
  $('#app').className = `app ${bare ? 'bare' : ''} on-${name}`;
  nav.hidden = bare;
  nav.innerHTML = `<a class="brand" href="#home">${avatar()}<span>সঙ্গী</span></a>
    ${tabs.map(([key, glyph, bn]) => `<a class="tab tab-${key}" href="#${key}" ${key === name || (key === 'home' && name === 'checkin') ? 'aria-current="page"' : ''}><span>${icon(glyph)}</span>${bn}</a>`).join('')}
    <div class="nav-end">${button('জরুরি সাহায্য', 'Emergency SOS', 'sos', { style: 'red', glyph: 'alert' })}<a class="switch" href="#family" lang="en">${icon('users')} Family view</a></div>`;
  main.innerHTML = screens[name]();
  for (const key of open) main.querySelector(`details[data-keep="${key}"]`)?.setAttribute('open', '');
  if (focused) main.querySelector(`[data-a="${focused.dataset.a}"]${focused.dataset.id ? `[data-id="${CSS.escape(focused.dataset.id)}"]` : ''}${focused.dataset.v ? `[data-v="${CSS.escape(focused.dataset.v)}"]` : ''}`)?.focus({ preventScroll: true });
  const chat = main.querySelector('.chat');
  if (chat) chat.scrollTop = chat.scrollHeight;
}

/* ---------- actions ---------- */
function feel(text, level) {
  if (level === 'fine' || !level) {
    toast('শুনে ভালো লাগলো · Glad to hear it');
    speak('শুনে ভালো লাগলো।');
    location.hash = '#home';
    return;
  }
  update(s => store.addAlert(s, { type: 'checkin', text: `Check-in answer: ${text}` }));
  if (level === 'urgent') return sos();
  showDialog('একটু বিশ্রাম নিন', `<p>Family view-তে সতর্কতা দেখানো হচ্ছে। কষ্ট বাড়লে জরুরি বোতাম চাপুন।</p><p class="note" lang="en">Prototype: the alert is visible only in this browser. Call your family if you need them.</p>${button('জরুরি সাহায্য', 'Emergency SOS', 'sos', { style: 'red', glyph: 'alert' })}`);
}
const heard = text => feel(text, store.healthConcern(text) ?? (/ভালো|ঠিক আছি|fine|good/i.test(text.normalize('NFC')) ? 'fine' : 'unwell'));

function say(text) {
  const answer = store.reply(text);
  const concern = store.healthConcern(text);
  update(s => {
    s.chat.push({ from: 'me', text }, { from: 'shongi', text: answer });
    s.chat = s.chat.slice(-20);
    if (concern) store.addAlert(s, { type: 'checkin', text: `Said to Shongi: ${text}` });
  });
  speak(answer);
}

function addItems(text) {
  const items = store.parseItems(text);
  if (!items.length) return;
  update(s => s.bazar.push(...items.map(item => ({ id: store.newId(), text: item }))));
  toast('তালিকায় যোগ হয়েছে · Saved to your list');
}

const actions = {
  pick: ({ v }) => { picked = v; render(); },
  'voice-sample': () => { const saved = state.companion; state.companion = picked; speak('আমি সঙ্গী। আমি আপনার সাথে আছি।'); state.companion = saved; },
  start: () => { update(s => { s.companion = picked; }); location.hash = '#home'; },
  take: ({ id }) => { update(s => store.markTaken(s, id)); toast('খেয়েছেন, ধন্যবাদ · Marked as taken'); },
  'take-home': ({ id }) => { actions.take({ id }); reminderId = undefined; location.hash = '#home'; },
  snooze: ({ id }) => { update(s => store.snooze(s, id)); reminderId = undefined; toast('১০ মিনিট পরে মনে করিয়ে দেব · I will remind you in 10 minutes'); location.hash = '#home'; },
  'say-dose': ({ id }) => { const dose = state.meds.find(med => med.id === id); if (dose) speak(`${state.profile.name}, ${timeBn(dose.time)}, ${dose.bn} খাওয়ার সময়।`); },
  'open-dose': ({ id }) => { reminderId = id; location.hash = '#reminder'; },
  feel: ({ v }) => feel(`${feelings[v][1]} (${feelings[v][0]})`, feelings[v][2]),
  'speak-feeling': (_, target) => listen(target, heard),
  say: ({ v }) => say(v),
  'speak-chat': (_, target) => listen(target, say),
  'speak-item': (_, target) => listen(target, addItems),
  'remove-item': ({ id }) => update(s => { s.bazar = s.bazar.filter(item => item.id !== id); }),
  'remove-med': ({ id }) => { if (confirm('Remove this medicine?')) update(s => { s.meds = s.meds.filter(med => med.id !== id); }); },
  resolve: ({ id }) => update(s => Object.assign(s.alerts.find(item => item.id === id) ?? {}, { resolved: true })),
  'to-profile': () => { const box = $('#profile'); box.open = true; box.querySelector('[name="parentPhone"]').focus(); },
  sos,
  scan: () => scan(),
  'scan-pick': ({ v }) => scan(Number(v)),
  close: () => dialog.close(),
  play: ({ v }) => { game = newGame(v); render(); },
  quit: () => { game = undefined; render(); },
  'hide-list': () => { game.hidden = true; render(); },
  guess: ({ v }) => {
    const right = game.wanted.includes(v);
    if (right) game.found.push(v);
    game.message = right ? 'ঠিক!' : 'এটা ছিল না, আবার চেষ্টা করুন';
    render();
  },
  answer: ({ v }) => {
    const right = quizzes[game.kind].questions[game.index][2] === v;
    if (right) game.index++;
    game.message = right ? 'ঠিক!' : 'আবার চেষ্টা করুন';
    render();
  },
};

document.addEventListener('click', event => {
  const target = event.target.closest('[data-a]');
  if (!target) return;
  if (target.dataset.a === 'to-profile') event.preventDefault();
  actions[target.dataset.a]?.(target.dataset, target);
});

document.addEventListener('submit', event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const body = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  const kind = form.dataset.form;
  if (kind === 'med') {
    if (!body.en) return;
    form.reset();
    update(s => s.meds.push({ id: store.newId(), en: body.en, bn: body.bn || body.en, time: body.time, since: store.dateKey() }));
    return toast('Medicine added');
  }
  if (kind === 'profile') {
    if (!body.name) return;
    update(s => Object.assign(s.profile, body));
    return toast('Saved on this device');
  }
  if (!body.text) return;
  form.reset();
  ({ feeling: heard, chat: say, item: addItems })[kind](body.text);
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return;
  stopListening();
  window.speechSynthesis?.cancel();
  if (dialog.open) dialog.close();
  if (route() !== 'games') game = undefined;
  if (route() !== 'setup') picked = undefined;
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});

// Another tab (parent or family) changed the data.
let stale = false;
window.addEventListener('storage', event => {
  if (event.key !== store.KEY) return;
  state = store.load(undefined, state);
  if (main.contains(document.activeElement) && document.activeElement.matches('input')) stale = true;
  else render();
});
main.addEventListener('focusout', () => setTimeout(() => {
  if (stale && !main.querySelector('input:focus')) { stale = false; render(); }
}));

// Open the full-screen reminder once per dose, and again after a snooze runs out.
const announced = new Map();
function checkReminder() {
  if (route() !== 'home' || dialog.open) return;
  const dose = store.dueDose(state);
  if (!dose) return;
  const mark = `${store.dateKey()}:${state.snooze[dose.id] ?? 0}`;
  if (announced.get(dose.id) === mark) return;
  announced.set(dose.id, mark);
  reminderId = dose.id;
  location.hash = '#reminder';
  speak(`${state.profile.name}, ${dose.bn} খাওয়ার সময় হয়েছে।`);
}
let day = store.dateKey();
setInterval(() => {
  if (day !== store.dateKey()) { day = store.dateKey(); render(); }
  checkReminder();
}, 20_000);

window.speechSynthesis?.getVoices();
render();
checkReminder();
