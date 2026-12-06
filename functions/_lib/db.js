// Cloudflare Pages Functions — accès à Upstash Redis (API REST) + utilitaires.
// Variables à définir dans Cloudflare (Settings → Variables and Secrets) :
//   KV_REST_API_URL, KV_REST_API_TOKEN, ADMIN_PASSWORD
import Core from '../../js/core.js';

export { Core };

const K = { schedule: 'onglerie:schedule', bookings: 'onglerie:bookings', lock: 'onglerie:lock' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function readBody(request) {
  try { return (await request.json()) || {}; } catch (e) { return {}; }
}

export function newId() {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function makeDb(env) {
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

  return {
    configured: () => !!(URL_ && TOKEN),

    async getSchedule() {
      const raw = await cmd('GET', K.schedule);
      return raw ? JSON.parse(raw) : Core.DEFAULT_SCHEDULE;
    },
    async saveSchedule(s) { await cmd('SET', K.schedule, JSON.stringify(Core.sanitizeSchedule(s))); },

    async getBookings() {
      const flat = (await cmd('HGETALL', K.bookings)) || [];
      const out = [];
      for (let i = 1; i < flat.length; i += 2) {
        try { out.push(JSON.parse(flat[i])); } catch (e) { /* ignore */ }
      }
      return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    },
    async putBooking(b) { await cmd('HSET', K.bookings, b.id, JSON.stringify(b)); },
    async deleteBooking(id) { await cmd('HDEL', K.bookings, id); },

    // Verrou court : empêche deux réservations simultanées du même créneau.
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
      throw new HttpError(409, 'Le serveur est occupé, réessayez dans un instant.');
    },
  };
}

async function sha256(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

export async function checkAdmin(request, env) {
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const a = await sha256(request.headers.get('x-admin-password') || '');
  const b = await sha256(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
