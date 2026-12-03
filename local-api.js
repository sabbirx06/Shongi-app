// Browser-only stand-in for the Shongi server.
// Every route the app used to call is answered here from localStorage,
// so the prototype runs on any static host (GitHub Pages) with no backend.

const dbKey = 'shongi.local.db';
const dayMs = 86_400_000;

function load() {
  try {
    const db = JSON.parse(localStorage.getItem(dbKey));
    if (db?.accounts) return db;
  } catch { /* Start fresh below. */ }
  return { accounts: [], sessions: {}, medications: [], confirmations: {}, checkIns: [], adherence: {} };
}

function save(db) {
  try { localStorage.setItem(dbKey, JSON.stringify(db)); } catch { /* Storage full or blocked: keep this visit working. */ }
}

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const id = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const localDate = (timezone, instant = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(instant);

async function hash(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function publicAccount({ passwordHash, ...account }) { return account; }

function createSession(db, account) {
  const token = id() + id();
  const expiresAt = new Date(Date.now() + 7 * dayMs).toISOString();
  db.sessions[token] = { accountId: account.id, expiresAt };
  save(db);
  return { account: publicAccount(account), token, expiresAt };
}

function requireAccount(db, token) {
  const session = token && db.sessions[token];
  const account = session && Date.parse(session.expiresAt) > Date.now() && db.accounts.find(item => item.id === session.accountId);
  if (!account) throw new ApiError(401, 'Session is invalid or expired');
  return account;
}

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function medicationInput(body) {
  const label = String(body?.label ?? '').trim();
  const reminderTime = String(body?.reminderTime ?? '');
  if (!label || label.length > 120) throw new ApiError(400, 'Enter a medicine name (up to 120 characters).');
  if (!timePattern.test(reminderTime)) throw new ApiError(400, 'Use 24-hour HH:mm');
  return { label, reminderTime };
}

function checkInInput(body) {
  const contactName = String(body?.contactName ?? '').trim();
  const scheduledAt = String(body?.scheduledAt ?? '');
  if (!contactName || contactName.length > 80) throw new ApiError(400, 'Enter a contact name (up to 80 characters).');
  if (!(Date.parse(scheduledAt) > Date.now())) throw new ApiError(400, 'Choose a future time');
  return { contactName, scheduledAt };
}

function weekChecklist(db, account) {
  const today = localDate(account.timezone);
  const [year, month, day] = today.split('-').map(Number);
  const mondayOffset = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const marks = db.adherence[account.id] ?? {};
  return Array.from({ length: 7 }, (_, index) => {
    const instant = new Date(Date.UTC(year, month - 1, day - mondayOffset + index));
    const date = instant.toISOString().slice(0, 10);
    return {
      date,
      label: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(instant),
      isToday: date === today,
      isFuture: date > today,
      takenOnTime: Boolean(marks[date]),
      markedAt: marks[date] ?? null,
    };
  });
}

const companionReplies = {
  bn: [
    [/(ভালো নেই|খারাপ|কষ্ট|ব্যথা|অসুস্থ|মাথা)/, 'শুনে খারাপ লাগছে। একটু বিশ্রাম নিন আর পানি খান। কষ্ট বাড়লে এখনই পরিবারের কাউকে ফোন করুন, বা জরুরি বোতাম চাপুন।'],
    [/(ওষুধ|ঔষধ)/, 'ওষুধের সময়সূচি "ওষুধ" পাতায় আছে। খাওয়ার পর "খেয়েছি" চাপলেই আপনার পরিবার জানতে পারবে।'],
    [/(একা|মন খারাপ|নিঃসঙ্গ)/, 'আমি আছি আপনার সাথে। চাইলে আজ সন্ধ্যায় ছেলে বা মেয়ের সাথে একটা ফোনের সময় ঠিক করে দিই?'],
    [/(ভালো|আলহামদুলিল্লাহ|ঠিক আছি)/, 'শুনে খুব ভালো লাগলো! আজ কি একটু হাঁটতে বের হয়েছিলেন?'],
  ],
  en: [
    [/(not well|bad|pain|hurt|sick|dizzy)/i, 'I am sorry to hear that. Please rest and drink some water. If it gets worse, call your family now or press the Emergency button.'],
    [/(medicine|pill|tablet)/i, 'Your schedule is on the Medicine page. Tap "Taken" after each dose so your family can see it.'],
    [/(lonely|alone|sad)/i, 'I am here with you. Would you like to plan a call with your son or daughter this evening?'],
    [/(good|fine|great|well)/i, 'That is lovely to hear! Did you get a chance to go for a short walk today?'],
  ],
};

function companionReply(language, message) {
  const list = companionReplies[language] ?? companionReplies.en;
  const match = list.find(([pattern]) => pattern.test(message));
  if (match) return match[1];
  return language === 'bn'
    ? 'আপনার কথা শুনছি। আরেকটু বলুন, আজ সারাদিন কী কী করলেন?'
    : 'I am listening. Tell me a little more, how did you spend your day?';
}

const pharmacyUrls = {
  arogga: 'https://www.arogga.com/category-home/medicines',
  lazzpharma: 'https://www.lazzpharma.com/',
};

export async function localRequest(path, { method = 'GET', body, token } = {}) {
  const db = load();
  const parts = path.split('/').filter(Boolean);
  const route = `${method} /${parts.join('/')}`;

  if (route === 'POST /auth/register') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const displayName = String(body?.displayName ?? '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(400, 'Enter a valid email address.');
    if (password.length < 12) throw new ApiError(400, 'Use at least 12 characters for your password.');
    if (!displayName) throw new ApiError(400, 'Enter your name.');
    if (db.accounts.some(account => account.email === email)) throw new ApiError(409, 'An account with this email already exists on this device.');
    const account = {
      id: id(), email, displayName,
      language: body?.language === 'en' ? 'en' : 'bn',
      timezone: String(body?.timezone || 'Asia/Dhaka'),
      passwordHash: await hash(password),
    };
    db.accounts.push(account);
    return createSession(db, account);
  }

  if (route === 'POST /auth/login') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const account = db.accounts.find(item => item.email === email);
    if (!account || account.passwordHash !== await hash(String(body?.password ?? ''))) throw new ApiError(401, 'Email or password is incorrect.');
    return createSession(db, account);
  }

  if (route === 'DELETE /auth/session') {
    delete db.sessions[token];
    save(db);
    return;
  }

  const account = requireAccount(db, token);
  const today = localDate(account.timezone);
  const ownMed = medId => {
    const med = db.medications.find(item => item.id === medId && item.accountId === account.id);
    if (!med) throw new ApiError(404, 'Medication not found');
    return med;
  };
  const ownCall = callId => {
    const call = db.checkIns.find(item => item.id === callId && item.accountId === account.id);
    if (!call) throw new ApiError(404, 'Check-in not found');
    return call;
  };

  if (route === 'GET /today') {
    const medications = db.medications
      .filter(med => med.accountId === account.id)
      .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime))
      .map(({ id: medId, label, reminderTime }) => {
        const confirmedAt = db.confirmations[medId]?.[today] ?? null;
        return { id: medId, label, reminderTime, confirmedAt, status: confirmedAt ? 'taken' : 'unconfirmed' };
      });
    const upcomingCheckIns = db.checkIns
      .filter(call => call.accountId === account.id && Date.parse(call.scheduledAt) >= Date.now())
      .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
      .slice(0, 20)
      .map(({ id: callId, contactName, scheduledAt }) => ({ id: callId, contactName, scheduledAt }));
    return { date: today, timezone: account.timezone, medications, upcomingCheckIns, weekChecklist: weekChecklist(db, account) };
  }

  if (route === 'POST /medications') {
    const med = { id: id(), accountId: account.id, createdDate: today, ...medicationInput(body) };
    db.medications.push(med);
    save(db);
    return { id: med.id, label: med.label, reminderTime: med.reminderTime };
  }

  if (parts[0] === 'medications' && parts.length === 2 && method === 'PUT') {
    const med = Object.assign(ownMed(parts[1]), medicationInput(body));
    save(db);
    return { id: med.id, label: med.label, reminderTime: med.reminderTime };
  }

  if (parts[0] === 'medications' && parts.length === 2 && method === 'DELETE') {
    ownMed(parts[1]);
    db.medications = db.medications.filter(item => item.id !== parts[1]);
    delete db.confirmations[parts[1]];
    save(db);
    return;
  }

  if (parts[0] === 'medications' && parts[2] === 'confirmations' && method === 'PUT') {
    const med = ownMed(parts[1]);
    const date = parts[3];
    if (!datePattern.test(date) || date > today || date < med.createdDate) throw new ApiError(404, 'Scheduled dose not found for that date');
    db.confirmations[med.id] ??= {};
    db.confirmations[med.id][date] ??= new Date().toISOString();
    save(db);
    return { medicationId: med.id, date, confirmedAt: db.confirmations[med.id][date], status: 'taken' };
  }

  if (route === 'POST /check-ins') {
    const call = { id: id(), accountId: account.id, ...checkInInput(body) };
    db.checkIns.push(call);
    save(db);
    return { id: call.id, contactName: call.contactName, scheduledAt: call.scheduledAt };
  }

  if (parts[0] === 'check-ins' && parts.length === 2 && method === 'PUT') {
    const call = Object.assign(ownCall(parts[1]), checkInInput(body));
    save(db);
    return { id: call.id, contactName: call.contactName, scheduledAt: call.scheduledAt };
  }

  if (parts[0] === 'check-ins' && parts.length === 2 && method === 'DELETE') {
    ownCall(parts[1]);
    db.checkIns = db.checkIns.filter(item => item.id !== parts[1]);
    save(db);
    return;
  }

  if (parts[0] === 'adherence' && parts.length === 2) {
    const date = parts[1];
    if (!datePattern.test(date)) throw new ApiError(400, 'Invalid date');
    db.adherence[account.id] ??= {};
    if (method === 'PUT') {
      if (date > today) throw new ApiError(400, 'Choose today or an earlier date');
      db.adherence[account.id][date] = new Date().toISOString();
      save(db);
      return { date, takenOnTime: true, markedAt: db.adherence[account.id][date] };
    }
    if (method === 'DELETE') {
      delete db.adherence[account.id][date];
      save(db);
      return;
    }
  }

  if (route === 'POST /orders/request') {
    const pharmacy = body?.pharmacy === 'lazzpharma' ? 'lazzpharma' : 'arogga';
    return {
      kind: 'order-handoff',
      directOrderAvailable: false,
      pharmacy,
      medicineName: String(body?.medicineName ?? '').trim(),
      quantity: Number(body?.quantity) || 1,
      checkoutUrl: pharmacyUrls[pharmacy],
      message: 'Direct pharmacy ordering is not connected yet. Continue on the pharmacy website to confirm price, provide any prescription, and place your order.',
    };
  }

  if (route === 'POST /companion/reply') {
    const message = String(body?.message ?? '').trim();
    if (!message) throw new ApiError(400, 'Enter a message to start chatting.');
    await new Promise(resolve => setTimeout(resolve, 600));
    return { reply: companionReply(account.language, message) };
  }

  throw new ApiError(404, 'Not found');
}
