/*
 * api.js — logique des routes /api, la même partout :
 * Vercel (api/*.js), Cloudflare (functions/api/*.js) et le mode démo du navigateur (store.js).
 * Chaque plateforme fournit seulement un objet `db` (lecture/écriture de la base).
 * Chaque fonction renvoie { status, body }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.Api = factory(root.Core);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  const res = (status, body) => ({ status, body });
  const fail = (status, message) => Object.assign(new Error(message), { status });
  const str = (v) => String(v == null ? '' : v).trim();
  const publicProduct = (p) => ({ id: p.id, name: p.name, desc: p.desc, photo: p.photo, price: p.price, stock: p.stock });
  const ORDER_STATUS = ['attente', 'payee', 'livree', 'annulee'];

  async function safe(fn) {
    try { return await fn(); } catch (e) {
      return res(e.status || 500, { error: e.status ? e.message : 'Erreur serveur, réessayez.' });
    }
  }


  /* ---------- Notifications Telegram ----------
   * Le jeton du bot vient de la plateforme (variable TELEGRAM_BOT_TOKEN), jamais du navigateur.
   * Les téléphones à prévenir (chat id) sont gardés dans la base : db.getTg() / db.saveTg().
   */
  const h = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const longDay = (d) => {
    const [y, m, j] = d.split('-').map(Number);
    const t = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m - 1, j)));
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  const dur = (min) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}` : `${min} min`);

  function telegram(token) {
    const api = async (method, payload) => {
      if (!token) throw fail(400, 'Le bot Telegram n’est pas encore branché (clé TELEGRAM_BOT_TOKEN manquante).');
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl && setTimeout(() => ctrl.abort(), 6000);
      try {
        const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}), signal: ctrl ? ctrl.signal : undefined,
        });
        const j = await r.json();
        if (!j.ok) throw fail(502, 'Telegram : ' + (j.description || 'erreur'));
        return j.result;
      } finally { if (timer) clearTimeout(timer); }
    };
    return {
      ready: !!token,
      api,
      send: (chat, text) => api('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    };
  }

  function make(db, opts = {}) {
    const tg = telegram(opts.telegramToken);
    const getTg = async () => (db.getTg ? (await db.getTg()) || [] : []);
    // Prévient tous les téléphones liés. Ne fait jamais échouer la réservation / commande.
    async function notify(text) {
      if (!tg.ready) return;
      try {
        const chats = await getTg();
        await Promise.all(chats.map((c) => tg.send(c.id, text).catch(() => {})));
      } catch (e) { /* on ignore : la réservation est déjà enregistrée */ }
    }
    const bookingText = (b) => [
      `📅 <b>Nouvelle réservation</b>`,
      `<b>${h(b.name)}</b> · ${h(b.serviceName)}`,
      `🗓 ${h(longDay(b.date))} à ${h(Core.fmtTime(b.time))} (${dur(b.duration)})`,
      b.place === 'domicile' ? `🛵 Chez elle : ${h(b.address)}` : '🏠 Chez toi',
      `📞 ${h(b.phone)}`,
      b.price ? `💰 ${h(Core.money(b.price))}` : '💰 Prix selon le modèle',
      b.note ? `💬 ${h(b.note)}` : '',
    ].filter(Boolean).join('\n');
    const orderText = (o, products) => {
      const low = o.items.map((it) => products.find((p) => p.id === it.id)).filter((p) => p && p.stock <= 2);
      return [
        `🛍 <b>Nouvelle commande ${h(o.id)}</b> · ${h(Core.money(o.total))}`,
        o.items.map((i) => `• ${i.qty} × ${h(i.name)}`).join('\n'),
        o.delivery === 'livraison' ? `🛵 Livraison : ${h(o.address)}` : '💅 À récupérer à son rendez-vous',
        `👤 ${h(o.name)} · 📞 ${h(o.phone)}`,
        o.note ? `💬 ${h(o.note)}` : '',
        `➡️ Vérifie le MoMo puis marque « Payée ».`,
        low.length ? `⚠️ Stock bas : ${low.map((p) => `${h(p.name)} (${p.stock})`).join(', ')}` : '',
      ].filter(Boolean).join('\n');
    };
    const orderCode = async () => {
      const orders = await db.getOrders();
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      for (;;) {
        let c = 'C';
        for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)];
        if (!orders.some((o) => o.id === c)) return c;
      }
    };

    async function createBooking(input, admin) {
      return db.withLock(async () => {
        const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
        const err = Core.validateBooking(schedule, bookings, input, { admin });
        if (err) throw fail(409, err);
        const svc = Core.getService(input.serviceId);
        const b = {
          id: db.newId(), serviceId: svc.id, serviceName: svc.name, duration: svc.duration, price: svc.price,
          date: input.date, time: input.time, name: str(input.name), phone: str(input.phone),
          place: input.place === 'domicile' ? 'domicile' : 'chez-moi',
          address: input.place === 'domicile' ? str(input.address) : '', note: str(input.note),
          source: admin ? 'téléphone' : 'site', createdAt: new Date().toISOString(),
        };
        await db.putBooking(b);
        return b;
      });
    }

    return {
      /** GET /api/state : dispos + produits (aucune donnée personnelle) */
      state: () => safe(async () => {
        const today = Core.now().date;
        const [schedule, bookings, products] = await Promise.all([db.getSchedule(), db.getBookings(), db.getProducts()]);
        return res(200, {
          schedule,
          busy: bookings.filter((b) => b.date >= today).map((b) => ({ date: b.date, time: b.time, duration: b.duration })),
          products: products.filter((p) => p.active).map(publicProduct),
        });
      }),

      /** POST /api/book : réservation d'une cliente */
      book: (body) => safe(async () => {
        if (body.website) return res(200, { ok: true }); // pot de miel anti-robots
        const b = await createBooking(body, false);
        await notify(bookingText(b));
        return res(200, { ok: true, booking: { id: b.id, date: b.date, time: b.time, serviceName: b.serviceName } });
      }),

      /** POST /api/order : commande boutique (le stock est réservé tout de suite) */
      order: (body) => safe(async () => {
        if (body.website) return res(200, { ok: true });
        const order = await db.withLock(async () => {
          const products = await db.getProducts();
          const o = Core.checkOrder(products, body);
          if (o.error) throw fail(409, o.error);
          o.items.forEach((it) => { products.find((p) => p.id === it.id).stock -= it.qty; });
          const full = { id: await orderCode(), ...o, status: 'attente', createdAt: new Date().toISOString() };
          await db.saveProducts(products);
          await db.putOrder(full);
          return full;
        });
        await notify(orderText(order, await db.getProducts().catch(() => [])));
        return res(200, { ok: true, order: { id: order.id, items: order.items, fee: order.fee, total: order.total, delivery: order.delivery } });
      }),

      /** POST /api/admin : espace gérante (mot de passe vérifié AVANT, par la plateforme) */
      admin: (body) => safe(async () => {
        switch (body.action) {
          case 'load': {
            const [schedule, bookings, products, orders] = await Promise.all([db.getSchedule(), db.getBookings(), db.getProducts(), db.getOrders()]);
            const from = Core.addDays(Core.now().date, -30);
            const since = Core.addDays(Core.now().date, -90);
            return res(200, {
              schedule, products,
              bookings: bookings.filter((b) => b.date >= from),
              orders: orders.filter((o) => o.createdAt.slice(0, 10) >= since || o.status === 'attente' || o.status === 'payee'),
            });
          }
          case 'saveSchedule':
            await db.saveSchedule(body.schedule);
            return res(200, { ok: true, schedule: await db.getSchedule() });
          case 'cancel':
            await db.deleteBooking(str(body.id));
            return res(200, { ok: true });
          case 'add': {
            const b = await createBooking(body.booking || {}, true);
            return res(200, { ok: true, booking: b });
          }
          case 'saveProduct': {
            const products = await db.withLock(async () => {
              const list = await db.getProducts();
              const p = Core.sanitizeProduct(body.product);
              if (!p.name) throw fail(400, 'Donne un nom au produit.');
              const i = list.findIndex((x) => x.id === p.id);
              if (i >= 0) list[i] = p;
              else {
                if (list.length >= 50) throw fail(400, 'Trop de produits.');
                p.id = db.newId(); list.push(p);
              }
              await db.saveProducts(list);
              return list;
            });
            return res(200, { ok: true, products });
          }
          case 'deleteProduct': {
            const products = await db.withLock(async () => {
              const list = (await db.getProducts()).filter((p) => p.id !== str(body.id));
              await db.saveProducts(list);
              return list;
            });
            return res(200, { ok: true, products });
          }
          case 'orderStatus': {
            const status = str(body.status);
            if (!ORDER_STATUS.includes(status)) throw fail(400, 'Statut inconnu.');
            const out = await db.withLock(async () => {
              const orders = await db.getOrders();
              const o = orders.find((x) => x.id === str(body.id));
              if (!o) throw fail(404, 'Commande introuvable.');
              if (o.status === 'annulee') throw fail(409, 'Cette commande est déjà annulée.');
              const products = await db.getProducts();
              if (status === 'annulee') { // on remet les produits en stock
                o.items.forEach((it) => { const p = products.find((x) => x.id === it.id); if (p) p.stock += it.qty; });
                await db.saveProducts(products);
              }
              o.status = status;
              await db.putOrder(o);
              return { order: o, products };
            });
            return res(200, { ok: true, ...out });
          }
          /* --- Telegram --- */
          case 'tgStatus': {
            if (!tg.ready) return res(200, { ready: false, chats: [] });
            const me = await tg.api('getMe');
            return res(200, { ready: true, bot: me.username, chats: await getTg() });
          }
          case 'tgLink': {
            // Elle a ouvert t.me/<bot>?start=<code> : on retrouve son message avec ce code.
            const code = str(body.code);
            if (!/^\d{6}$/.test(code)) throw fail(400, 'Code invalide.');
            const ups = await tg.api('getUpdates', { limit: 100, allowed_updates: ['message'] });
            const m = ups.map((u) => u.message).filter((x) => x && x.chat && x.chat.type === 'private' && str(x.text).replace('/start', '').trim() === code).pop();
            if (!m) throw fail(404, 'Message pas encore reçu. Appuie sur « Démarrer » dans Telegram, puis réessaie.');
            const chats = await getTg();
            const name = [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || m.chat.username || 'Téléphone';
            if (!chats.some((c) => String(c.id) === String(m.chat.id))) chats.push({ id: m.chat.id, name: name.slice(0, 60) });
            if (chats.length > 5) throw fail(400, 'Maximum 5 téléphones.');
            await db.saveTg(chats);
            await tg.send(m.chat.id, `✅ C’est fait ${h(name)} ! Tu recevras ici chaque nouvelle réservation et chaque commande de ${h(Core.CONFIG.name)}.`);
            return res(200, { ok: true, chats });
          }
          case 'tgTest': {
            const chats = await getTg();
            if (!chats.length) throw fail(400, 'Aucun téléphone relié.');
            await Promise.all(chats.map((c) => tg.send(c.id, '🔔 Test : les notifications fonctionnent ✨')));
            return res(200, { ok: true });
          }
          case 'tgRemove': {
            const chats = (await getTg()).filter((c) => String(c.id) !== str(body.id));
            await db.saveTg(chats);
            return res(200, { ok: true, chats });
          }
          default:
            return res(400, { error: 'Action inconnue.' });
        }
      }),
    };
  }

  return { make };
});
