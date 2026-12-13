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
  let cartQty = 0; // nombre d'articles dans le panier (boutique)
  const inView = (sel) => { const r = $(sel).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  const onScroll = () => {
    nav.classList.toggle('scrolled', scrollY > 30);
    const inBooking = inView('#reserver');
    const cartMode = cartQty > 0 && !inView('#cart');
    const a = mobileCta.firstElementChild;
    a.textContent = cartMode ? `🛍️ Mon panier (${cartQty})` : 'Réserver';
    a.setAttribute('href', cartMode ? '#cart' : '#reserver');
    mobileCta.classList.toggle('show', cartMode || (scrollY > 500 && !inBooking));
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
  const priceHtml = (s) => (s.price ? `${Core.num(s.price)} <small>${CONFIG.currency}</small>` : `<small class="var">${esc(s.priceLabel || 'Prix à venir')}</small>`);
  const serviceCard = (s, i) => (s.comingSoon ? `
    <div class="service soon reveal" style="transition-delay:${(i % 3) * 80}ms">
      <span class="service-img" style="background-image:url('${img(s.photo, 700, 520)}')"><span class="badge-soon">Bientôt</span></span>
      <span class="service-body">
        <span class="service-name">${esc(s.name)}</span>
        <span class="service-desc">${esc(s.desc || '')}</span>
        <span class="service-go">Bientôt disponible</span>
      </span>
    </div>` : `
    <button type="button" class="service reveal" data-pick="${s.id}" style="transition-delay:${(i % 3) * 80}ms">
      <span class="service-img" style="background-image:url('${img(s.photo, 700, 520)}')"></span>
      <span class="service-body">
        <span class="service-name">${esc(s.name)}</span>
        <span class="service-desc">${esc(s.desc || '')}</span>
        <span class="service-meta">
          <span class="price">${priceHtml(s)}</span>
          <span class="dur">${clock}${dur(s.duration)}</span>
        </span>
        <span class="service-go">Choisir →</span>
      </span>
    </button>`);
  $('#services').innerHTML = CONFIG.categories.map((c) => {
    const list = CONFIG.services.filter((s) => s.cat === c.id);
    return list.length ? `<h3 class="cat-title reveal"><span>${c.id === 'pieds' ? '🦶' : '💅'}</span> ${esc(c.label)}</h3>
      <div class="services">${list.map(serviceCard).join('')}</div>` : '';
  }).join('');

  /* ---------- Photos ---------- */
  $('#photoGrid').innerHTML = CONFIG.gallery.map((p, i) =>
    `<div class="ph ph${i}" style="background-image:url('${img(p, 800, 800)}')"></div>`).join('');

  /* ---------- Apparition au scroll ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.1 });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---------- Réservation ---------- */
  const state = { schedule: null, busy: [], serviceId: null, date: null, time: null };
  const DAYS_SHOWN = CONFIG.maxDaysAhead + 1;

  $('#svcOptions').innerHTML = Core.bookable().map((s) => `
    <button type="button" class="svc-opt" data-id="${s.id}">
      <span class="sw" style="background-image:url('${img(s.photo, 160, 160)}')"></span>
      <span class="svc-txt"><span class="t">${esc(s.name)}</span><span class="s">${dur(s.duration)}</span></span>
      <span class="p">${s.price ? `${Core.num(s.price)}<small> F</small>` : '<small>Selon modèle</small>'}</span>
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
    $('#sumPrice').textContent = s ? Core.priceText(s) : '—';
    $('#sumPrice').classList.toggle('small', !!(s && !s.price));
    $('#confirmBtn').disabled = !(s && state.date && state.time && formValid());
  }

  function nextFree() {
    const today = Core.now().date;
    const d = Math.min(...Core.bookable().map((s) => s.duration));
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
      renderShop(data.products || []);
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
      $('#modalTitle').textContent = 'C’est réservé !';
      $('#modalText').innerHTML = `<strong>${esc(s.name)}</strong><br />${longDate(state.date)} à ${Core.fmtTime(state.time)}<br /><br />Je vous appelle bientôt pour confirmer.`;
      $('#modalWa').hidden = true;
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

  /* ---------- Boutique ---------- */
  const shop = { products: [], cart: {} }; // cart = { idProduit: quantité }
  $$('[data-momo]').forEach((el) => (el.textContent = CONFIG.momo));
  $$('[data-fee]').forEach((el) => (el.textContent = '+' + Core.money(CONFIG.deliveryFee)));
  const oPhone = $('#oPhone');
  oPhone.addEventListener('input', () => { const v = oPhone.value.replace(/\D/g, '').slice(0, 10); if (v !== oPhone.value) oPhone.value = v; });
  oPhone.addEventListener('focus', () => { if (!oPhone.value) oPhone.value = '01'; });
  const delivery = () => ($('input[name="deliv"]:checked') || {}).value || 'livraison';

  function stockLabel(p) {
    if (!p.price) return '<span class="stock soon">Bientôt</span>';
    if (p.stock <= 0) return '<span class="stock out">Épuisé</span>';
    if (p.stock <= 3) return `<span class="stock low">Plus que ${p.stock}</span>`;
    return `<span class="stock ok">${p.stock} en stock</span>`;
  }

  function renderShop(products) {
    shop.products = products;
    $('#boutique').hidden = !products.length;
    $$('[data-shop-link]').forEach((a) => (a.hidden = !products.length));
    // on retire du panier ce qui n'est plus disponible
    Object.keys(shop.cart).forEach((id) => {
      const p = products.find((x) => x.id === id);
      if (!p || !p.price || p.stock <= 0) delete shop.cart[id];
      else shop.cart[id] = Math.min(shop.cart[id], p.stock);
    });
    $('#products').innerHTML = products.map((p) => {
      const q = shop.cart[p.id] || 0, sale = p.price > 0 && p.stock > 0;
      return `<div class="product${sale ? '' : ' off'}">
        <div class="product-img" style="background-image:url('${esc(img(p.photo || CONFIG.gallery[0], 600, 600))}')">${stockLabel(p)}</div>
        <div class="product-body">
          <div class="product-name">${esc(p.name)}</div>
          ${p.desc ? `<div class="product-desc">${esc(p.desc)}</div>` : ''}
          <div class="product-foot">
            <span class="price">${p.price ? `${Core.num(p.price)} <small>F</small>` : ''}</span>
            ${sale ? `<span class="qty${q ? ' on' : ''}">
              <button type="button" data-dec="${esc(p.id)}" aria-label="Retirer" ${q ? '' : 'hidden'}>−</button>
              <b ${q ? '' : 'hidden'}>${q}</b>
              <button type="button" data-inc="${esc(p.id)}" aria-label="Ajouter" ${q >= p.stock ? 'disabled' : ''}>+</button>
            </span>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
    renderCart();
  }

  function renderCart() {
    const lines = Object.keys(shop.cart).map((id) => ({ p: shop.products.find((x) => x.id === id), q: shop.cart[id] })).filter((l) => l.p);
    cartQty = lines.reduce((s, l) => s + l.q, 0);
    const sub = lines.reduce((s, l) => s + l.p.price * l.q, 0);
    const fee = delivery() === 'livraison' ? CONFIG.deliveryFee : 0;
    $('#cartItems').innerHTML = lines.length
      ? lines.map((l) => `<div class="cart-line"><span class="cl-img" style="background-image:url('${esc(img(l.p.photo || CONFIG.gallery[0], 120, 120))}')"></span><span class="cl-name">${l.q} × ${esc(l.p.name)}</span><b>${Core.num(l.p.price * l.q)} F</b></div>`).join('')
      : '<p class="hint cart-empty">Touchez <b>+</b> sur un produit pour l’ajouter.</p>';
    $('#cartMore').hidden = !lines.length;
    $('#oAddressField').hidden = delivery() !== 'livraison';
    $('#feeRow').hidden = !fee;
    $('#cartFee').textContent = Core.money(fee);
    $('#cartTotal').textContent = Core.money(sub + fee);
    $('#orderBtn').disabled = !(lines.length && $('#oName').value.trim() && oPhone.value.length === 10 && (fee ? $('#oAddress').value.trim() : true));
    onScroll();
  }

  $('#products').addEventListener('click', (e) => {
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
    if (!inc && !dec) return;
    const id = (inc || dec).dataset[inc ? 'inc' : 'dec'];
    const p = shop.products.find((x) => x.id === id); if (!p) return;
    const q = Math.max(0, Math.min(p.stock, (shop.cart[id] || 0) + (inc ? 1 : -1)));
    if (q) shop.cart[id] = q; else delete shop.cart[id];
    renderShop(shop.products);
  });
  $('#cart').addEventListener('input', renderCart);
  $('#cart').addEventListener('change', renderCart);
  $('#orderForm').addEventListener('submit', (e) => e.preventDefault());

  $('#orderBtn').addEventListener('click', async () => {
    const btn = $('#orderBtn'), err = $('#orderError');
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Un instant…';
    const payload = {
      items: Object.keys(shop.cart).map((id) => ({ id, qty: shop.cart[id] })),
      delivery: delivery(), name: $('#oName').value.trim(), phone: oPhone.value.trim(),
      address: $('#oAddress').value.trim(), website: $('#orderForm .hp').value,
    };
    try {
      const { order } = await Store.order(payload);
      const list = order.items.map((i) => `${i.qty} × ${i.name}`).join(', ');
      const how = order.delivery === 'livraison' ? `livraison : ${payload.address}` : 'à récupérer à mon rendez-vous';
      $('#modalTitle').textContent = 'Commande reçue !';
      $('#modalText').innerHTML = `Commande <strong>${esc(order.id)}</strong><br />${esc(list)}<br /><br />
        Total à payer : <strong>${Core.money(order.total)}</strong><br />
        <span class="momo-box">📲 Envoyez par <b>MoMo</b> au <b>${esc(CONFIG.momo)}</b><br />puis envoyez la capture sur WhatsApp.</span>`;
      const msg = `Bonjour ! Commande ${order.id} : ${list}. Total ${Core.money(order.total)} (${how}). Je vous envoie la capture du paiement MoMo.`;
      $('#modalWa').href = waLink(msg); $('#modalWa').hidden = false;
      $('#modal').classList.add('open');
      shop.cart = {};
    } catch (e) {
      err.textContent = e.message || 'Une erreur est survenue.';
    } finally {
      btn.textContent = 'Commander';
      await load();
    }
  });

  /* ---------- Qui suis-je + Avis ---------- */
  const nl = (t) => esc(t).replace(/\n+/g, '<br />');
  const starsHtml = (n) => '<span class="stars" aria-label="' + n + ' sur 5">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
  function renderSite(s) {
    const a = s.about || {};
    $('#moi').hidden = !(a.text || a.photo);
    $('#aboutName').textContent = a.name || CONFIG.name;
    $('#aboutText').innerHTML = nl(a.text || '');
    $('#aboutPhoto').style.backgroundImage = `url('${esc(img(a.photo || CONFIG.gallery[0], 700, 900))}')`;
    const rv = s.reviews || [];
    $('#reviews').innerHTML = rv.length ? rv.map((r) => `
      <figure class="review reveal in">
        ${r.photo ? `<div class="review-img" style="background-image:url('${esc(img(r.photo, 600, 450))}')"></div>` : ''}
        <div class="review-body">
          ${starsHtml(r.stars)}
          <blockquote>« ${nl(r.text)} »</blockquote>
          <figcaption>${esc(r.name)}</figcaption>
        </div>
      </figure>`).join('')
      : '<p class="hint reviews-empty">Soyez la première à donner votre avis ✨</p>';
    $$('#moi .reveal').forEach((el) => io.observe(el));
  }
  Store.site().then(renderSite).catch(() => {});

  let stars = 5;
  const paintStars = () => $$('#starsPick button').forEach((b) => b.classList.toggle('on', Number(b.dataset.s) <= stars));
  paintStars();
  $('#starsPick').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) { stars = Number(b.dataset.s); paintStars(); } });
  const closeReview = () => $('#reviewModal').classList.remove('open');
  $('#reviewOpen').addEventListener('click', () => { $('#reviewError').textContent = ''; $('#reviewModal').classList.add('open'); setTimeout(() => $('#rName').focus(), 100); });
  $('#reviewCancel').addEventListener('click', closeReview);
  $('#reviewModal').addEventListener('click', (e) => { if (e.target.id === 'reviewModal') closeReview(); });
  $('#reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#reviewSend'); btn.disabled = true; $('#reviewError').textContent = '';
    try {
      await Store.review({ name: $('#rName').value.trim(), text: $('#rText').value.trim(), stars, website: $('#reviewForm .hp').value });
      closeReview(); $('#reviewForm').reset(); stars = 5; paintStars();
      $('#modalTitle').textContent = 'Merci beaucoup !';
      $('#modalText').innerHTML = 'Votre avis sera affiché sur le site très bientôt 💕';
      $('#modalWa').hidden = true;
      $('#modal').classList.add('open');
    } catch (err) { $('#reviewError').textContent = err.message; }
    finally { btn.disabled = false; }
  });

  setInterval(load, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  update(); load();
})();
