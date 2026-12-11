import webPush from 'npm:web-push@3.6.7';

type Delivery = { owner_id: string; alert_id: string; device_id: string; recipient_id: string; attempts: number };
type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
type Device = { id: string; user_id: string; subscription: Subscription | null };
const env = (key: string) => Deno.env.get(key) || '';
const base = env('SUPABASE_URL');
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
const secret = env('SHONGI_DISPATCH_SECRET');
const vapid = { subject: env('SHONGI_VAPID_SUBJECT'), publicKey: env('SHONGI_VAPID_PUBLIC_KEY'), privateKey: env('SHONGI_VAPID_PRIVATE_KEY') };
const fcm = env('SHONGI_FCM_SERVICE_ACCOUNT') ? JSON.parse(env('SHONGI_FCM_SERVICE_ACCOUNT')) : null;
const allowedPush = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)+push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/;
const timeout = () => AbortSignal.timeout(8_000);

async function rest<T>(path: string, method = 'GET'): Promise<T> {
  const response = await fetch(base + '/rest/v1/' + path, {
    method, signal: timeout(), headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
    body: method === 'POST' ? '{}' : undefined,
  });
  if (!response.ok) throw new Error('Dispatch database request failed: ' + response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const encode = (value: string | Uint8Array) => btoa(String.fromCharCode(...(typeof value === 'string' ? new TextEncoder().encode(value) : value)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
let fcmToken: Promise<{ access_token: string; expires: number }> | undefined;
async function authorizeFcm() {
  if (fcmToken) {
    const existing = await fcmToken;
    if (existing.expires > Date.now()) return existing.access_token;
  }
  if (!fcm?.private_key || !fcm?.client_email || !/^[a-z0-9-]+$/.test(fcm.project_id)) throw new Error('FCM is not configured.');
  fcmToken = (async () => {
    const tokenUrl = 'https://oauth2.googleapis.com/token';
    const privateKey = fcm.private_key.replace(/-----[^-]+-----|\s/g, '');
    const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(privateKey), char => char.charCodeAt(0)),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const now = Math.floor(Date.now() / 1000);
    const claims = encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + encode(JSON.stringify({
      iss: fcm.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: tokenUrl, iat: now, exp: now + 3600,
    }));
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(claims));
    const response = await fetch(tokenUrl, {
      method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: claims + '.' + encode(new Uint8Array(signature)) }), signal: timeout(),
    });
    if (!response.ok) throw new Error('FCM authorization failed: ' + response.status);
    const auth = await response.json();
    if (!auth.access_token) throw new Error('FCM returned no token');
    return { access_token: auth.access_token as string, expires: Date.now() + (auth.expires_in - 60) * 1000 };
  })().catch(error => { fcmToken = undefined; throw error; });
  return (await fcmToken).access_token;
}

async function deliver(job: Delivery) {
  const deviceFilter = 'id=eq.' + encodeURIComponent(job.device_id) + '&user_id=eq.' + job.recipient_id;
  const jobFilter = 'owner_id=eq.' + job.owner_id + '&alert_id=eq.' + job.alert_id + '&device_id=eq.' + encodeURIComponent(job.device_id) +
    '&attempts=eq.' + job.attempts;
  const [devices, links, alerts] = await Promise.all([
    rest<Device[]>('push_devices?' + deviceFilter),
    rest<object[]>('family_links?select=owner_id&owner_id=eq.' + job.owner_id + '&family_id=eq.' + job.recipient_id + '&limit=1'),
    rest<object[]>('alerts?select=id&owner_id=eq.' + job.owner_id + '&id=eq.' + job.alert_id + '&acknowledged_at=is.null'),
  ]);
  const device = devices[0];
  if (!device || !links.length || !alerts.length) {
    await rest('push_deliveries?' + jobFilter, 'DELETE');
    return;
  }
  const data = { id: job.alert_id, parent: job.owner_id };
  let response: Response;
  let expired: boolean;
  if (device.subscription) {
    const endpoint = new URL(device.subscription.endpoint);
    if (endpoint.protocol !== 'https:' || endpoint.port || endpoint.username || endpoint.password || !allowedPush.test(endpoint.hostname)) {
      await rest('push_deliveries?' + jobFilter, 'DELETE');
      return;
    }
    const req = webPush.generateRequestDetails(device.subscription, JSON.stringify(data), {
      vapidDetails: vapid, TTL: 600, urgency: 'high',
    });
    response = await fetch(endpoint, { method: 'POST', headers: req.headers,
      body: new Uint8Array(req.body ?? []), redirect: 'error', signal: timeout() });
    expired = response.status === 404 || response.status === 410;
  } else {
    response = await fetch('https://fcm.googleapis.com/v1/projects/' + fcm?.project_id + '/messages:send', {
      method: 'POST', headers: { Authorization: 'Bearer ' + await authorizeFcm(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token: device.id, data, android: { priority: 'HIGH', ttl: '600s' } } }), signal: timeout(),
    });
    const result = await response.json().catch(() => ({}));
    expired = response.status === 404 && result.error?.details?.some((item: { errorCode?: string }) => item.errorCode === 'UNREGISTERED');
  }
  if (expired) await rest('push_devices?' + deviceFilter, 'DELETE');
  else if (response.ok) await rest('push_deliveries?' + jobFilter, 'DELETE');
  else throw new Error('Push provider rejected a delivery: ' + response.status);
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!secret || request.headers.get('x-shongi-dispatch') !== secret) return new Response(null, { status: 403 });
  try {
    const jobs = await rest<Delivery[]>('rpc/claim_push_deliveries', 'POST');
    const results = await Promise.allSettled(jobs.map(deliver));
    const failures = results.filter(result => result.status === 'rejected');
    for (const failure of failures) console.error(failure.reason instanceof Error ? failure.reason.message : 'Care push failed');
    return Response.json({ claimed: jobs.length, retrying: failures.length });
  } catch {
    return new Response(null, { status: 503 });
  }
});
