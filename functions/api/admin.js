// POST /api/admin — espace gérante (protégé par ADMIN_PASSWORD).
// actions : load | saveSchedule | cancel | add
import { Core, makeDb, json, readBody, newId, checkAdmin, HttpError } from '../_lib/db.js';

export async function onRequestPost({ request, env }) {
  const db = makeDb(env);
  if (!db.configured()) return json({ error: 'no-db' }, 503);
  if (!(await checkAdmin(request, env))) {
    await new Promise((r) => setTimeout(r, 600));
    return json({ error: 'Mot de passe incorrect.' }, 401);
  }
  const body = await readBody(request);
  try {
    switch (body.action) {
      case 'load': {
        const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
        const from = Core.addDays(Core.now().date, -30);
        return json({ schedule, bookings: bookings.filter((b) => b.date >= from) });
      }
      case 'saveSchedule': {
        await db.saveSchedule(body.schedule);
        return json({ ok: true, schedule: await db.getSchedule() });
      }
      case 'cancel': {
        await db.deleteBooking(String(body.id || ''));
        return json({ ok: true });
      }
      case 'add': {
        const input = body.booking || {};
        const b = await db.withLock(async () => {
          const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
          const err = Core.validateBooking(schedule, bookings, input, { admin: true });
          if (err) throw new HttpError(409, err);
          const svc = Core.getService(input.serviceId);
          const nb = { id: newId(), serviceId: svc.id, serviceName: svc.name, duration: svc.duration, price: svc.price,
            date: input.date, time: input.time, name: String(input.name).trim(), phone: String(input.phone).trim(),
            address: String(input.address || '').trim(), note: String(input.note || '').trim(),
            source: 'téléphone', createdAt: new Date().toISOString() };
          await db.putBooking(nb);
          return nb;
        });
        return json({ ok: true, booking: b });
      }
      default:
        return json({ error: 'Action inconnue.' }, 400);
    }
  } catch (e) {
    return json({ error: e.status ? e.message : 'Erreur serveur.' }, e.status || 500);
  }
}
