(function () {
  const { CONFIG } = Core;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Photo : identifiant Unsplash ou chemin local
  const img = (p, w, h) => (/^[\d]+-[\w]+$/.test(p) ? `https://images.unsplash.com/photo-${p}?auto=format&fit=crop&q=80&w=${w}${h ? `&h=${h}` : ''}` : p);

  const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (s, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }).format(toDate(s));
  const longDate = (s) => { const t = fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`);
  const clock = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  /* ---------- Infos de la marque ---------- */
  const waLink = (msg) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg || 'Bonjour, je voudrais prendre rendez-vous 💅')}`;
  document.title = `${CONFIG.name} — ${CONFIG.tagline}`;
  $$('[data-name]').forEach((el) => (el.textContent = CONFIG.name));
  $$('[data-tagline]').forEach((el) => (el.textContent = CONFIG.tagline));
  $$('[data-city]').forEach((el) => (el.textContent = CONFIG.city));
  $$('[data-tel]').forEach((el) => { el.textContent = CONFIG.phone; el.href = 'tel:' + CONFIG.phone.replace(/\s/g, ''); });
  $$('[data-wa]').forEach((el) => { el.href = waLink(); el.target = '_blank'; el.rel = 'noopener'; });
  $$('[data-ig]').forEach((el) => { el.textContent = 'Instagram @' + CONFIG.instagram; el.href = 'https://instagram.com/' + CONFIG.instagram; el.target = '_blank'; el.rel = 'noopener'; });
  $('#year').textContent = new Date().getFullYear();

  // Vignettes autour de l'arche du haut
  const g = CONFIG.gallery;
  $('.hero-thumb.t1').style.backgroundImage = `url('${img(g[1], 400, 400)}')`;
  $('.hero-thumb.t2').style.backgroundImage = `url('${img(CONFIG.services[1].photo, 400, 400)}')`;

  /* ---------- Navigation ---------- */
  const nav = $('#nav'), burger = $('#burger'), mobileCta = $('#mobileCta');
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 30);
    const r = $('#reserver').getBoundingClientRect();
    const inBooking = r.top < innerHeight && r.bottom > 0;
    mobileCta.classList.toggle('show', scrollY > 500 && !inBooking);
    document.querySelector(".wa-float").classList.toggle('hide', inBooking && innerWidth < 641);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('#navLinks a').forEach((a) => a.addEventListener('click', () => { nav.classList.remove('open'); document.body.style.overflow = ''; burger.setAttribute('aria-expanded', false); }));

  /* ---------- Prix (cartes photo) ---------- */
  $('#services').innerHTML = CONFIG.services.map((s, i) => `
    <button type="button" class="service reveal" data-pick="${s.id}" style="transition-delay:${(i % 3) * 80}ms">
      <span class="service-img" style="background-image:url('${img(s.photo, 700, 520)}')"></span>
      <span class="service-body">
        <span class="service-name">${esc(s.name)}</span>
        <span class="service-desc">${esc(s.desc || '')}</span>
        <span class="service-meta">
          <span class="price">${Core.num(s.price)} <small>${CONFIG.currency}</small></span>
          <span class="dur">${clock}${dur(s.duration)}</span>
        </span>
        <span class="service-go">Choisir →</span>
      </span>
    </button>`).join('');

  /* ---------- Photos ---------- */
  $('#photoGrid').innerHTML = CONFIG.gallery.map((p, i) =>
    `<div class="ph ph${i}" style="background-image:url('${img(p, 800, 800)}')"></div>`).join('');

  /* ---------- Apparition au scroll ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.1 });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---------- Réservation ---------- */
  const state = { schedule: null, busy: [], serviceId: null, date: null, time: null };
  const DAYS_SHOWN = CONFIG.maxDaysAhead + 1;

  $('#svcOptions').innerHTML = CONFIG.services.map((s) => `
    <button type="button" class="svc-opt" data-id="${s.id}">
      <span class="sw" style="background-image:url('${img(s.photo, 160, 160)}')"></span>
      <span class="svc-txt"><span class="t">${esc(s.name)}</span><span class="s">${dur(s.duration)}</span></span>
      <span class="p">${Core.num(s.price)}<small> F</small></span>
    </button>`).join('');

  const svc = () => Core.getService(state.serviceId);
  const scrollTo = (sel) => { if (innerWidth < 1025) setTimeout(() => { const el = $(sel); scroll({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: 'smooth' }); }, 80); };

  function selectService(id, jump) {
    state.serviceId = id; state.time = null;
    $$('.svc-opt').forEach((b) => b.classList.toggle('selected', b.dataset.id === id));
    if (state.date && Core.dayFree(state.schedule, state.busy, state.date, svc().duration) === 0) state.date = null;
    renderDays(); renderSlots(); update();
    if (jump) scrollTo('#step2');
  }
  $('#svcOptions').addEventListener('click', (e) => { const b = e.target.closest('.svc-opt'); if (b && state.schedule) selectService(b.dataset.id, true); });
  $('#services').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]'); if (!b || !state.schedule) return;
    selectService(b.dataset.pick);
    const t = $('#step2'); scroll({ top: t.getBoundingClientRect().top + scrollY - 90, behavior: 'smooth' });
  });

  function renderDays() {
    const el = $('#days');
    if (!state.schedule) return;
    const today = Core.now().date;
    const d0 = svc() ? svc().duration : 45;
    let html = '';
    for (let i = 0; i < DAYS_SHOWN; i++) {
      const date = Core.addDays(today, i);
      const free = Core.dayFree(state.schedule, state.busy, date, d0);
      const top = i === 0 ? 'Auj.' : i === 1 ? 'Demain' : fmt(date, { weekday: 'short' }).replace('.', '');
      html += `<button type="button" class="day${free ? '' : ' full'}${date === state.date ? ' selected' : ''}" data-date="${date}" ${free ? '' : 'disabled'} aria-label="${longDate(date)}${free ? '' : ', complet'}">
        <div class="w">${top}</div>
        <div class="d">${fmt(date, { day: 'numeric' })}</div>
        <div class="m">${free ? fmt(date, { month: 'short' }).replace('.', '') : 'complet'}</div></button>`;
    }
    el.innerHTML = html;
  }
  $('#days').addEventListener('click', (e) => {
    const b = e.target.closest('.day'); if (!b || b.disabled) return;
    state.date = b.dataset.date; state.time = null;
    $$('.day').forEach((x) => x.classList.toggle('selected', x === b));
    renderSlots(); update(); scrollTo('#step3');
  });
  $('#daysPrev').addEventListener('click', () => $('#days').scrollBy({ left: -$('#days').clientWidth * 0.8, behavior: 'smooth' }));
  $('#daysNext').addEventListener('click', () => $('#days').scrollBy({ left: $('#days').clientWidth * 0.8, behavior: 'smooth' }));

  const ICONS = { matin: '☀️', aprem: '🌤️', soir: '🌙' };
  function renderSlots() {
    const el = $('#periods');
    if (!state.date || !svc()) { el.innerHTML = '<p class="hint">Choisissez d’abord un jour.</p>'; return; }
    const periods = Core.daySlots(state.schedule, state.busy, state.date, svc().duration).filter((p) => p.open && p.slots.length);
    if (!periods.length || !periods.some((p) => p.free)) { el.innerHTML = '<p class="hint">Plus de place ce jour-là. Choisissez un autre jour.</p>'; return; }
    el.innerHTML = periods.map((p) => `
      <div class="period">
        <div class="period-head"><strong>${ICONS[p.id] || ''} ${p.label}</strong></div>
        <div class="slots">${p.slots.map((s) => `<button type="button" class="slot${s.time === state.time ? ' selected' : ''}" data-time="${s.time}" ${s.available ? '' : 'disabled'}>${Core.fmtTime(s.time)}</button>`).join('')}</div>
      </div>`).join('');
  }
  $('#periods').addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b || b.disabled) return;
    state.time = b.dataset.time;
    $$('.slot').forEach((x) => x.classList.toggle('selected', x === b));
    update(); scrollTo('#step4');
  });

  const form = $('#bookForm');
  // Téléphone : chiffres uniquement, 10 chiffres, commence par 01 par défaut
  const phone = $('#fPhone');
  phone.addEventListener('input', () => { const v = phone.value.replace(/\D/g, '').slice(0, 10); if (v !== phone.value) phone.value = v; });
  phone.addEventListener('focus', () => { if (!phone.value) phone.value = '01'; });
  const formValid = () => $('#fName').value.trim() && phone.value.length === 10 && $('#fAddress').value.trim();
  form.addEventListener('input', update);
  form.addEventListener('submit', (e) => e.preventDefault());

  function update() {
    const s = svc();
    $('#step1').classList.toggle('done', !!s);
    $('#step2').classList.toggle('locked', !s); $('#step2').classList.toggle('done', !!state.date);
    $('#step3').classList.toggle('locked', !state.date); $('#step3').classList.toggle('done', !!state.time);
    $('#step4').classList.toggle('locked', !state.time); $('#step4').classList.toggle('done', !!(state.time && formValid()));
    $('#sumPhoto').style.backgroundImage = s ? `url('${img(s.photo, 700, 400)}')` : '';
    $('#sumPhoto').classList.toggle('on', !!s);
    $('#sumSvc').textContent = s ? s.name : '—';
    $('#sumDate').textContent = state.date ? longDate(state.date) : '—';
    $('#sumTime').textContent = state.time ? Core.fmtTime(state.time) : '—';
    $('#sumPrice').textContent = s ? Core.money(s.price) : '—';
    $('#confirmBtn').disabled = !(s && state.date && state.time && formValid());
  }

  function nextFree() {
    const today = Core.now().date;
    const d = Math.min(...CONFIG.services.map((s) => s.duration));
    for (let i = 0; i < DAYS_SHOWN; i++) {
      const date = Core.addDays(today, i);
      const slot = Core.daySlots(state.schedule, state.busy, date, d).flatMap((p) => p.slots).find((s) => s.available);
      if (slot) {
        const label = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : fmt(date, { weekday: 'short', day: 'numeric', month: 'short' });
        return `${label} · ${Core.fmtTime(slot.time)}`;
      }
    }
    return 'Bientôt';
  }

  async function load() {
    try {
      const data = await Store.state();
      state.schedule = data.schedule; state.busy = data.busy || [];
      $('#demoBanner').hidden = Store.mode !== 'demo';
      $('#nextSlot').textContent = nextFree();
      if (state.time && state.date && svc()) {
        const still = Core.daySlots(state.schedule, state.busy, state.date, svc().duration).flatMap((p) => p.slots).find((s) => s.time === state.time && s.available);
        if (!still) state.time = null;
      }
      renderDays(); renderSlots(); update();
    } catch (e) {
      $('#nextSlot').textContent = '—';
      $('#periods').innerHTML = '<p class="hint">Problème de connexion. Rechargez la page ou écrivez sur WhatsApp.</p>';
    }
  }

  $('#confirmBtn').addEventListener('click', async () => {
    const btn = $('#confirmBtn'), err = $('#bookError');
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Un instant…';
    const payload = {
      serviceId: state.serviceId, date: state.date, time: state.time,
      name: $('#fName').value.trim(), phone: $('#fPhone').value.trim(), address: $('#fAddress').value.trim(),
      note: $('#fNote').value.trim(), website: form.querySelector('.hp').value,
    };
    try {
      await Store.book(payload);
      const s = svc();
      $('#modalText').innerHTML = `<strong>${esc(s.name)}</strong><br />${longDate(state.date)} à ${Core.fmtTime(state.time)}<br /><br />Je vous appelle bientôt pour confirmer.`;
      $('#modal').classList.add('open');
      form.reset(); phone.value = '01'; state.time = null; state.date = null;
    } catch (e) {
      err.textContent = e.message || 'Une erreur est survenue.';
    } finally {
      btn.textContent = 'Valider';
      await load();
    }
  });
  $('#modalClose').addEventListener('click', () => $('#modal').classList.remove('open'));
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') e.currentTarget.classList.remove('open'); });

  setInterval(load, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  update(); load();
})();
