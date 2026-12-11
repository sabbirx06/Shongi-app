const allowed = new Set((Deno.env.get('SHONGI_SITE_ORIGINS') ?? '').split(',').filter(Boolean));
const apiKey = Deno.env.get('OPENAI_API_KEY');
const model = Deno.env.get('SHONGI_OPENAI_MODEL');
const url = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

Deno.serve(async request => {
  const origin = request.headers.get('Origin') ?? '';
  if (!allowed.has(origin)) return new Response(null, { status: 403 });
  const headers = {
    'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type', Vary: 'Origin',
  };
  const respond = (status: number, body?: object) => body ? Response.json(body, { status, headers }) : new Response(null, { status, headers });
  if (request.method === 'OPTIONS') return respond(204);
  if (request.method !== 'POST') return respond(405);
  if (!apiKey || !model || !url || !serviceKey) return respond(503);
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return respond(401);
  const size = Number(request.headers.get('content-length'));
  if (size > 1500) return respond(413);
  try {
    const user = await fetch(url + '/auth/v1/user', {
      headers: { apikey: serviceKey, authorization }, signal: AbortSignal.timeout(5000),
    });
    if (!user.ok) return respond(401);
    const { message, language } = await request.json();
    if (typeof message !== 'string' || !message.trim() || [...message].length > 200) return respond(400);
    const { id } = await user.json();
    const quota = await fetch(url + '/rest/v1/rpc/use_talk_quota', {
      method: 'POST', headers: { apikey: serviceKey, authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: id }), signal: AbortSignal.timeout(5000),
    });
    if (!quota.ok) return respond(503);
    if (await quota.json() !== true) return respond(429);
    const answer = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, store: false, max_output_tokens: 250,
        instructions: 'Write one or two brief warm sentences for an older adult in ' + (language === 'en' ? 'English' : 'Bangla') +
          '. Talk about everyday activities. Never give medical advice, drug recommendations, schedules, or dosage. For a health concern suggest contacting their family or a clinician. Do not claim to contact anyone or take any action.',
        input: message }),
      signal: AbortSignal.timeout(7000),
    });
    if (!answer.ok) return respond(502);
    const result = await answer.json();
    const text = result.output?.flatMap((item: { content?: { type: string; text?: string }[] }) => item.content ?? [])
      .find((item: { type: string }) => item.type === 'output_text')?.text;
    return text ? respond(200, { text: text.slice(0, 600) }) : respond(502);
  } catch { return respond(503); }
});
