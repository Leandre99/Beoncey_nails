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
  let data = { schedule: null, bookings: [] };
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
    data.bookings = res.bookings;
    if (!dirty) { data.schedule = res.schedule; draft = JSON.parse(JSON.stringify(res.schedule)); }
    renderAll();
  }

  /* ---------- Onglets ---------- */
  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
    $$('.pane').forEach((p) => (p.hidden = p.id !== 'pane-' + t.dataset.tab));
  }));

  function renderAll() { renderBookings(); renderWeek(); renderCal(); renderEditor(); updateSaveBar(); fillTimes(); }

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
              <div class="svc">${esc(b.serviceName)} · ${Core.money(b.price || 0)}</div>
              <div class="info">
                <a href="tel:${esc(tel)}">${esc(b.phone)}</a>
                <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>
                ${b.address ? `<a href="https://maps.google.com/?q=${encodeURIComponent(b.address)}" target="_blank" rel="noopener">${esc(b.address)}</a>` : ''}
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
  $('#aSvc').innerHTML = CONFIG.services.map((s) => `<option value="${s.id}">${esc(s.name)} — ${s.duration} min · ${Core.money(s.price)}</option>`).join('');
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
      name: $('#aName').value.trim(), phone: $('#aPhone').value.trim(), address: $('#aAddress').value.trim(), note: $('#aNote').value.trim(),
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
