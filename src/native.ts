import config from './config.js';
import { remove, rpc } from './api.js';
import type { Care, Preferences } from './model.js';

type Bridge = { postMessage(message: string): void; onmessage: ((message: MessageEvent<string>) => void) | null };
type NativeStatus = { notifications: boolean; exact: boolean; fcm: boolean; token?: string; error?: string; text?: string };
const bridge: Bridge | undefined = Reflect.get(window, 'ShongiAndroid');
export const isAndroid = Boolean(bridge);
export const hasNativeVoice = isAndroid && navigator.userAgent.includes(' ShongiNativeVoice');
let requestId = 0;
const pending = new Map<number, (value: NativeStatus) => void>();
if (bridge) bridge.onmessage = (event) => {
  try {
    const result = JSON.parse(event.data);
    pending.get(result.request)?.(result);
  } catch { /* Ignore malformed bridge responses. */ }
};

function native(action: string, payload?: object): Promise<NativeStatus> {
  if (!bridge) return Promise.reject(new Error('Android bridge unavailable'));
  const request = ++requestId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(request); reject(new Error('Android did not respond.')); }, action === 'enable-push' || action === 'listen' ? 120_000 : 15_000);
    pending.set(request, result => {
      clearTimeout(timer);
      pending.delete(request);
      if (result.error) reject(new Error(result.error));
      else resolve(result);
    });
    bridge.postMessage(JSON.stringify({ action, request, ...payload }));
  });
}
export const androidStatus = () => native('status');
export const androidListen = (language: Preferences['language']) => native('listen', { language });
export const androidSpeak = (language: Preferences['language'], text: string, lowPitch: boolean) => native('speak', { language, text, lowPitch });
export const androidAlarmSettings = () => native('alarm-settings');
export const releasePhoto = () => isAndroid ? native('clear-photo') : Promise.resolve();
export const syncNative = (owner: string, care: Care, language: Preferences['language']) => isAndroid ? native('schedule', {
  owner, language,
  medicines: care.medicines.map(({ id, local_time, zone, first_day, last_day }) => ({ id, local_time, zone, first_day, last_day })),
  logs: care.logs,
}) : Promise.resolve();

let registered: string | undefined;
const deviceKey = 'shongi.push.device';
export async function enablePush() {
  if (isAndroid) {
    const status = await native('enable-push');
    if (!status.notifications || !status.token) return false;
    await rpc('register_device', { device: status.token, details: null });
    registered = status.token;
    localStorage.setItem(deviceKey, status.token);
    return true;
  }
  if (!config.vapid || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
  if (await Notification.requestPermission() !== 'granted') return false;
  const worker = await navigator.serviceWorker.ready;
  const subscription = await worker.pushManager.getSubscription() ?? await worker.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: config.vapid,
  });
  await rpc('register_device', { device: subscription.endpoint, details: subscription.toJSON() });
  localStorage.setItem(deviceKey, subscription.endpoint);
  return true;
}

export async function refreshNativePush() {
  if (!isAndroid || !localStorage.getItem(deviceKey)) return;
  const status = await native('token');
  if (!status.token || status.token === registered || !status.notifications) return;
  await rpc('register_device', { device: status.token, details: null });
  const old = localStorage.getItem(deviceKey);
  if (old && old !== status.token) await remove('push_devices', 'id=eq.' + encodeURIComponent(old));
  localStorage.setItem(deviceKey, status.token);
  registered = status.token;
}

export async function clearNotifications() {
  const device = localStorage.getItem(deviceKey);
  const clear = isAndroid ? native('clear') : navigator.serviceWorker?.getRegistration().then(async worker => {
    const subscription = await worker?.pushManager.getSubscription();
    await subscription?.unsubscribe();
    (await worker?.getNotifications())?.forEach(notification => notification.close());
  });
  await Promise.allSettled([clear, device ? remove('push_devices', 'id=eq.' + encodeURIComponent(device)) : undefined]);
  registered = undefined;
  localStorage.removeItem(deviceKey);
}
