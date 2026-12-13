/*
 * store.js — parle à /api. Si l'API n'est pas joignable (fichier ouvert en local,
 * ou base de données pas encore branchée), bascule en MODE DÉMO :
 * tout est enregistré dans le navigateur (localStorage), avec la même logique (js/api.js).
 * Mot de passe admin démo : "demo".
 */
(function () {
  const LS = 'onglerie-demo-v1';
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function demoDb() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS)); } catch (e) {}
    if (!d || !d.schedule) d = { schedule: clone(Core.DEFAULT_SCHEDULE), bookings: [] };
    if (!d.products) d.products = clone(Core.DEFAULT_PRODUCTS);
    if (!d.orders) d.orders = [];
    const save = () => localStorage.setItem(LS, JSON.stringify(d));
    const put = (list, x) => { const i = list.findIndex((y) => y.id === x.id); if (i >= 0) list[i] = x; else list.push(x); save(); };
    return {
      getSchedule: async () => clone(d.schedule),
      saveSchedule: async (s) => { d.schedule = Core.sanitizeSchedule(s); save(); },
      getBookings: async () => clone(d.bookings).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
      putBooking: async (b) => put(d.bookings, b),
      deleteBooking: async (id) => { d.bookings = d.bookings.filter((b) => b.id !== id); save(); },
      getProducts: async () => clone(d.products),
      saveProducts: async (list) => { d.products = clone(list); save(); },
      getOrders: async () => clone(d.orders).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      putOrder: async (o) => put(d.orders, clone(o)),
      getSite: async () => (d.site ? clone(d.site) : null),
      saveSite: async (s) => { d.site = clone(s); save(); },
      newId: () => Math.random().toString(16).slice(2, 14).padEnd(12, '0'),
      withLock: (fn) => fn(),
    };
  }
  async function demo(name, body) {
    const out = await Api.make(demoDb())[name](body || {});
    if (out.status !== 200) throw new Error(out.body.error || 'Erreur.');
    return out.body;
  }

  async function api(path, body, pw) {
    const opt = body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...(pw ? { 'x-admin-password': pw } : {}) }, body: JSON.stringify(body) }
      : { cache: 'no-store' };
    const r = await fetch(path, opt);
    let j = null;
    try { j = await r.json(); } catch (e) { throw Object.assign(new Error('no-api'), { demo: true }); }
    if (r.status === 503 && j && j.error === 'no-db') throw Object.assign(new Error('no-db'), { demo: true });
    if (!r.ok) throw new Error((j && j.error) || 'Erreur réseau.');
    return j;
  }

  const Store = {
    mode: null,
    async state() {
      if (Store.mode !== 'demo') {
        try { const j = await api('/api/state'); Store.mode = 'live'; return j; }
        catch (e) { if (!e.demo && location.protocol !== 'file:') throw e; Store.mode = 'demo'; }
      }
      return demo('state');
    },
    book: (payload) => (Store.mode === 'live' ? api('/api/book', payload) : demo('book', payload)),
    order: (payload) => (Store.mode === 'live' ? api('/api/order', payload) : demo('order', payload)),
    review: (payload) => (Store.mode === 'live' ? api('/api/review', payload) : demo('review', payload)),
    async site() {
      if (Store.mode === null) await Store.state().catch(() => {});
      return Store.mode === 'live' ? api('/api/site') : demo('site');
    },
    async admin(action, data, pw) {
      if (Store.mode === null) await Store.state().catch(() => {});
      if (Store.mode === 'live') return api('/api/admin', { action, ...data }, pw);
      if (pw !== 'demo') { await new Promise((r) => setTimeout(r, 400)); throw new Error('Mot de passe incorrect (mode démo : « demo »).'); }
      return demo('admin', { action, ...data });
    },
  };
  window.Store = Store;
})();
