// GET /api/state — disponibilités publiques (aucune donnée personnelle).
const db = require('./_lib/db');
const Core = require('../js/core.js');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!db.configured()) return res.status(503).json({ error: 'no-db' });
  try {
    const today = Core.now().date;
    const [schedule, bookings] = await Promise.all([db.getSchedule(), db.getBookings()]);
    const busy = bookings.filter((b) => b.date >= today).map((b) => ({ date: b.date, time: b.time, duration: b.duration }));
    res.status(200).json({ schedule, busy });
  } catch (e) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
};
