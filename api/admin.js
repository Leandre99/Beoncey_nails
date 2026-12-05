// POST /api/admin — espace de gestion (protégé par ADMIN_PASSWORD).
// actions : load | saveSchedule | cancel | add
const db = require('./_lib/db');
const Core = require('../js/core.js');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (!db.configured()) return res.status(503).json({ error: 'no-db' });
  if (!db.checkAdmin(req)) {
    await new Promise((r) => setTimeout(r, 600));
    return res.status(401).json({ error: 'Mot de passe incorrect.' });
  }
  const body = req.body || {};
  try {
    switch (body.action) {
      case 'load': {
        const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
        const from = Core.addDays(Core.now().date, -30);
        return res.json({ schedule, bookings: bookings.filter((b) => b.date >= from) });
      }
      case 'saveSchedule': {
        await db.saveSchedule(body.schedule);
        return res.json({ ok: true, schedule: await db.getSchedule() });
      }
      case 'cancel': {
        await db.deleteBooking(String(body.id || ''));
        return res.json({ ok: true });
      }
      case 'add': {
        const input = body.booking || {};
        const b = await db.withLock(async () => {
          const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
          const err = Core.validateBooking(schedule, bookings, input, { admin: true });
          if (err) { const e = new Error(err); e.status = 409; throw e; }
          const svc = Core.getService(input.serviceId);
          const nb = { id: db.newId(), serviceId: svc.id, serviceName: svc.name, duration: svc.duration, price: svc.price,
            date: input.date, time: input.time, name: String(input.name).trim(), phone: String(input.phone).trim(),
            address: String(input.address || '').trim(), note: String(input.note || '').trim(),
            source: 'téléphone', createdAt: new Date().toISOString() };
          await db.putBooking(nb);
          return nb;
        });
        return res.json({ ok: true, booking: b });
      }
      default:
        return res.status(400).json({ error: 'Action inconnue.' });
    }
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Erreur serveur.' });
  }
};
