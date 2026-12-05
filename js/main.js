(function () {
  const { CONFIG } = Core;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SWATCHES = ['#e9c6c1', '#c98a8b', '#d8b9a3', '#f2dcd6', '#8d4a55', '#e3b3a0'];

  const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (s, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }).format(toDate(s));
  const longDate = (s) => { const t = fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`);

  /* ---------- Infos de la marque ---------- */
  document.title = `${CONFIG.name} — ${CONFIG.tagline}`;
  $$('[data-name]').forEach((el) => (el.textContent = CONFIG.name));
  $$('[data-tagline]').forEach((el) => (el.textContent = CONFIG.tagline));
  $$('[data-city]').forEach((el) => (el.textContent = CONFIG.city));
  $$('[data-tel]').forEach((el) => { el.textContent = CONFIG.phone; el.href = 'tel:' + CONFIG.phone.replace(/\s/g, ''); });
  $$('[data-wa]').forEach((el) => { el.href = 'https://wa.me/' + CONFIG.whatsapp; el.target = '_blank'; el.rel = 'noopener'; });
  $$('[data-ig]').forEach((el) => { if (!el.querySelector('svg')) el.textContent = '@' + CONFIG.instagram; el.href = 'https://instagram.com/' + CONFIG.instagram; el.target = '_blank'; el.rel = 'noopener'; });
  $('#year').textContent = new Date().getFullYear();

  /* ---------- Navigation ---------- */
  const nav = $('#nav'), burger = $('#burger'), mobileCta = $('#mobileCta');
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 30);
    const r = $('#reserver').getBoundingClientRect();
    mobileCta.classList.toggle('show', scrollY > 500 && !(r.top < innerHeight && r.bottom > 0));
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('#navLinks a').forEach((a) => a.addEventListener('click', () => { nav.classList.remove('open'); document.body.style.overflow = ''; burger.setAttribute('aria-expanded', false); }));

  /* ---------- Apparition au scroll ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  const observe = () => $$('.reveal:not(.in)').forEach((el) => io.observe(el));

  /* ---------- Prestations ---------- */
  $('#services').innerHTML = CONFIG.services.map((s, i) => `
    <article class="service reveal" style="--swatch:${SWATCHES[i % SWATCHES.length]};transition-delay:${(i % 3) * 80}ms">
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <a href="#reserver" class="book-link" data-pick="${s.id}" aria-label="Réserver ${esc(s.name)}">→</a>
      <h3>${esc(s.name)}</h3>
      <p>${esc(s.desc)}</p>
      <div class="meta">
        <span class="price">${Core.num(s.price)}<small> ${CONFIG.currency}</small></span>
        <span class="dur"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${dur(s.duration)}</span>
      </div>
    </article>`).join('');

  /* ---------- Palette (inspirée des panneaux qui s'ouvrent) ---------- */
  const SHADES = [
    { n: 'Rose poudré', c: 'linear-gradient(160deg,#f6d9d4,#e2a9a6)', d: 'Le classique intemporel, doux et lumineux.' },
    { n: 'Nude satin', c: 'linear-gradient(160deg,#f1dfd0,#cfae96)', d: 'Effet « ongles nus mais parfaits », idéal au quotidien.' },
    { n: 'Bordeaux', c: 'linear-gradient(160deg,#a84a5c,#5e1f2c)', d: 'Profond et sophistiqué, la teinte des soirées.', fg: '#fbf7f4' },
    { n: 'Lait d’amande', c: 'linear-gradient(160deg,#ffffff,#eadfd8)', d: 'Un blanc laiteux, très tendance en baby boomer.' },
    { n: 'Chrome perle', c: 'linear-gradient(135deg,#f4ece9,#d9c9d1 40%,#fff 55%,#cbbcc5)', d: 'Reflets nacrés et effet miroir irisé.' },
    { n: 'Terracotta', c: 'linear-gradient(160deg,#e3a68c,#a85a43)', d: 'Chaude et solaire, sublime sur peau dorée.', fg: '#fbf7f4' },
  ];
  const bottle = (fill) => `<svg class="bottle" viewBox="0 0 60 100"><rect x="22" y="2" width="16" height="34" rx="3" fill="#2a2220"/><rect x="18" y="34" width="24" height="8" rx="2" fill="#2a2220"/><path d="M10 52c0-6 4-10 10-10h20c6 0 10 4 10 10v34c0 6-4 10-10 10H20c-6 0-10-4-10-10z" fill="${fill}" stroke="rgba(255,255,255,.6)"/><path d="M16 56v26" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/></svg>`;
  const panelsEl = $('#panels');
  panelsEl.innerHTML = SHADES.map((s, i) => `
    <button class="panel${i === 0 ? ' active' : ''}" style="--c:${s.c};${s.fg ? `--fg:${s.fg}` : ''}" aria-label="${esc(s.n)}">
      <span class="v-label">${esc(s.n)}</span>
      ${bottle(s.c.match(/#[0-9a-f]{6}/gi).pop())}
      <span class="content"><span class="counter">${String(i + 1).padStart(2, '0')} / ${String(SHADES.length).padStart(2, '0')}</span><h3>${esc(s.n)}</h3><p>${esc(s.d)}</p></span>
    </button>`).join('');
  $('#panelTotal').textContent = String(SHADES.length).padStart(2, '0');
  let active = 0, timer = null, paused = false;
  const bar = $('#panelBar');
  const setPanel = (i) => {
    active = (i + SHADES.length) % SHADES.length;
    $$('.panel', panelsEl).forEach((p, k) => p.classList.toggle('active', k === active));
    $('#panelNum').textContent = String(active + 1).padStart(2, '0');
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)';
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = 'transform 5s linear'; bar.style.transform = 'scaleX(1)'; }));
  };
  const loop = () => { clearInterval(timer); timer = setInterval(() => { if (!paused) setPanel(active + 1); }, 5000); };
  $$('.panel', panelsEl).forEach((p, k) => {
    p.addEventListener('click', () => { setPanel(k); loop(); });
    p.addEventListener('mouseenter', () => { if (matchMedia('(hover:hover) and (min-width: 821px)').matches) { setPanel(k); paused = true; } });
  });
  panelsEl.addEventListener('mouseleave', () => { paused = false; loop(); });
  setPanel(0); loop();

  /* ---------- Réservation ---------- */
  const state = { schedule: null, busy: [], serviceId: null, date: null, time: null };
  const DAYS_SHOWN = CONFIG.maxDaysAhead + 1;

  $('#svcOptions').innerHTML = CONFIG.services.map((s, i) => `
    <button type="button" class="svc-opt" data-id="${s.id}" style="--swatch:${SWATCHES[i % SWATCHES.length]}">
      <span class="sw"></span>
      <span><span class="t">${esc(s.name)}</span><br /><span class="s">${dur(s.duration)}</span></span>
      <span class="p">${Core.num(s.price)}<small style="font-size:.55em"> F</small></span>
    </button>`).join('');

  const svc = () => Core.getService(state.serviceId);

  function selectService(id) {
    state.serviceId = id; state.time = null;
    $$('.svc-opt').forEach((b) => b.classList.toggle('selected', b.dataset.id === id));
    if (state.date && Core.dayFree(state.schedule, state.busy, state.date, svc().duration) === 0) state.date = null;
    renderDays(); renderSlots(); update();
  }
  $('#svcOptions').addEventListener('click', (e) => { const b = e.target.closest('.svc-opt'); if (b) selectService(b.dataset.id); });
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-pick]'); if (a && state.schedule) selectService(a.dataset.pick); });

  function renderDays() {
    const el = $('#days');
    if (!state.schedule) return;
    const today = Core.now().date;
    const d0 = svc() ? svc().duration : 45;
    let html = '';
    for (let i = 0; i < DAYS_SHOWN; i++) {
      const date = Core.addDays(today, i);
      const free = Core.dayFree(state.schedule, state.busy, date, d0);
      html += `<button type="button" class="day${free ? '' : ' full'}${date === state.date ? ' selected' : ''}" data-date="${date}" ${free ? '' : 'disabled'} aria-label="${longDate(date)}${free ? '' : ', indisponible'}">
        <div class="w">${fmt(date, { weekday: 'short' }).replace('.', '')}</div>
        <div class="d">${fmt(date, { day: 'numeric' })}</div>
        <div class="m">${fmt(date, { month: 'short' }).replace('.', '')}</div>
        <span class="st"></span></button>`;
    }
    el.innerHTML = html;
  }
  $('#days').addEventListener('click', (e) => {
    const b = e.target.closest('.day'); if (!b || b.disabled) return;
    state.date = b.dataset.date; state.time = null;
    $$('.day').forEach((x) => x.classList.toggle('selected', x === b));
    renderSlots(); update();
    if (innerWidth < 1025) setTimeout(() => $('#step3').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  });
  $('#daysPrev').addEventListener('click', () => $('#days').scrollBy({ left: -$('#days').clientWidth * 0.8, behavior: 'smooth' }));
  $('#daysNext').addEventListener('click', () => $('#days').scrollBy({ left: $('#days').clientWidth * 0.8, behavior: 'smooth' }));

  function renderSlots() {
    const el = $('#periods');
    if (!state.date || !svc()) { el.innerHTML = '<p class="hint">Choisissez d’abord un jour.</p>'; return; }
    const periods = Core.daySlots(state.schedule, state.busy, state.date, svc().duration);
    el.innerHTML = periods.map((p) => `
      <div class="period${p.open ? '' : ' closed'}">
        <div class="period-head"><strong>${p.label}</strong><span>${Core.fmtTime(p.start)} – ${Core.fmtTime(p.end)}</span></div>
        <div class="period-body">${!p.open ? 'Indisponible ce jour-là' :
          !p.slots.length ? '<span class="hint">Pas assez de temps pour cette prestation.</span>' :
          `<div class="slots">${p.slots.map((s) => `<button type="button" class="slot${s.time === state.time ? ' selected' : ''}" data-time="${s.time}" ${s.available ? '' : 'disabled'}>${Core.fmtTime(s.time)}</button>`).join('')}</div>`}
        </div>
      </div>`).join('');
  }
  $('#periods').addEventListener('click', (e) => {
    const b = e.target.closest('.slot'); if (!b || b.disabled) return;
    state.time = b.dataset.time;
    $$('.slot').forEach((x) => x.classList.toggle('selected', x === b));
    update();
    if (innerWidth < 1025) setTimeout(() => $('#step4').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  });

  const form = $('#bookForm');
  const formValid = () => $("#fName").value.trim() && $("#fPhone").value.replace(/\D/g, '').length >= 8 && $("#fAddress").value.trim();
  form.addEventListener('input', update);

  function update() {
    const s = svc();
    $('#step1').classList.toggle('done', !!s);
    $('#step2').classList.toggle('locked', !s); $('#step2').classList.toggle('done', !!state.date);
    $('#step3').classList.toggle('locked', !state.date); $('#step3').classList.toggle('done', !!state.time);
    $('#step4').classList.toggle('locked', !state.time); $('#step4').classList.toggle('done', !!(state.time && formValid()));
    $('#sumSvc').textContent = s ? s.name : '—';
    $('#sumDur').textContent = s ? dur(s.duration) : '—';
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
      $('#periods').innerHTML = '<p class="hint">Impossible de charger les disponibilités. Rechargez la page.</p>';
    }
  }

  $('#confirmBtn').addEventListener('click', async () => {
    const btn = $('#confirmBtn'), err = $('#bookError');
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Réservation…';
    const payload = {
      serviceId: state.serviceId, date: state.date, time: state.time,
      name: $("#fName").value.trim(), phone: $("#fPhone").value.trim(), address: $("#fAddress").value.trim(),
      note: $("#fNote").value.trim(), website: form.querySelector(".hp").value,
    };
    try {
      await Store.book(payload);
      $('#modalText').innerHTML = `<strong>${esc(svc().name)}</strong><br />${longDate(state.date)} à ${Core.fmtTime(state.time)}<br /><br />Je vous recontacte très vite au ${esc(payload.phone)} pour confirmer. À bientôt !`;
      $('#modal').classList.add('open');
      form.reset(); state.time = null; state.date = null;
    } catch (e) {
      err.textContent = e.message || 'Une erreur est survenue.';
    } finally {
      btn.textContent = 'Confirmer le rendez-vous';
      await load();
    }
  });
  $('#modalClose').addEventListener('click', () => $('#modal').classList.remove('open'));
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') e.currentTarget.classList.remove('open'); });

  // Rafraîchit les disponibilités régulièrement et au retour sur l'onglet
  setInterval(load, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  update(); observe(); load();
})();

/* Galerie : n'affiche que les photos présentes dans /images */
(function () {
  const items = Array.from(document.querySelectorAll('.g-item[data-src]'));
  let loaded = 0, done = 0;
  items.forEach((fig) => {
    const img = new Image();
    img.onload = () => { fig.style.setProperty('--img', `url('${fig.dataset.src}')`); loaded++; finish(); };
    img.onerror = () => { fig.classList.add('missing'); finish(); };
    img.src = fig.dataset.src;
  });
  function finish() {
    if (++done < items.length) return;
    const sec = document.getElementById('galerie');
    sec.hidden = loaded === 0;
    if (loaded === 1 || loaded === 2) document.querySelector('.gallery').style.gridTemplateRows = 'none';
  }
})();
