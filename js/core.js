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
    name: 'Cey’s nails',
    tagline: 'Onglerie · Cotonou',
    city: 'Cotonou & environs',
    phone: '+229 01 97 61 06 55',
    whatsapp: '2290197610655', // sans le +, pour le lien wa.me
    countryCode: '229',
    currency: 'FCFA',
    // Réseaux : mettre juste le nom du compte (sans @). Vide = icône pas encore cliquable.
    instagram: '',
    tiktok: '',
    facebook: '',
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

    // Paiement des commandes de la boutique (Mobile Money) + frais de livraison
    momo: '01 97 61 06 55',
    deliveryFee: 1000,

    // Prestations (rendez-vous). photo = identifiant Unsplash (ou chemin local, ex. 'images/pieds.jpg')
    // price: null = prix variable (priceLabel affiché). comingSoon: true = « Bientôt », pas réservable.
    services: [
      { id: 'capsule', cat: 'mains', name: 'Permanent + capsules', duration: 90, price: 4000,
        desc: 'Ongles rallongés, couleur au choix', photo: '1741886418585-80c813f05ddd' },
      { id: 'french', cat: 'mains', name: 'Capsules + french', duration: 105, price: 5000,
        desc: 'Le grand classique chic', photo: '1758178309407-6562d1687b01' },
      { id: 'nailart', cat: 'mains', name: 'Permanent nail art', duration: 120, price: null, priceLabel: 'Selon le modèle',
        desc: 'Dessins, strass… prix selon le modèle', photo: '1741885179307-403129e9d80b' },
      { id: 'pieds', cat: 'pieds', name: 'Pieds : permanent', duration: 45, price: 2000,
        desc: 'Sans capsules', photo: 'https://images.pexels.com/photos/17056220/pexels-photo-17056220.jpeg?auto=compress&cs=tinysrgb&w=800' },
      { id: 'pieds-capsule', cat: 'pieds', name: 'Pieds : capsules', duration: 60, price: 3000,
        desc: 'Avec capsules', photo: '1785545334862-7f2b0e099e78' },
      { id: 'pedicure', cat: 'pieds', name: 'Pédicure complète', duration: 60, price: null, comingSoon: true,
        desc: 'Bientôt disponible', photo: '1675159364623-6938e10245f0' },
    ],
    categories: [{ id: 'mains', label: 'Mains' }, { id: 'pieds', label: 'Pieds' }],

    // Photos de la galerie (identifiants Unsplash ou chemins locaux)
    gallery: [
      '1655720360101-59ae4e315572', '1637851362556-46d07c374023', '1746791784434-76536c57f36d',
      '1699726242532-c2c23a901e23', '1764662028086-e74ce491080e', '1741885178450-0105b9845d81',
      '1646457414638-0a78d96b0672', '1747095502856-ce86ee935741',
    ],

    // « Qui suis-je ? » — la section s'affiche dès que `text` est rempli.
    // photo : chemin local (ex. 'images/moi.jpg'), lien https ou identifiant Unsplash.
    about: { name: '', text: '', photo: '' },

    // Avis de vraies clientes (recueillis après le service, avec leur accord).
    // La section « Avis » s'affiche dès qu'il y en a au moins un.
    // Exemple de format : { name: 'Prénom', stars: 5, text: 'Son message tel quel', photo: 'images/avis-1.jpg' }
    reviews: [],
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

  // Produits de la boutique au départ. Prix et stock se règlent ensuite dans l'espace gérante.
  // price: 0 = « Bientôt » (pas encore en vente).
  const DEFAULT_PRODUCTS = [
    { id: 'presson', name: 'Press-on nails', desc: 'Faux ongles prêts à poser', price: 0, stock: 0, photo: '1754799670312-8e7da8e40ad7', active: true },
    { id: 'creme', name: 'Crème mains & pieds', desc: 'Hydrate et adoucit', price: 0, stock: 0, photo: '1775642545486-b9af7656d2ec', active: true },
    { id: 'ponce', name: 'Pierre ponce', desc: 'Pour des talons tout doux', price: 0, stock: 0, photo: '1791918467404-18abac4ef247', active: true },
    { id: 'gommage', name: 'Gommage', desc: 'Peau douce et nette', price: 0, stock: 0, photo: '1667803552102-00de1188d66f', active: true },
  ];

  const toMin =(hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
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
  const bookable = () => CONFIG.services.filter((s) => !s.comingSoon);
  const priceText = (s) => (s && s.price ? money(s.price) : (s && s.priceLabel) || 'Prix à venir');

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
    if (!svc || svc.comingSoon) return 'Prestation indisponible.';
    if (!isDate(b.date) || !isTime(b.time)) return 'Date ou heure invalide.';
    const clean = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
    if (!clean(b.name, 80)) return 'Merci d’indiquer votre nom.';
    if (!clean(b.phone, 30) || b.phone.replace(/\D/g, '').length < 8) return 'Numéro de téléphone invalide.';
    if (b.place && b.place !== 'chez-moi' && b.place !== 'domicile') return 'Lieu invalide.';
    if (!opts.admin && b.place === 'domicile' && !clean(b.address, 200)) return 'Merci d’indiquer votre adresse.';
    if (b.address && (typeof b.address !== 'string' || b.address.length > 200)) return 'Adresse trop longue.';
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

  /* ---------------- Boutique ---------------- */
  const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const forSale = (p) => !!(p && p.active && p.price > 0 && p.stock > 0);

  function sanitizeProduct(p) {
    p = p || {};
    return {
      id: /^[a-z0-9-]{1,30}$/.test(p.id) ? p.id : '',
      name: str(p.name, 60), desc: str(p.desc, 120), photo: str(p.photo, 400),
      price: int(p.price, 0, 1000000), stock: int(p.stock, 0, 9999), active: !!p.active,
    };
  }

  /** Vérifie une commande. Renvoie { error } ou la commande calculée. */
  function checkOrder(products, o) {
    o = o || {};
    if (!Array.isArray(o.items) || !o.items.length || o.items.length > 20) return { error: 'Votre panier est vide.' };
    const items = [];
    for (const it of o.items) {
      const p = products.find((x) => x.id === (it && it.id));
      const qty = int(it && it.qty, 0, 50);
      if (!p || !forSale(p) || qty < 1) return { error: 'Un produit n’est plus disponible. Rechargez la page.' };
      if (qty > p.stock) return { error: `Il ne reste que ${p.stock} « ${p.name} ».` };
      if (items.some((x) => x.id === p.id)) return { error: 'Produit en double.' };
      items.push({ id: p.id, name: p.name, price: p.price, qty });
    }
    if (o.delivery !== 'livraison' && o.delivery !== 'rdv') return { error: 'Choisissez : livraison ou à mon rendez-vous.' };
    const name = str(o.name, 80), phone = str(o.phone, 30), address = str(o.address, 200);
    if (!name) return { error: 'Merci d’indiquer votre nom.' };
    if (phone.replace(/\D/g, '').length < 8) return { error: 'Numéro de téléphone invalide.' };
    if (o.delivery === 'livraison' && !address) return { error: 'Merci d’indiquer l’adresse de livraison.' };
    const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
    const fee = o.delivery === 'livraison' ? CONFIG.deliveryFee : 0;
    return { items, subtotal, fee, total: subtotal + fee, delivery: o.delivery, name, phone, address, note: str(o.note, 300) };
  }

  return {
    DEFAULT_PRODUCTS, bookable, priceText, forSale, sanitizeProduct, checkOrder,
    CONFIG, DEFAULT_SCHEDULE, toMin, fromMin, fmtTime, num, money, addDays, weekday, isDate, now,
    getService, openPeriods, daySlots, dayFree, validateBooking, sanitizeSchedule,
  };
});
