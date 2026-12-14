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
          default:
            return res(400, { error: 'Action inconnue.' });
        }
      }),
    };
  }

  return { make };
});
