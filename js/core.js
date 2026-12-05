/*
 * core.js — configuration + logique des créneaux.
 * Partagé entre le navigateur (window.Core) et les fonctions /api (require).
 * 👉 C'est ICI qu'on modifie le nom, les prestations, les prix et les horaires.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CONFIG = {
    name: 'Beoncey Nails',
    tagline: 'Onglerie à domicile',
    city: 'Cotonou & environs',
    phone: '+229 01 97 61 06 55',
    whatsapp: '2290197610655', // sans le +, pour le lien wa.me
    countryCode: '229',
    currency: 'FCFA',
    instagram: 'beoncey_nails',
    timezone: 'Africa/Porto-Novo',

    // Plages horaires possibles. Elle ouvre/ferme chaque plage depuis l'espace admin.
    periods: [
      { id: 'matin', label: 'Matin', start: '09:00', end: '12:00' },
      { id: 'aprem', label: 'Après-midi', start: '13:00', end: '17:30' },
      { id: 'soir', label: 'Soirée', start: '18:00', end: '21:30' },
    ],
    stepMinutes: 30,       // un créneau toutes les 30 min
    travelBufferMinutes: 30, // temps de trajet entre deux clientes
    minNoticeHours: 3,     // on ne peut pas réserver moins de 3h à l'avance
    maxDaysAhead: 45,      // réservation jusqu'à 45 jours

    // photo = identifiant Unsplash (ou chemin local, ex. 'images/manucure.jpg')
    services: [
      { id: 'manucure', name: 'Manucure', duration: 45, price: 5000,
        desc: 'Soin des mains + vernis', photo: '1633955726992-2b7c0d2d2a69' },
      { id: 'semi', name: 'Semi-permanent', duration: 60, price: 8000,
        desc: 'Tient 2 à 3 semaines', photo: '1743617206507-447c78118622' },
      { id: 'gel', name: 'Gel / Capsules', duration: 105, price: 15000,
        desc: 'Ongles longs', photo: '1741886418585-80c813f05ddd' },
      { id: 'pedicure', name: 'Pédicure', duration: 60, price: 7000,
        desc: 'Soin des pieds + vernis', photo: '1656446154209-aa489759f0e3' },
      { id: 'duo', name: 'Mains + Pieds', duration: 105, price: 13000,
        desc: 'Le soin complet', photo: '1655720348723-c16f0519249d' },
      { id: 'nailart', name: 'Nail art', duration: 30, price: 2000,
        desc: 'Dessins, strass, french', photo: '1741885179307-403129e9d80b' },
    ],

    // Photos de la galerie (identifiants Unsplash ou chemins locaux)
    gallery: [
      '1655720360101-59ae4e315572', '1637851362556-46d07c374023', '1746791784434-76536c57f36d',
      '1699726242532-c2c23a901e23', '1764662028086-e74ce491080e', '1741885178450-0105b9845d81',
      '1646457414638-0a78d96b0672', '1747095502856-ce86ee935741',
    ],
  };

  // Semaine type par défaut (0 = dimanche … 6 = samedi). Modifiable dans l'admin.
  const DEFAULT_SCHEDULE = {
    weekly: {
      0: { matin: false, aprem: false, soir: false },
      1: { matin: false, aprem: true, soir: true },
      2: { matin: false, aprem: true, soir: true },
      3: { matin: true, aprem: true, soir: true },
      4: { matin: false, aprem: true, soir: true },
      5: { matin: false, aprem: true, soir: true },
      6: { matin: true, aprem: true, soir: false },
    },
    exceptions: {}, // { "2026-12-24": { matin:false, aprem:false, soir:false } }
  };

  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const fromMin = (min) => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
  const fmtTime = (hhmm) => hhmm.replace(':', 'h');
  const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const money = (n) => num(n) + ' ' + CONFIG.currency;

  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const dateStr = (dt) => dt.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = parseDate(s); d.setUTCDate(d.getUTCDate() + n); return dateStr(d); };
  const weekday = (s) => parseDate(s).getUTCDay();
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseDate(s));
  const isTime = (s) => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);

  function now(tz) {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || CONFIG.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date());
    const g = (t) => p.find((x) => x.type === t).value;
    return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: +g('hour') * 60 + +g('minute') };
  }

  function getService(id) { return CONFIG.services.find((s) => s.id === id); }

  /** Plages ouvertes pour une date : exception du jour, sinon semaine type. */
  function openPeriods(schedule, date) {
    const ex = schedule.exceptions && schedule.exceptions[date];
    const base = (schedule.weekly && schedule.weekly[weekday(date)]) || {};
    const src = ex || base;
    const out = {};
    CONFIG.periods.forEach((p) => { out[p.id] = !!src[p.id]; });
    return out;
  }

  function overlaps(start, duration, busy) {
    const B = CONFIG.travelBufferMinutes;
    const s = start, e = start + duration + B;
    return busy.some((b) => {
      const bs = toMin(b.time), be = bs + b.duration + B;
      return s < be && bs < e;
    });
  }

  /**
   * Créneaux d'une journée, regroupés par plage.
   * busy = [{date, time, duration}] (seulement ceux de la date, ou tous : on filtre)
   */
  function daySlots(schedule, busy, date, duration, opts = {}) {
    const n = opts.now || now();
    const open = openPeriods(schedule, date);
    const dayBusy = busy.filter((b) => b.date === date);
    const tooFar = date > addDays(n.date, CONFIG.maxDaysAhead);
    const past = date < n.date;
    return CONFIG.periods.map((p) => {
      const isOpen = open[p.id] || !!opts.admin;
      const slots = [];
      if (isOpen) {
        for (let t = toMin(p.start); t + duration <= toMin(p.end); t += CONFIG.stepMinutes) {
          let ok = !overlaps(t, duration, dayBusy);
          if (!opts.admin) {
            if (past || tooFar) ok = false;
            if (date === n.date && t < n.minutes + CONFIG.minNoticeHours * 60) ok = false;
          }
          slots.push({ time: fromMin(t), available: ok });
        }
      }
      return { ...p, open: open[p.id], slots, free: slots.filter((s) => s.available).length };
    });
  }

  function dayFree(schedule, busy, date, duration, opts) {
    return daySlots(schedule, busy, date, duration, opts).reduce((a, p) => a + p.free, 0);
  }

  /** Validation d'une réservation (client ou admin). Renvoie un message d'erreur ou null. */
  function validateBooking(schedule, busy, b, opts = {}) {
    const svc = getService(b.serviceId);
    if (!svc) return 'Prestation inconnue.';
    if (!isDate(b.date) || !isTime(b.time)) return 'Date ou heure invalide.';
    const clean = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
    if (!clean(b.name, 80)) return 'Merci d’indiquer votre nom.';
    if (!clean(b.phone, 30) || b.phone.replace(/\D/g, '').length < 8) return 'Numéro de téléphone invalide.';
    if (!opts.admin && !clean(b.address, 200)) return 'Merci d’indiquer l’adresse du rendez-vous.';
    if (b.note && (typeof b.note !== 'string' || b.note.length > 500)) return 'Message trop long.';
    const periods = daySlots(schedule, busy, b.date, svc.duration, opts);
    const slot = periods.flatMap((p) => p.slots).find((s) => s.time === b.time);
    if (!slot || !slot.available) return 'Ce créneau vient d’être pris ou n’est plus disponible. Choisissez-en un autre.';
    return null;
  }

  function sanitizeSchedule(s) {
    const out = { weekly: {}, exceptions: {} };
    for (let d = 0; d < 7; d++) {
      out.weekly[d] = {};
      CONFIG.periods.forEach((p) => { out.weekly[d][p.id] = !!(s && s.weekly && s.weekly[d] && s.weekly[d][p.id]); });
    }
    const ex = (s && s.exceptions) || {};
    Object.keys(ex).filter(isDate).slice(0, 400).forEach((date) => {
      out.exceptions[date] = {};
      CONFIG.periods.forEach((p) => { out.exceptions[date][p.id] = !!ex[date][p.id]; });
    });
    return out;
  }

  return {
    CONFIG, DEFAULT_SCHEDULE, toMin, fromMin, fmtTime, num, money, addDays, weekday, isDate, now,
    getService, openPeriods, daySlots, dayFree, validateBooking, sanitizeSchedule,
  };
});
