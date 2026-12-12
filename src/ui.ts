import { loadPreferences } from './model.js';
import type { Preferences } from './model.js';
import { androidListen, androidSpeak, hasNativeVoice } from './native.js';

export const prefs = loadPreferences();
export const t = (bn: string, en: string) => prefs.language === 'bn' ? bn : en;
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
export const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export function tel(phone: string) {
  const clean = phone.replace(/[^0-9+]/g, '');
  return /^\+?\d{3,24}$/.test(clean) ? 'tel:' + clean : '';
}
export function applyPreferences(next?: Partial<Preferences>) {
  if (next) {
    Object.assign(prefs, next);
    localStorage.setItem('shongi.preferences', JSON.stringify(prefs));
  }
  const root = document.documentElement;
  root.lang = prefs.language;
  root.classList.toggle('large-text', prefs.large);
  root.classList.toggle('contrast', prefs.contrast);
  root.classList.toggle('reduce-motion', prefs.motion);
}

let toastTimer: ReturnType<typeof setTimeout>;
export function toast(message: string) {
  const box = $('#toast');
  box.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.textContent = ''; }, 6000);
}
export const avatar = (size = '', companion = prefs.companion) =>
  '<img class="avatar ' + size + '" src="./images/' + (companion === 'boy' ? 'boy' : 'girl') + '.webp" alt="">';

export function speak(text: string, companion = prefs.companion) {
  const unavailable = () => toast(t('এই ডিভাইসে বাংলা কণ্ঠ নেই।', 'Speech is unavailable on this device.'));
  if (hasNativeVoice) {
    void androidSpeak(prefs.language, text, companion === 'boy').catch(unavailable);
    return;
  }
  if (!window.speechSynthesis) return toast(t('এই ব্রাউজারে কণ্ঠ নেই।', 'Speech is unavailable in this browser.'));
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = t('bn-BD', 'en');
  utterance.voice = speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith(prefs.language)) ?? null;
  if (!utterance.voice && speechSynthesis.getVoices().length && prefs.language === 'bn') {
    toast('এই ডিভাইসে বাংলা কণ্ঠ নেই।');
    return;
  }
  utterance.pitch = companion === 'boy' ? 0.85 : 1.1;
  utterance.rate = 0.9;
  utterance.onerror = event => { if (event.error !== 'canceled' && event.error !== 'interrupted') unavailable(); };
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}
type Recognition = {
  lang: string; start(): void; abort(): void;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
let recognition: Recognition | undefined;
let nativeListening: Promise<unknown> | undefined;
export function stopListening() {
  const active = recognition;
  recognition = undefined;
  nativeListening = undefined;
  active?.abort();
  document.querySelector('.listening')?.classList.remove('listening');
}
export function listen(target: HTMLElement, onText: (text: string) => void) {
  const Recognition = Reflect.get(window, 'SpeechRecognition') ?? Reflect.get(window, 'webkitSpeechRecognition');
  const fallback = () => {
    toast(t('শোনা যাচ্ছে না, নিচে লিখুন।', 'Voice input is unavailable. You can type instead.'));
    document.querySelector<HTMLElement>('.type input')?.focus();
  };
  if (recognition || nativeListening) return stopListening();
  if (hasNativeVoice) {
    const active = nativeListening = androidListen(prefs.language);
    target.classList.add('listening');
    void active.then(({ text }) => {
      if (nativeListening !== active) return;
      stopListening();
      if (text?.trim()) onText(text);
    }, () => {
      if (nativeListening !== active) return;
      stopListening();
      fallback();
    });
    return;
  }
  if (!Recognition) return fallback();
  const active: Recognition = recognition = new Recognition();
  active.lang = t('bn-BD', 'en-US');
  active.onresult = event => { const text = event.results[0][0].transcript; stopListening(); onText(text); };
  active.onerror = () => { if (recognition === active) { stopListening(); fallback(); } };
  active.onend = () => { if (recognition === active) stopListening(); };
  target.classList.add('listening');
  try { active.start(); } catch { stopListening(); fallback(); }
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function dateText(value: string | Date, compact = false) {
  const key = prefs.language + compact;
  let formatter = dateFormats.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(t('bn-BD', 'en-GB'), compact
      ? { weekday: 'short', day: 'numeric', month: 'short' }
      : { dateStyle: 'medium', timeStyle: 'short' });
    dateFormats.set(key, formatter);
  }
  return formatter.format(typeof value === 'string' ? new Date(value) : value);
}
export function doseTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return new Intl.DateTimeFormat(t('bn-BD', 'en-GB'), { hour: 'numeric', minute: '2-digit', timeZone: 'UTC', hour12: true })
    .format(new Date(Date.UTC(2000, 0, 1, hour, minute)));
}
