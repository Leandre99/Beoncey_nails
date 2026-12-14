// Cloudflare Pages Functions — accès à Upstash Redis (API REST) + branchement sur js/api.js.
// Variables à définir dans Cloudflare (Settings → Variables and Secrets) :
//   KV_REST_API_URL, KV_REST_API_TOKEN, ADMIN_PASSWORD, TELEGRAM_BOT_TOKEN (notifications, facultatif)
import Core from '../../js/core.js';
import Api from '../../js/api.js';

const K = { schedule: 'onglerie:schedule', bookings: 'onglerie:bookings', lock: 'onglerie:lock', products: 'onglerie:products', orders: 'onglerie:orders', tg: 'onglerie:telegram' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function makeDb(env) {
  const URL_ = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const TOKEN = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;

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

  return {
    configured: () => !!(URL_ && TOKEN),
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
    newId() {
      const b = new Uint8Array(6);
      crypto.getRandomValues(b);
      return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    },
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
        await sleep(150);
      }
      throw Object.assign(new Error('Le serveur est occupé, réessayez dans un instant.'), { status: 409 });
    },
  };
}

async function sha256(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}
async function checkAdmin(request, env) {
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const a = await sha256(request.headers.get('x-admin-password') || '');
  const b = await sha256(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Fabrique un handler Cloudflare à partir d'une route de js/api.js */
export function route(name, { admin = false } = {}) {
  return async ({ request, env }) => {
    const db = makeDb(env);
    if (!db.configured()) return json({ error: 'no-db' }, 503);
    if (admin && !(await checkAdmin(request, env))) {
      await sleep(600);
      return json({ error: 'Mot de passe incorrect.' }, 401);
    }
    let body = {};
    if (request.method === 'POST') { try { body = (await request.json()) || {}; } catch (e) { body = {}; } }
    const out = await Api.make(db, { telegramToken: env.TELEGRAM_BOT_TOKEN })[name](body);
    return json(out.body, out.status);
  };
}
