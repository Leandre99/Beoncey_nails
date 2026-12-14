(function () {
  const { CONFIG } = Core;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (s, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }).format(toDate(s));
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const longDate = (s) => cap(fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }));
  const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const ORDER = [1, 2, 3, 4, 5, 6, 0];
  const SHORT = { matin: 'Matin', aprem: 'Aprem', soir: 'Soir' };

  $$('[data-name]').forEach((el) => (el.textContent = CONFIG.name));

  let pw = sessionStorage.getItem('onglerie-pw') || '';
  let data = { schedule: null, bookings: [], products: [], orders: [] };
  let draft = null; // planning en cours d'édition
  let dirty = false;

  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };
  const call = (action, payload) => Store.admin(action, payload || {}, pw);

  /* ---------- Connexion ---------- */
  Store.state().then(() => { $('#demoHint').hidden = Store.mode !== 'demo'; }).catch(() => {});

  async function login(p) {
    pw = p;
    const res = await call('load');
    sessionStorage.setItem('onglerie-pw', pw);
    data = res; draft = JSON.parse(JSON.stringify(res.schedule)); dirty = false;
    $('#login').hidden = true; $('#app').hidden = false;
    $('#demoBanner').hidden = Store.mode !== 'demo';
    renderAll();
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginError').textContent = '';
    try { await login($('#pw').value); } catch (err) { $('#loginError').textContent = err.message; }
  });
  $('#logout').addEventListener('click', () => { sessionStorage.removeItem('onglerie-pw'); location.reload(); });
  if (pw) login(pw).catch(() => sessionStorage.removeItem('onglerie-pw'));

  async function reload() {
    const res = await call('load');
    data.bookings = res.bookings; data.orders = res.orders || [];
    if (!productsDirty()) data.products = res.products || [];
    if (!dirty) { data.schedule = res.schedule; draft = JSON.parse(JSON.stringify(res.schedule)); }
    renderAll();
  }

  /* ---------- Onglets ---------- */
  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
    $$('.pane').forEach((p) => (p.hidden = p.id !== 'pane-' + t.dataset.tab));
  }));

  function renderAll() { renderBookings(); renderOrders(); if (!productsDirty()) renderProducts(); renderWeek(); renderCal(); renderEditor(); updateSaveBar(); fillTimes(); }

  /* ---------- Commandes (boutique) ---------- */
  const ST = { attente: 'À payer', payee: 'Payée', livree: 'Livrée', annulee: 'Annulée' };
  const waNum = (phone) => { const tel = String(phone).replace(/[^\d+]/g, ''); return tel.startsWith('+') ? tel.slice(1) : CONFIG.countryCode + tel; };
  const when = (iso) => new Intl.DateTimeFormat('fr-FR', { timeZone: CONFIG.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  $('#showDone').addEventListener('change', renderOrders);
  function renderOrders() {
    const todo = data.orders.filter((o) => o.status === 'attente' || o.status === 'payee');
    $('#cmdCount').hidden = !todo.length; $('#cmdCount').textContent = todo.length;
    const list = $('#showDone').checked ? data.orders : todo;
    if (!list.length) { $('#orderList').innerHTML = '<div class="card empty">Aucune commande à traiter 🛍️</div>'; return; }
    $('#orderList').innerHTML = list.map((o) => {
      const tel = String(o.phone).replace(/[^\d+]/g, '');
      const msg = `Bonjour ${o.name}, c'est ${CONFIG.name} 💅 Merci pour votre commande ${o.id} (${Core.money(o.total)}).`;
      return `<div class="card od">
        <div>
          <div class="code">${esc(o.id)} <span class="st st-${esc(o.status)}">${ST[o.status] || esc(o.status)}</span></div>
          <div class="when">${when(o.createdAt)}</div>
          <div class="items">${o.items.map((i) => `${i.qty} × ${esc(i.name)}`).join('<br />')}</div>
          <div style="font-weight:500;margin-top:8px">${esc(o.name)}</div>
          <div class="info" style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:4px;font-size:14px;color:var(--muted)">
            <a style="text-decoration:underline" href="tel:${esc(tel)}">${esc(o.phone)}</a>
            <a style="text-decoration:underline" href="https://wa.me/${esc(waNum(o.phone))}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
            <span>${o.delivery === 'livraison' ? `🛵 Livraison : <a style="text-decoration:underline" href="https://maps.google.com/?q=${encodeURIComponent(o.address)}" target="_blank" rel="noopener">${esc(o.address)}</a>` : '💅 À son rendez-vous'}</span>
          </div>
        </div>
        <div class="total">${Core.money(o.total)}${o.fee ? `<div class="when">dont livraison ${Core.money(o.fee)}</div>` : ''}</div>
        ${o.status === 'annulee' || o.status === 'livree' ? '' : `<div class="acts">
          ${o.status === 'attente' ? `<button class="btn btn-ok btn-sm" data-st="payee" data-id="${esc(o.id)}">✓ Payée (MoMo reçu)</button>` : ''}
          <button class="btn btn-ok btn-sm" data-st="livree" data-id="${esc(o.id)}">✓ Livrée</button>
          <button class="btn btn-danger btn-sm" data-st="annulee" data-id="${esc(o.id)}">Annuler</button>
        </div>`}
      </div>`;
    }).join('');
  }
  $('#orderList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    if (b.dataset.st === 'annulee' && !confirm(`Annuler la commande ${b.dataset.id} ? Les produits seront remis en stock.`)) return;
    try {
      const res = await call('orderStatus', { id: b.dataset.id, status: b.dataset.st });
      toast(b.dataset.st === 'annulee' ? 'Commande annulée, stock remis ✓' : 'Commande mise à jour ✓');
      if (!productsDirty()) data.products = res.products;
      await reload();
    } catch (err) { toast(err.message); }
  });

  /* ---------- Produits ---------- */
  const pImg = (p) => (/^[\d]+-[\w]+$/.test(p) ? `https://images.unsplash.com/photo-${p}?auto=format&fit=crop&q=70&w=600&h=300` : p);
  const productsDirty = () => $$('#productList form.dirty').length > 0;
  function productForm(p) {
    const isNew = !p.id;
    return `<div class="card pc" data-pid="${esc(p.id || '')}">
      <div class="ph-top" style="background-image:url('${esc(pImg(p.photo || CONFIG.gallery[0]))}')">
        <span class="stock-tag">${!p.price ? 'Bientôt (pas de prix)' : p.stock > 0 ? `${p.stock} en stock` : 'Épuisé'}</span>
      </div>
      <form novalidate>
        <div class="field full"><label>Nom</label><input name="name" maxlength="60" value="${esc(p.name)}" required /></div>
        <div class="field"><label>Prix (F)</label><input name="price" type="number" inputmode="numeric" min="0" step="100" value="${p.price || ''}" placeholder="0" /></div>
        <div class="field"><label>Stock</label><div class="stk"><button type="button" data-step="-1">−</button><input name="stock" type="number" inputmode="numeric" min="0" value="${p.stock || 0}" /><button type="button" data-step="1">+</button></div></div>
        <div class="field full"><label>Petite description</label><input name="desc" maxlength="120" value="${esc(p.desc)}" /></div>
        <div class="field full"><label>Photo (lien, pas obligatoire)</label><input name="photo" maxlength="400" value="${esc(p.photo)}" placeholder="https://…" /></div>
        <div class="row-acts">
          <label class="chk"><input type="checkbox" name="active" ${p.active || isNew ? 'checked' : ''} /> Visible sur le site</label>
          <span style="display:flex;gap:8px">
            ${isNew ? '' : '<button type="button" class="btn btn-danger btn-sm" data-del>Supprimer</button>'}
            <button type="submit" class="btn btn-primary btn-sm">Enregistrer</button>
          </span>
        </div>
      </form>
    </div>`;
  }
  function renderProducts() {
    $('#productList').innerHTML = data.products.length ? data.products.map(productForm).join('') : '<div class="card empty">Aucun produit. Touche « + Nouveau produit ».</div>';
  }
  $('#newProduct').addEventListener('click', () => {
    if ($('#productList .pc[data-pid=""]')) return;
    if (!data.products.length) $('#productList').innerHTML = '';
    $('#productList').insertAdjacentHTML('afterbegin', productForm({ id: '', name: '', desc: '', photo: '', price: 0, stock: 0, active: true }));
    $('#productList .pc input[name="name"]').focus();
  });
  $('#productList').addEventListener('input', (e) => { const f = e.target.closest('form'); if (f) f.classList.add('dirty'); });
  $('#productList').addEventListener('click', async (e) => {
    const step = e.target.closest('[data-step]');
    if (step) {
      const f = step.closest('form'), inp = f.elements.stock;
      inp.value = Math.max(0, (parseInt(inp.value, 10) || 0) + Number(step.dataset.step));
      f.classList.add('dirty'); return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      const card = del.closest('.pc');
      const p = data.products.find((x) => x.id === card.dataset.pid);
      if (!confirm(`Supprimer « ${p ? p.name : 'ce produit'} » de la boutique ?`)) return;
      try { const res = await call('deleteProduct', { id: card.dataset.pid }); data.products = res.products; renderProducts(); toast('Produit supprimé.'); }
      catch (err) { toast(err.message); }
    }
  });
  $('#productList').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, card = f.closest('.pc'), el = f.elements;
    const product = {
      id: card.dataset.pid || undefined, name: el.name.value.trim(), desc: el.desc.value.trim(), photo: el.photo.value.trim(),
      price: parseInt(el.price.value, 10) || 0, stock: parseInt(el.stock.value, 10) || 0, active: el.active.checked,
    };
    if (!product.name) { toast('Donne un nom au produit.'); return; }
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    try {
      const res = await call('saveProduct', { product });
      f.classList.remove('dirty');
      data.products = res.products;
      if (!productsDirty()) renderProducts();
      toast('Produit enregistré ✓ Le site est à jour.');
    } catch (err) { toast(err.message); }
    finally { btn.disabled = false; }
  });

  /* ---------- Rendez-vous ---------- */
  $('#showPast').addEventListener('change', renderBookings);
  function renderBookings() {
    const today = Core.now().date, in7 = Core.addDays(today, 7);
    const all = data.bookings.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const week = all.filter((b) => b.date >= today && b.date < in7);
    $('#stToday').textContent = all.filter((b) => b.date === today).length;
    $('#stWeek').textContent = week.length;
    $('#stCa').textContent = Core.money(week.reduce((s, b) => s + (b.price || 0), 0));

    const list = $('#showPast').checked ? all.slice().reverse() : all.filter((b) => b.date >= today);
    if (!list.length) { $('#bookingList').innerHTML = '<div class="card empty">Aucun rendez-vous pour le moment ✨</div>'; return; }
    const groups = {};
    list.forEach((b) => (groups[b.date] = groups[b.date] || []).push(b));
    $('#bookingList').innerHTML = Object.keys(groups).map((date) => `
      <div class="day-group">
        <h3>${date === today ? 'Aujourd’hui — ' : ''}${longDate(date)}</h3>
        ${groups[date].map((b) => {
          const end = Core.fromMin(Core.toMin(b.time) + b.duration);
          const tel = String(b.phone).replace(/[^\d+]/g, '');
          const wa = tel.startsWith('+') ? tel.slice(1) : CONFIG.countryCode + tel; // Bénin : 01… → 22901…
          return `<div class="card bk">
            <div class="time">${Core.fmtTime(b.time)}<small>→ ${Core.fmtTime(end)}</small></div>
            <div>
              <div class="who">${esc(b.name)}${b.source === 'téléphone' ? '<span class="tag">ajouté par toi</span>' : '<span class="tag">site</span>'}</div>
              <div class="svc">${esc(b.serviceName)} · ${b.price ? Core.money(b.price) : 'prix selon modèle'}</div>
              <div class="info">
                <a href="tel:${esc(tel)}">${esc(b.phone)}</a>
                <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>
                ${b.place === 'domicile' || (!b.place && b.address) ? `<span>🛵 Chez elle${b.address ? ` : <a href="https://maps.google.com/?q=${encodeURIComponent(b.address)}" target="_blank" rel="noopener">${esc(b.address)}</a>` : ''}</span>` : '<span>🏠 Chez toi</span>'}
              </div>
              ${b.note ? `<div class="note">${esc(b.note)}</div>` : ''}
            </div>
            <button class="btn btn-danger btn-sm" data-cancel="${esc(b.id)}">Annuler</button>
          </div>`;
        }).join('')}
      </div>`).join('');
  }
  $('#bookingList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cancel]'); if (!b) return;
    const bk = data.bookings.find((x) => x.id === b.dataset.cancel);
    if (!confirm(`Annuler le rendez-vous de ${bk ? bk.name : 'cette cliente'} ? Le créneau redeviendra disponible sur le site.`)) return;
    try { await call('cancel', { id: b.dataset.cancel }); toast('Rendez-vous annulé, créneau libéré.'); await reload(); }
    catch (err) { toast(err.message); }
  });

  /* ---------- Semaine type ---------- */
  function renderWeek() {
    $('#weekTable').innerHTML = `<tr><th></th>${CONFIG.periods.map((p) => `<th>${p.label}<br /><span style="text-transform:none;letter-spacing:0">${Core.fmtTime(p.start)}–${Core.fmtTime(p.end)}</span></th>`).join('')}</tr>` +
      ORDER.map((d) => `<tr><td>${DAYS[d]}</td>${CONFIG.periods.map((p) =>
        `<td><button type="button" class="tog${draft.weekly[d][p.id] ? ' on' : ''}" data-day="${d}" data-p="${p.id}">${draft.weekly[d][p.id] ? 'Ouvert' : 'Fermé'}</button></td>`).join('')}</tr>`).join('');
  }
  $('#weekTable').addEventListener('click', (e) => {
    const b = e.target.closest('.tog'); if (!b) return;
    const w = draft.weekly[b.dataset.day];
    w[b.dataset.p] = !w[b.dataset.p];
    markDirty(); renderWeek(); renderCal(); renderEditor();
  });

  /* ---------- Calendrier des exceptions ---------- */
  const today = Core.now().date;
  let calMonth = today.slice(0, 7); // "YYYY-MM"
  let selDay = null;
  const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  $('#calPrev').addEventListener('click', () => { if (calMonth > today.slice(0, 7)) { calMonth = shiftMonth(calMonth, -1); renderCal(); } });
  $('#calNext').addEventListener('click', () => { calMonth = shiftMonth(calMonth, 1); renderCal(); });

  function renderCal() {
    $('#calTitle').textContent = fmt(calMonth + '-01', { month: 'long', year: 'numeric' });
    const first = calMonth + '-01';
    const offset = (Core.weekday(first) + 6) % 7; // lundi en premier
    let html = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<div class="wd">${d}</div>`).join('');
    for (let i = 0; i < offset; i++) html += '<div></div>';
    for (let date = first; date.slice(0, 7) === calMonth; date = Core.addDays(date, 1)) {
      const open = Core.openPeriods(draft, date);
      const n = data.bookings.filter((b) => b.date === date).length;
      const past = date < today;
      html += `<button type="button" class="cd${draft.exceptions[date] ? ' ex' : ''}${date === selDay ? ' sel' : ''}" data-date="${date}" ${past ? 'disabled' : ''}>
        <span>${Number(date.slice(8))}</span>
        <span class="bars">${CONFIG.periods.map((p) => `<i class="${open[p.id] ? 'on' : ''}"></i>`).join('')}</span>
        ${n ? `<span class="cnt">${n} rdv</span>` : ''}
      </button>`;
    }
    $('#cal').innerHTML = html;
  }
  $('#cal').addEventListener('click', (e) => {
    const b = e.target.closest('.cd'); if (!b || b.disabled) return;
    selDay = b.dataset.date; renderCal(); renderEditor();
    if (innerWidth < 960) $('#editor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  function renderEditor() {
    const ed = $('#editor');
    if (!selDay) { ed.hidden = true; return; }
    ed.hidden = false;
    const open = Core.openPeriods(draft, selDay);
    const isEx = !!draft.exceptions[selDay];
    const bks = data.bookings.filter((b) => b.date === selDay);
    ed.innerHTML = `
      <h4>${longDate(selDay)}</h4>
      <div class="row">${CONFIG.periods.map((p) => `<button type="button" class="tog${open[p.id] ? ' on' : ''}" data-ep="${p.id}">${SHORT[p.id]}</button>`).join('')}</div>
      <div class="actions">
        <button type="button" class="btn btn-soft btn-sm" data-act="close">Fermer toute la journée</button>
        ${isEx ? '<button type="button" class="btn btn-ghost btn-sm" data-act="reset">Revenir à la semaine type</button>' : ''}
      </div>
      <p class="hint" style="margin:12px 0 0">${isEx ? 'Ce jour suit un réglage particulier.' : 'Ce jour suit la semaine type.'}
      ${bks.length ? `<br /><strong style="color:var(--berry)">${bks.length} rendez-vous ce jour-là</strong> (fermer une plage n’annule pas les rdv déjà pris).` : ''}</p>`;
  }
  $('#editor').addEventListener('click', (e) => {
    const t = e.target.closest('[data-ep]'), a = e.target.closest('[data-act]');
    if (!t && !a) return;
    if (t) {
      const cur = Core.openPeriods(draft, selDay);
      cur[t.dataset.ep] = !cur[t.dataset.ep];
      draft.exceptions[selDay] = cur;
    } else if (a.dataset.act === 'close') {
      draft.exceptions[selDay] = Object.fromEntries(CONFIG.periods.map((p) => [p.id, false]));
    } else if (a.dataset.act === 'reset') {
      delete draft.exceptions[selDay];
    }
    // si l'exception est identique à la semaine type, on la retire
    const ex = draft.exceptions[selDay];
    if (ex) { const w = draft.weekly[Core.weekday(selDay)]; if (CONFIG.periods.every((p) => !!w[p.id] === !!ex[p.id])) delete draft.exceptions[selDay]; }
    markDirty(); renderCal(); renderEditor();
  });

  function markDirty() { dirty = JSON.stringify(Core.sanitizeSchedule(draft)) !== JSON.stringify(Core.sanitizeSchedule(data.schedule)); updateSaveBar(); }
  function updateSaveBar() { $('#saveBar').classList.toggle('show', dirty); }
  $('#saveBtn').addEventListener('click', async () => {
    const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'Enregistrement…';
    try {
      // on nettoie les exceptions passées
      Object.keys(draft.exceptions).forEach((d) => { if (d < Core.now().date) delete draft.exceptions[d]; });
      const res = await call('saveSchedule', { schedule: draft });
      data.schedule = res.schedule; draft = JSON.parse(JSON.stringify(res.schedule)); dirty = false;
      toast('Disponibilités enregistrées ✓ Le site est à jour.');
      renderAll();
    } catch (err) { toast(err.message); }
    finally { btn.disabled = false; btn.textContent = 'Enregistrer'; }
  });
  addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Ajouter un rdv ---------- */
  $('#aSvc').innerHTML = Core.bookable().map((s) => `<option value="${s.id}">${esc(s.name)} — ${s.duration} min · ${esc(Core.priceText(s))}</option>`).join('');
  $('#aDate').min = today; $('#aDate').value = today;
  function fillTimes() {
    const date = $('#aDate').value, s = Core.getService($('#aSvc').value);
    const sel = $('#aTime');
    if (!date || !s || !data.schedule) { sel.innerHTML = '<option value="">Choisir une date</option>'; return; }
    const periods = Core.daySlots(data.schedule, data.bookings, date, s.duration, { admin: true });
    const opts = periods.map((p) => `<optgroup label="${p.label}${p.open ? '' : ' (fermé sur le site)'}">${p.slots.map((x) =>
      `<option value="${x.time}" ${x.available ? '' : 'disabled'}>${Core.fmtTime(x.time)}${x.available ? '' : ' — déjà pris'}</option>`).join('')}</optgroup>`).join('');
    sel.innerHTML = '<option value="">Choisir l’heure</option>' + opts;
  }
  $('#aPhone').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); });
  $('#aSvc').addEventListener('change', fillTimes);
  $('#aDate').addEventListener('change', fillTimes);
  $('#addForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#addError').textContent = '';
    const booking = {
      serviceId: $('#aSvc').value, date: $('#aDate').value, time: $('#aTime').value,
      place: $('#aPlace').value, name: $('#aName').value.trim(), phone: $('#aPhone').value.trim(), address: $('#aPlace').value === 'domicile' ? $('#aAddress').value.trim() : '', note: $('#aNote').value.trim(),
    };
    if (!booking.time) { $('#addError').textContent = 'Choisis une heure.'; return; }
    try {
      await call('add', { booking });
      toast('Rendez-vous ajouté ✓ Le créneau est bloqué sur le site.');
      ['#aName', '#aAddress', '#aNote'].forEach((s) => ($(s).value = '')); $('#aPhone').value = '01';
      await reload();
    } catch (err) { $('#addError').textContent = err.message; }
  });

  setInterval(() => { if (pw && !$('#app').hidden) reload().catch(() => {}); }, 60000);
})();

// Œil pour afficher / cacher le mot de passe
(() => {
  const eye = document.getElementById('pwEye'), pw = document.getElementById('pw');
  if (!eye || !pw) return;
  eye.addEventListener('click', () => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    eye.classList.toggle('on', show);
    eye.setAttribute('aria-label', show ? 'Cacher le mot de passe' : 'Afficher le mot de passe');
    pw.focus();
  });
})();
