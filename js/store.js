/*
 * store.js — parle à /api. Si l'API n'est pas joignable (fichier ouvert en local,
 * ou base de données pas encore branchée sur Vercel), bascule en MODE DÉMO :
 * tout est enregistré dans le navigateur (localStorage). Mot de passe admin démo : "demo".
 */
(function () {
  const LS = 'onglerie-demo-v1';
  const demoLoad = () => {
    try { const d = JSON.parse(localStorage.getItem(LS)); if (d && d.schedule) return d; } catch (e) {}
    return { schedule: JSON.parse(JSON.stringify(Core.DEFAULT_SCHEDULE)), bookings: [] };
  };
  const demoSave = (d) => localStorage.setItem(LS, JSON.stringify(d));
  const rid = () => Math.random().toString(16).slice(2, 14);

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
      const d = demoLoad();
      return { schedule: d.schedule, busy: d.bookings.map(({ date, time, duration }) => ({ date, time, duration })) };
    },
    async book(payload) {
      if (Store.mode === 'live') return api('/api/book', payload);
      const d = demoLoad();
      const err = Core.validateBooking(d.schedule, d.bookings, payload);
      if (err) throw new Error(err);
      const svc = Core.getService(payload.serviceId);
      const b = { id: rid(), ...payload, serviceName: svc.name, duration: svc.duration, price: svc.price, source: 'site', createdAt: new Date().toISOString() };
      d.bookings.push(b); demoSave(d);
      return { ok: true, booking: b };
    },
    async admin(action, data, pw) {
      if (Store.mode === null) await Store.state().catch(() => {});
      if (Store.mode === 'live') return api('/api/admin', { action, ...data }, pw);
      if (pw !== 'demo') { await new Promise((r) => setTimeout(r, 400)); throw new Error('Mot de passe incorrect (mode démo : « demo »).'); }
      const d = demoLoad();
      if (action === 'load') return { schedule: d.schedule, bookings: d.bookings.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) };
      if (action === 'saveSchedule') { d.schedule = Core.sanitizeSchedule(data.schedule); demoSave(d); return { ok: true, schedule: d.schedule }; }
      if (action === 'cancel') { d.bookings = d.bookings.filter((b) => b.id !== data.id); demoSave(d); return { ok: true }; }
      if (action === 'add') {
        const err = Core.validateBooking(d.schedule, d.bookings, data.booking, { admin: true });
        if (err) throw new Error(err);
        const svc = Core.getService(data.booking.serviceId);
        const b = { id: rid(), ...data.booking, serviceName: svc.name, duration: svc.duration, price: svc.price, source: 'téléphone', createdAt: new Date().toISOString() };
        d.bookings.push(b); demoSave(d); return { ok: true, booking: b };
      }
      throw new Error('Action inconnue.');
    },
  };
  window.Store = Store;
})();
