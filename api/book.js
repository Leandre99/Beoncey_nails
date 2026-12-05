// POST /api/book — réservation d'un créneau par une cliente.
const db = require('./_lib/db');
const Core = require('../js/core.js');

const pick = (b) => ({
  serviceId: String(b.serviceId || ''), date: String(b.date || ''), time: String(b.time || ''),
  name: String(b.name || '').trim(), phone: String(b.phone || '').trim(),
  address: String(b.address || '').trim(), note: String(b.note || '').trim(),
});

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (!db.configured()) return res.status(503).json({ error: 'no-db' });
  const input = pick(req.body || {});
  if (req.body && req.body.website) return res.status(200).json({ ok: true }); // pot de miel anti-robots
  try {
    const booking = await db.withLock(async () => {
      const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
      const err = Core.validateBooking(schedule, bookings, input);
      if (err) { const e = new Error(err); e.status = 409; throw e; }
      const svc = Core.getService(input.serviceId);
      const b = { id: db.newId(), ...input, serviceName: svc.name, duration: svc.duration, price: svc.price,
        source: 'site', createdAt: new Date().toISOString() };
      await db.putBooking(b);
      return b;
    });
    res.status(200).json({ ok: true, booking: { id: booking.id, date: booking.date, time: booking.time, serviceName: booking.serviceName } });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Erreur serveur, réessayez.' });
  }
};
