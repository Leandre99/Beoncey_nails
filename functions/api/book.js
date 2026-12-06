// POST /api/book — réservation d'un créneau par une cliente.
import { Core, makeDb, json, readBody, newId, HttpError } from '../_lib/db.js';

const pick = (b) => ({
  serviceId: String(b.serviceId || ''), date: String(b.date || ''), time: String(b.time || ''),
  name: String(b.name || '').trim(), phone: String(b.phone || '').trim(),
  address: String(b.address || '').trim(), note: String(b.note || '').trim(),
});

export async function onRequestPost({ request, env }) {
  const db = makeDb(env);
  if (!db.configured()) return json({ error: 'no-db' }, 503);
  const body = await readBody(request);
  if (body.website) return json({ ok: true }); // pot de miel anti-robots
  const input = pick(body);
  try {
    const booking = await db.withLock(async () => {
      const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
      const err = Core.validateBooking(schedule, bookings, input);
      if (err) throw new HttpError(409, err);
      const svc = Core.getService(input.serviceId);
      const b = { id: newId(), ...input, serviceName: svc.name, duration: svc.duration, price: svc.price,
        source: 'site', createdAt: new Date().toISOString() };
      await db.putBooking(b);
      return b;
    });
    return json({ ok: true, booking: { id: booking.id, date: booking.date, time: booking.time, serviceName: booking.serviceName } });
  } catch (e) {
    return json({ error: e.status ? e.message : 'Erreur serveur, réessayez.' }, e.status || 500);
  }
}
