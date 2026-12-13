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

  /* Profil « Qui suis-je » + avis clientes (stockés ensemble : clé « site ») */
  const cut = (v, max) => str(v).slice(0, max);
  // Photo : image envoyée depuis le téléphone (JPEG réduit, ≤ 350 Ko), lien https, ou identifiant Unsplash
  const cleanPhoto = (p, max = 120000) => {
    p = str(p);
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) && p.length <= max) return p;
    if (/^https:\/\/[^\s'"()<>]+$/.test(p) && p.length <= 400) return p;
    if (/^\d+-[0-9a-f]+$/.test(p)) return p;
    return '';
  };
  const cleanAbout = (a) => ({ name: cut(a && a.name, 60), text: cut(a && a.text, 700), photo: cleanPhoto(a && a.photo, 260000) });
  const cleanReview = (r) => ({
    name: cut(r && r.name, 40), text: cut(r && r.text, 400), stars: Math.min(5, Math.max(1, Math.round(Number(r && r.stars)) || 5)),
    photo: cleanPhoto(r && r.photo),
  });
  const emptySite = () => ({ about: { name: '', text: '', photo: '' }, reviews: [] });
  const getSite = async (db) => ({ ...emptySite(), ...((await db.getSite()) || {}) });

  async function safe(fn) {
    try { return await fn(); } catch (e) {
      return res(e.status || 500, { error: e.status ? e.message : 'Erreur serveur, réessayez.' });
    }
  }

  function make(db) {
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
          address: str(input.address), note: str(input.note),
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
        return res(200, { ok: true, booking: { id: b.id, date: b.date, time: b.time, serviceName: b.serviceName } });
      }),

      /** GET /api/site : profil + avis validés (chargé une fois : contient des photos) */
      site: () => safe(async () => {
        const s = await getSite(db);
        return res(200, {
          about: s.about,
          reviews: s.reviews.filter((r) => r.approved).map(({ id, name, text, stars, photo }) => ({ id, name, text, stars, photo })),
        });
      }),

      /** POST /api/review : une cliente laisse un avis (affiché après validation par la gérante) */
      review: (body) => safe(async () => {
        if (body.website) return res(200, { ok: true });
        const r = cleanReview({ ...body, photo: '' });
        if (!r.name) throw fail(400, 'Merci d’indiquer votre prénom.');
        if (r.text.length < 3) throw fail(400, 'Écrivez quelques mots.');
        await db.withLock(async () => {
          const s = await getSite(db);
          if (s.reviews.filter((x) => !x.approved).length >= 20) throw fail(429, 'Merci ! Trop d’avis en attente, réessayez plus tard.');
          s.reviews.push({ id: db.newId(), ...r, approved: false, createdAt: new Date().toISOString() });
          await db.saveSite(s);
        });
        return res(200, { ok: true });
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
        return res(200, { ok: true, order: { id: order.id, items: order.items, fee: order.fee, total: order.total, delivery: order.delivery } });
      }),

      /** POST /api/admin : espace gérante (mot de passe vérifié AVANT, par la plateforme) */
      admin: (body) => safe(async () => {
        switch (body.action) {
          case 'load': {
            const [schedule, bookings, products, orders, site] = await Promise.all([db.getSchedule(), db.getBookings(), db.getProducts(), db.getOrders(), body.light ? null : getSite(db)]);
            const from = Core.addDays(Core.now().date, -30);
            const since = Core.addDays(Core.now().date, -90);
            return res(200, {
              schedule, products, ...(site ? { site } : {}),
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
          case 'saveAbout':
          case 'addReview':
          case 'approveReview':
          case 'deleteReview': {
            const site = await db.withLock(async () => {
              const s = await getSite(db);
              if (body.action === 'saveAbout') s.about = cleanAbout(body.about);
              if (body.action === 'addReview') {
                const r = cleanReview(body.review);
                if (!r.name || !r.text) throw fail(400, 'Mets au moins le prénom et le message.');
                if (s.reviews.length >= 40) throw fail(400, 'Trop d’avis : supprime les plus anciens.');
                s.reviews.unshift({ id: db.newId(), ...r, approved: true, createdAt: new Date().toISOString() });
              }
              if (body.action === 'approveReview') { const r = s.reviews.find((x) => x.id === str(body.id)); if (r) r.approved = true; }
              if (body.action === 'deleteReview') s.reviews = s.reviews.filter((x) => x.id !== str(body.id));
              await db.saveSite(s);
              return s;
            });
            return res(200, { ok: true, site });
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
          default:
            return res(400, { error: 'Action inconnue.' });
        }
      }),
    };
  }

  return { make };
});
