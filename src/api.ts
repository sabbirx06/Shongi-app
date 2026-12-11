import config from './config.js';
import { addDays, dateKey, emptyProfile, isId } from './model.js';
import type { Alert, Care, Checkin, DoseLog, FamilyLink, Food, Grocery, Medicine, Profile } from './model.js';

type User = { id: string; email?: string };
type Session = { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number; user: User };
const sessionKey = 'shongi.session';
export const configured = Boolean(config.key && config.url);
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function readSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(sessionKey) ?? 'null'); } catch { return null; }
}
export function currentUser() { return readSession()?.user ?? null; }
function setSession(session: Session) {
  session.expires_at ??= Math.floor(Date.now() / 1000) + (session.expires_in ?? 0);
  localStorage.setItem(sessionKey, JSON.stringify(session));
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  if (!configured) throw new ApiError('The care server has not been configured.', 0);
  const headers = new Headers(options.headers);
  headers.set('apikey', config.key);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json');
  const response = await fetch(config.url + path, { ...options, headers, signal: options.signal ?? AbortSignal.timeout(10_000) });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const message = error.message ?? error.msg ?? error.error_description ?? error.error;
    throw new ApiError(typeof message === 'string' ? message : 'The server could not finish this request.', response.status);
  }
  if (response.status === 204 || response.headers.get('content-length') === '0') return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

let refresh: Promise<Session> | undefined;
async function token(): Promise<string> {
  const getFresh = async () => {
    const session = readSession();
    if (!session) throw new ApiError('Sign in first.', 401);
    if ((session.expires_at ?? 0) > Date.now() / 1000 + 45) return session;
    const rotated = await request<Session>('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
    if (readSession()?.refresh_token !== session.refresh_token) throw new ApiError('Account changed. Try again.', 401);
    setSession(rotated);
    return rotated;
  };
  refresh ??= (navigator.locks ? navigator.locks.request(sessionKey, getFresh) : getFresh())
    .finally(() => { refresh = undefined; });
  return (await refresh).access_token;
}

export async function authenticate(email: string, password: string, signup: boolean) {
  const redirect = new URL(location.pathname, location.origin).href;
  const path = signup ? '/signup?redirect_to=' + encodeURIComponent(redirect) : '/token?grant_type=password';
  const result = await request<Session>('/auth/v1' + path, { method: 'POST', body: JSON.stringify({ email, password }) });
  if (result.access_token) setSession(result);
  return currentUser();
}
export async function signOut() {
  try { await request('/auth/v1/logout?scope=local', { method: 'POST' }, await token()); }
  catch { /* The local session still clears when offline. */ }
  finally { localStorage.removeItem(sessionKey); }
}
export async function rest<T>(path: string, options: RequestInit = {}) {
  return request<T>('/rest/v1/' + path, options, await token());
}
export const rpc = <T>(name: string, body: object) => rest<T>('rpc/' + name, { method: 'POST', body: JSON.stringify(body) });
export const functions = async <T>(name: string, body: object) => request<T>('/functions/v1/' + name, {
  method: 'POST', body: JSON.stringify(body),
}, await token());
export const insert = <T>(table: string, body: object, prefer = 'return=minimal') => rest<T>(table, {
  method: 'POST', body: JSON.stringify(body), headers: { Prefer: prefer },
});
export const remove = (table: string, query: string) => rest(table + '?' + query, { method: 'DELETE' });

export function familyLinks() { return rest<FamilyLink[]>('family_links?select=*&order=email'); }
export async function careFor(owner: string): Promise<Care> {
  if (!isId(owner)) throw new Error('Invalid account');
  const byOwner = 'owner_id=eq.' + owner;
  const since = addDays(dateKey(), -8);
  const [profiles, medicines, logs, alerts, checkins, groceries] = await Promise.all([
    rest<Profile[]>('profiles?id=eq.' + owner),
    rest<Medicine[]>('medicines?' + byOwner + '&or=(last_day.is.null,last_day.gte.' + since + ')&order=local_time'),
    rest<(DoseLog & { medicines: { owner_id: string } })[]>('doses?select=*,medicines!inner(owner_id)&medicines.' + byOwner + '&day=gte.' + since),
    rest<Alert[]>('alerts?' + byOwner + '&order=received_at.desc&limit=30'),
    rest<Checkin[]>('checkins?' + byOwner + '&order=received_at.desc&limit=30'),
    rest<Grocery[]>('groceries?' + byOwner + '&order=created_at.desc'),
  ]);
  return { profile: profiles[0] ?? { ...emptyProfile }, medicines, logs, alerts, checkins, groceries };
}
export function foodFor() {
  return rest<Food[]>('food?order=day.desc,created_at.desc&limit=100');
}
export async function sendSos(owner: string, id: string) {
  await insert('alerts?on_conflict=owner_id,id', { id, kind: 'sos', text: 'SOS' }, 'resolution=ignore-duplicates,return=minimal');
  const [receipt] = await rest<Alert[]>('alerts?owner_id=eq.' + owner + '&id=eq.' + id + '&kind=eq.sos');
  if (!receipt) throw new Error('No server receipt');
  return receipt;
}

const voicePath = (owner: string, member: string) => '/storage/v1/object/family-voice/' + owner + '/' + member + '/reminder';
export async function saveVoice(owner: string, member: string, clip: Blob) {
  return request(voicePath(owner, member), {
    method: 'POST', body: clip, headers: { 'Content-Type': clip.type.split(';')[0], 'x-upsert': 'true' },
  }, await token());
}
export async function readVoice(owner: string, member: string) {
  const response = await fetch(config.url + voicePath(owner, member).replace('/object/', '/object/authenticated/'), {
    headers: { apikey: config.key, Authorization: 'Bearer ' + await token() },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ApiError('Family recording unavailable.', response.status);
  return response.blob();
}
