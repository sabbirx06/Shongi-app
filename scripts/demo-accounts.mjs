import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const [, , url, output] = process.argv;
const service = process.env.SHONGI_DEMO_SERVICE_ROLE_KEY;
const key = process.env.SHONGI_DEMO_PUBLISHABLE_KEY;
if (!url || !output || !service || !key || new URL(url).origin !== url || !url.startsWith('https://')) {
  throw new Error('Usage: node scripts/demo-accounts.mjs https://DEMO-PROJECT.supabase.co .validation/judge-accounts.json');
}
if (!/^ey/.test(service) || JSON.parse(Buffer.from(service.split('.')[1], 'base64url')).role !== 'service_role') {
  throw new Error('Supply the legacy service role JWT for the isolated demo project.');
}

async function request(path, token, body, extra = {}) {
  const response = await fetch(url + path, {
    method: extra.method || 'POST', signal: AbortSignal.timeout(15_000),
    headers: { apikey: token === service ? service : key, 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}), ...extra.headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(path.split('?')[0] + ' failed with status ' + response.status);
  const result = await response.text();
  return result ? JSON.parse(result) : undefined;
}

const suffix = randomBytes(5).toString('hex');
const account = role => ({ email: role + '.' + suffix + '@example.test', password: randomBytes(24).toString('base64url') });
const parent = account('parent');
const family = account('family');
const created = [];
try {
  for (const testAccount of [parent, family]) {
    const user = await request('/auth/v1/admin/users', service, { ...testAccount, email_confirm: true });
    created.push(user.id);
  }
  const signIn = credentials => request('/auth/v1/token?grant_type=password', null, credentials);
  const [{ access_token: parentToken }, { access_token: familyToken }] = await Promise.all([signIn(parent), signIn(family)]);
  await request('/rest/v1/profiles', parentToken, { name: 'Demo parent' });
  const [invite] = await request('/rest/v1/family_links', parentToken, { email: family.email }, { headers: { Prefer: 'return=representation' } });
  await request('/rest/v1/rpc/accept_invite', familyToken, { invite: invite.code });
  await request('/rest/v1/rpc/save_medicine', parentToken, {
    previous: null, medicine_name: 'Demo medicine', translated_name: 'নমুনা ওষুধ',
    scheduled_time: '08:00', timezone_name: 'Asia/Dhaka', retire: false,
  });
  await writeFile(output, JSON.stringify({ parent, family }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Judge credentials saved to ' + output);
} catch (error) {
  const cleanup = await Promise.allSettled(created.map(id => request('/auth/v1/admin/users/' + id, service, undefined, { method: 'DELETE' })));
  if (cleanup.some(result => result.status === 'rejected')) {
    console.error('Cleanup failed for at least one demo user. Look for account names ending in ' + suffix + '@example.test.');
  }
  throw error;
}
