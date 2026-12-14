// Accès à Upstash Redis via son API REST (aucune dépendance npm).
// Variables fournies automatiquement par l'intégration Upstash/KV de Vercel.
const crypto = require('crypto');
const Core = require('../../js/core.js');
const Api = require('../../js/api.js');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const K = { schedule: 'onglerie:schedule', bookings: 'onglerie:bookings', lock: 'onglerie:lock', products: 'onglerie:products', orders: 'onglerie:orders', tg: 'onglerie:telegram' };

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

async function hvals(key) {
  const flat = (await cmd('HGETALL', key)) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])); } catch (e) { /* ignore */ }
  }
  return out;
}

const db = {
  async getSchedule() {
    const raw = await cmd('GET', K.schedule);
    return raw ? JSON.parse(raw) : Core.DEFAULT_SCHEDULE;
  },
  async saveSchedule(s) { await cmd('SET', K.schedule, JSON.stringify(Core.sanitizeSchedule(s))); },
  async getBookings() { return (await hvals(K.bookings)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)); },
  async putBooking(b) { await cmd('HSET', K.bookings, b.id, JSON.stringify(b)); },
  async deleteBooking(id) { await cmd('HDEL', K.bookings, id); },
  async getProducts() {
    const raw = await cmd('GET', K.products);
    return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(Core.DEFAULT_PRODUCTS));
  },
  async saveProducts(list) { await cmd('SET', K.products, JSON.stringify(list)); },
  async getOrders() { return (await hvals(K.orders)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
  async putOrder(o) { await cmd('HSET', K.orders, o.id, JSON.stringify(o)); },
  async getTg() { const raw = await cmd('GET', K.tg); return raw ? JSON.parse(raw) : []; },
  async saveTg(list) { await cmd('SET', K.tg, JSON.stringify(list)); },
  newId: () => crypto.randomBytes(6).toString('hex'),

  // Verrou court : empêche deux personnes de prendre le même créneau / le dernier produit au même instant.
  async withLock(fn) {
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
    throw Object.assign(new Error('Le serveur est occupé, réessayez dans un instant.'), { status: 409 });
  },
};

function checkAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD || '';
  const given = String(req.headers['x-admin-password'] || '');
  if (!expected) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Fabrique une fonction Vercel à partir d'une route de js/api.js */
function route(name, { method = 'POST', admin = false } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== method) return res.status(405).json({ error: 'Méthode non autorisée.' });
    if (!configured()) return res.status(503).json({ error: 'no-db' });
    if (admin && !checkAdmin(req)) {
      await new Promise((r) => setTimeout(r, 600));
      return res.status(401).json({ error: 'Mot de passe incorrect.' });
    }
    const out = await Api.make(db, { telegramToken: process.env.TELEGRAM_BOT_TOKEN })[name](req.body || {});
    res.status(out.status).json(out.body);
  };
}

module.exports = { route };
