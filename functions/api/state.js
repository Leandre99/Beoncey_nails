// GET /api/state — disponibilités publiques (aucune donnée personnelle).
import { Core, makeDb, json } from '../_lib/db.js';

export async function onRequestGet({ env }) {
  const db = makeDb(env);
  if (!db.configured()) return json({ error: 'no-db' }, 503);
  try {
    const today = Core.now().date;
    const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
    const busy = bookings.filter((b) => b.date >= today).map((b) => ({ date: b.date, time: b.time, duration: b.duration }));
    return json({ schedule, busy });
  } catch (e) {
    return json({ error: 'Erreur serveur.' }, 500);
  }
}
