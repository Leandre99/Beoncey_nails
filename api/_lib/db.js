// Accès à Upstash Redis via son API REST (aucune dépendance npm).
// Variables fournies automatiquement par l'intégration Upstash/KV de Vercel.
const crypto = require('crypto');
const Core = require('../../js/core.js');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const K = { schedule: 'onglerie:schedule', bookings: 'onglerie:bookings', lock: 'onglerie:lock' };

const configured = () => !!(URL_ && TOKEN);

async function cmd(...args) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

async function getSchedule() {
  const raw = await cmd('GET', K.schedule);
  return raw ? JSON.parse(raw) : Core.DEFAULT_SCHEDULE;
}

async function saveSchedule(s) {
  await cmd('SET', K.schedule, JSON.stringify(Core.sanitizeSchedule(s)));
}

async function getBookings() {
  const flat = (await cmd('HGETALL', K.bookings)) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])); } catch (e) { /* ignore */ }
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

async function putBooking(b) { await cmd('HSET', K.bookings, b.id, JSON.stringify(b)); }
async function deleteBooking(id) { await cmd('HDEL', K.bookings, id); }

// Verrou court : empêche deux personnes de réserver le même créneau au même instant.
async function withLock(fn) {
  const token = crypto.randomUUID();
  for (let i = 0; i < 20; i++) {
    const ok = await cmd('SET', K.lock, token, 'NX', 'PX', '8000');
    if (ok === 'OK') {
      try { return await fn(); } finally {
        const cur = await cmd('GET', K.lock);
        if (cur === token) await cmd('DEL', K.lock);
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  const e = new Error('Le serveur est occupé, réessayez dans un instant.');
  e.status = 409;
  throw e;
}

function checkAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const given = String(req.headers['x-admin-password'] || '');
  if (!expected) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function newId() { return crypto.randomBytes(6).toString('hex'); }

module.exports = { configured, getSchedule, saveSchedule, getBookings, putBooking, deleteBooking, withLock, checkAdmin, newId };
