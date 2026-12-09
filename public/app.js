let S = null;
let tab = 'today';
let cal = { y: new Date().getFullYear(), m: new Date().getMonth() };
let foodDate = null;
let testKind = 'bike';
let actFilter = 'all';
let raceCat = 'all';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SPORT = { bike: 'Bisiklet', run: 'Koşu', swim: 'Yüzme' };
const RACE_SPORT = { tri: 'Triatlon', bike: 'Bisiklet', run: 'Koşu' };
const RACE_DIST = {
  tri: ['Sprint', 'Olimpik', '70.3', 'Ironman'],
  bike: ['50 km', '100 km', '150 km', '200 km'],
  run: ['5K', '10K', 'Yarı maraton', 'Maraton'],
};
const distanceOptions = (sport) => (RACE_DIST[sport] || RACE_DIST.tri).map((d) => `<option>${d}</option>`).join('');
const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const RACE_CAT = { road: 'Yol', trail: 'Trail', ultra: 'Ultra', bike: 'Bisiklet' };
const EQ_TYPES = { bike: 'Bisiklet', run: 'Koşu', swim: 'Yüzme', gear: 'Giyim', other: 'Diğer' };
const EQ_STATUS = {
  have: ['good', 'Var'],
  need: ['warn', 'Yok'],
  want: ['bike', 'Almak istiyorum'],
};

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.style.borderColor = bad ? 'var(--danger)' : 'var(--line)';
  t.classList.remove('hidden');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.add('hidden'), 3200);
}

const fmtDur = (min) => (min >= 60 ? `${Math.floor(min / 60)}s ${Math.round(min % 60)}dk` : `${Math.round(min)}dk`);
const fmtPace = (sec, unit = 'km') => {
  if (!Number.isFinite(sec)) return '-';
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}/${unit}`;
};
const parsePace = (v) => {
  const m = String(v).match(/^(\d+):(\d{1,2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => {
  const d = new Date(s + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

function allSessions() {
  return (S.plan?.weeks || []).flatMap((w) => w.sessions.map((s) => ({ ...s, weekIndex: w.index, phase: w.phase })));
}
function sessionsOn(date) {
  return allSessions().filter((s) => s.date === date);
}
function raceOn(date) {
  return (S.races || []).find((r) => r.date === date);
}
function activitiesOn(date) {
  return (S.activities || []).filter((a) => a.date === date);
}
function weekOf(date) {
  return (S.plan?.weeks || []).find((w) => date >= w.monday && date <= addDays(w.monday, 6));
}
function currentWeekIndex() {
  const i = (S.plan?.weeks || []).findIndex((w) => w.monday === mondayOf(S.today));
  return i >= 0 ? i : 0;
}

// Strava'nin baslangic tarihinden planin sonuna kadar haftalik plan/gercek.
function volumeRows() {
  const since = S.settings.strava?.sinceDate || '2026-08-01';
  const planStart = S.plan?.weeks?.[0]?.monday;
  const planEnd = S.plan?.weeks?.at(-1)?.monday;
  const first = mondayOf(planStart && planStart < since ? planStart : since);
  const last = planEnd && planEnd > mondayOf(S.today) ? planEnd : mondayOf(S.today);
  const byWeek = new Map((S.plan?.weeks || []).map((w) => [w.monday, w]));
  const acts = S.activities || [];
  const rows = [];
  for (let m = first; m <= last; m = addDays(m, 7)) {
    const w = byWeek.get(m);
    const end = addDays(m, 6);
    const actual = acts
      .filter((a) => a.date >= m && a.date <= end)
      .reduce((s, a) => s + (a.movingSec || 0), 0);
    rows.push({ monday: m, planned: w?.minutes || 0, actual: Math.round(actual / 60), tss: w?.tss || 0 });
  }
  return rows;
}

// ---------- Kabuk ----------

function renderHead() {
  const w = weekOf(S.today);
  const doneMin = S.thisWeek?.minutes || 0;
  const plannedMin = w?.minutes || 0;
  const ra = S.nextRace;
  $('#headStats').innerHTML = `
    <div class="stat"><b>${ra ? ra.days + ' gün' : '—'}</b><span>${ra ? esc(ra.name).slice(0, 22) : 'yarış yok'}</span></div>
    <div class="stat"><b>${Math.round(doneMin / 60 * 10) / 10} / ${Math.round(plannedMin / 60 * 10) / 10}s</b><span>bu hafta</span></div>
    <div class="stat"><b>${S.settings.athlete.ftp} W</b><span>FTP</span></div>`;
}

function mondayOf(date) {
  const d = new Date(date + 'T12:00:00Z');
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (dow - 1));
  return iso(d);
}

function render() {
  renderHead();
  const v = $('#view');
  if (tab === 'today') v.innerHTML = viewToday();
  if (tab === 'calendar') v.innerHTML = viewCalendar();
  if (tab === 'plan') v.innerHTML = viewPlan();
  if (tab === 'races') v.innerHTML = viewRaces();
  if (tab === 'food') v.innerHTML = viewFood();
  if (tab === 'progress') v.innerHTML = viewProgress();
  if (tab === 'profile') v.innerHTML = viewProfile();
  if (tab === 'progress') renderTestFields(testKind);
}

// ---------- Bugun ----------

const SLEEP_LABELS = { 1: 'Kötü', 2: 'Az', 3: 'Orta', 4: 'İyi', 5: 'Çok iyi' };

function nextFreeDay(sport, from) {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(from, i);
    if (!sessionsOn(d).some((s) => s.sport === sport && !s.skipped)) return d;
  }
  return addDays(from, 1);
}

function todaySession(s) {
  const future = nextFreeDay(s.sport, s.date);
  return `<div class="today-session">
    ${sessionCard(s)}
    <div class="sess-actions">
      <button class="btn small ${s.done ? '' : 'ghost'}" data-done="${esc(s.id)}" ${s.done ? 'data-undo="1"' : ''}>${s.done ? 'Yapıldı ✓' : 'Yaptım'}</button>
      <button class="btn ghost small" data-move="${esc(s.id)}" data-to="${future}">${future === addDays(s.date, 1) ? 'Yarına taşı' : 'Boş güne taşı'}</button>
      ${s.skipped
        ? `<button class="btn ghost small" data-skip="${esc(s.id)}" data-undo="1">Atlamayı geri al</button>`
        : `<button class="btn ghost small" data-skip="${esc(s.id)}">Atla</button>`}
      ${s.skipped ? '<span class="badge warn">atlandı</span>' : ''}
    </div>
  </div>`;
}

function checkinCard() {
  const d = S.today;
  const ci = (S.checkins || {})[d] || {};
  const days = Object.keys(S.checkins || {}).filter((x) => x <= d).sort().slice(-7);
  const sleepAvg = days.length ? days.reduce((s, x) => s + (S.checkins[x].sleep || 0), 0) / days.length : 0;
  const option = (v, cur) => `<option value="${v}" ${Number(cur) === v ? 'selected' : ''}>${SLEEP_LABELS[v]}</option>`;
  const hint = ci.sleep && ci.sleep <= 2
    ? 'Uyku düşük. Bugünkü kalite antrenmanını kolay sür veya yarına taşı.'
    : sleepAvg ? `Son 7 gün uyku ortalaması: ${sleepAvg.toFixed(1)}/5.` : 'Her sabah 10 saniyede doldur.';
  return `<div class="card">
    <div class="spread"><h3>Günlük kontrol</h3><span class="muted" style="font-size:12px">${days.length} gün kayıtlı</span></div>
    <form id="checkinForm">
      <div class="field-grid" style="margin-top:12px">
        <div class="field"><label for="ciSleep">Uyku</label><select id="ciSleep" name="sleep">${[1, 2, 3, 4, 5].map((v) => option(v, ci.sleep || 3)).join('')}</select></div>
        <div class="field"><label for="ciMood">Motivasyon</label><select id="ciMood" name="mood">${[1, 2, 3, 4, 5].map((v) => option(v, ci.mood || 3)).join('')}</select></div>
        <div class="field"><label for="ciRpe">RPE (0–10)</label><input id="ciRpe" name="rpe" type="number" min="0" max="10" value="${ci.rpe ?? ''}" placeholder="—"></div>
      </div>
      <div class="field"><label for="ciNote">Not</label><input id="ciNote" name="note" maxlength="200" value="${esc(ci.note || '')}" placeholder="Bacak ağrısı, iş stresi…"></div>
      <button class="btn small" type="submit">${ci.sleep ? 'Güncelle' : 'Kaydet'}</button>
    </form>
    <p class="muted" style="font-size:12px;margin-top:10px">${esc(hint)}</p>
  </div>`;
}

function strengthCard() {
  const r = S.strength;
  if (!r) {
    return `<div class="card"><h3>Kuvvet</h3><p class="muted" style="font-size:12.5px;margin-top:6px">Bugün dinlenme. Kuvvet günleri pazartesi, çarşamba ve cumartesi.</p></div>`;
  }
  return `<div class="card">
    <div class="spread"><h3>${esc(r.name)}</h3><span class="muted" style="font-size:12px">${r.minutes} dk</span></div>
    <ul class="routine" style="margin-top:10px">
      ${r.exercises.map((e) => `<li><span>${esc(e.name)}</span><b>${esc(e.dose)}</b></li>`).join('')}
    </ul>
  </div>`;
}

function viewToday() {
  if (!S.plan) return emptyPlan();
  const d = S.today;
  const sess = sessionsOn(d);
  const w = weekOf(d);
  const ra = S.nextRace;
  const name = (S.settings.athlete.name || '').trim().split(/\s+/)[0];
  const weekSess = w ? w.sessions : [];
  const doneMin = weekSess.filter((s) => s.done).reduce((x, s) => x + s.minutes, 0);
  const plannedMin = weekSess.filter((s) => !s.skipped).reduce((x, s) => x + s.minutes, 0);
  const missed = weekSess.filter((s) => s.date < d && !s.done && !s.skipped);
  const dateText = new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

  return `<div class="today-head">
    <div>
      <p class="muted today-date">${dateText}</p>
      <h2>${name ? esc(name) + ', ' : ''}bugün ne var?</h2>
      <p class="muted" style="font-size:13px">${w ? `Blok ${w.block} · ${w.weekInBlock}. hafta · <span class="phase ${w.recovery ? 'recovery' : w.phase}">${w.recovery ? 'toparlanma' : w.phase}</span>` : ''}${ra ? ` · ${esc(ra.name)} için ${ra.days} gün` : ''}</p>
    </div>
    <div class="today-stats">
      <div class="stat"><b>${Math.round(doneMin / 60 * 10) / 10} / ${Math.round(plannedMin / 60 * 10) / 10}s</b><span>bu hafta</span></div>
      <div class="stat"><b>${weekSess.filter((s) => s.done).length}/${weekSess.filter((s) => !s.skipped).length}</b><span>antrenman</span></div>
    </div>
  </div>
  <div class="today-grid">
    <div>
      ${sess.length ? sess.map(todaySession).join('') : `<div class="card rest-card"><h3>Bugün antrenman yok</h3><p class="muted" style="font-size:13px;margin-top:6px">Dinlen veya 20 dakika yürü. Bir sonraki antrenman: ${nextSessionText(d)}.</p></div>`}
      ${missed.length ? `<div class="card missed-card">
        <h3>Bu hafta atlananlar</h3>
        <p class="muted" style="font-size:12.5px;margin:4px 0 10px">Kaçırdığın antrenmanı bugüne al veya atla.</p>
        ${missed.map((s) => `<div class="missed-row">
          <div><b>${esc(s.title)}</b><div class="muted" style="font-size:12px">${new Date(s.date + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} · ${fmtDur(s.minutes)}</div></div>
          <div class="row">
            <button class="btn ghost small" data-move="${esc(s.id)}" data-to="${d}">Bugüne al</button>
            <button class="btn ghost small" data-skip="${esc(s.id)}">Atla</button>
          </div>
        </div>`).join('')}
      </div>` : ''}
    </div>
    <aside class="today-side">
      ${checkinCard()}
      ${strengthCard()}
    </aside>
  </div>`;
}

function nextSessionText(from) {
  const next = allSessions().filter((s) => s.date > from && !s.skipped).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return 'plan sonu';
  const day = new Date(next.date + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'long' });
  return `${day}, ${esc(next.title)}`;
}

// ---------- Takvim ----------

function viewCalendar() {
  if (!S.plan) return emptyPlan();
  const first = new Date(Date.UTC(cal.y, cal.m, 1, 12));
  const startDow = (first.getUTCDay() || 7) - 1;
  const start = addDays(iso(first), -startDow);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const monthName = first.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const day = (d) => {
    const sess = sessionsOn(d);
    const acts = activitiesOn(d);
    const race = raceOn(d);
    const out = d.slice(0, 7) !== `${cal.y}-${String(cal.m + 1).padStart(2, '0')}`;
    const short = (t) => esc(t.replace(/^(Bisiklet|Koşu|Yüzme) - /, ''));
    const items = [
      ...sess.map((s) => `<div class="chip ${s.sport} ${s.done ? 'done' : ''}">${short(s.title)}</div>`),
      ...acts.map((a) => `<div class="chip act ${a.sport}" data-act="${a.id}" title="${esc(a.name)}">✓ ${short(a.name)}</div>`),
    ];
    const shown = items.slice(0, 3).join('');
    const rest = items.length - 3;
    return `<div class="cal-day ${out ? 'out' : ''} ${d === S.today ? 'today' : ''}" data-date="${d}">
      <div class="num"><span>${Number(d.slice(8))}</span>${race ? `<span class="race-dot">◆ ${esc(race.priority)}</span>` : ''}</div>
      ${shown}
      ${rest > 0 ? `<div class="chip more">+${rest}</div>` : ''}
    </div>`;
  };

  const w = weekOf(S.today);
  return `
    <div class="cal-head">
      <h2>${monthName}</h2>
      <div class="row">
        <button class="btn ghost small" id="calPrev">‹</button>
        <button class="btn ghost small" id="calToday">Bugün</button>
        <button class="btn ghost small" id="calNext">›</button>
      </div>
    </div>
    ${w ? `<p class="muted" style="margin-bottom:14px">Bu hafta: <b class="phase ${w.phase}">${w.phase}</b> · Blok ${w.block} · ${w.weekInBlock}. hafta · ${w.targetHours}s plan · ${w.tss} TSS</p>` : ''}
    <div class="cal-grid">
      ${DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('')}
      ${cells.map(day).join('')}
    </div>`;
}

function emptyPlan() {
  return `<div class="card"><h2>Henüz plan yok</h2>
    <p class="muted" style="margin:8px 0 16px">Ayarları kontrol et, sonra planı oluştur.</p>
    <button class="btn" id="genPlan">Planı oluştur</button></div>`;
}

function activityCard(a) {
  const meta = [
    fmtDur(a.movingSec / 60),
    a.distanceM ? (a.distanceM / 1000).toFixed(1) + ' km' : null,
    a.npWatts ? 'NP ' + Math.round(a.npWatts) + ' W' : null,
    a.avgHr ? Math.round(a.avgHr) + ' bpm' : null,
  ].filter(Boolean).join(' · ');
  return `<div class="sess ${a.sport}" data-act="${a.id}" style="cursor:pointer">
    <div class="sess-head">
      <div class="bar"></div>
      <div style="flex:1">
        <div class="row" style="gap:8px"><h3>${esc(a.name)}</h3><span class="badge ${a.sport}">${SPORT[a.sport] || a.sport}</span></div>
        <div class="meta">${meta}</div>
      </div>
    </div>
  </div>`;
}

function openDay(date) {
  const sess = sessionsOn(date);
  const acts = activitiesOn(date);
  const race = raceOn(date);
  const w = weekOf(date);
  const body = `
    <h2 style="margin-bottom:4px">${new Date(date + 'T12:00:00Z').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    <p class="muted" style="margin-bottom:16px">${w ? `Blok ${w.block} · ${w.weekInBlock}. hafta · <span class="phase ${w.phase}">${w.phase}</span>` : ''}</p>
    ${race ? `<div class="card" style="margin-bottom:12px"><b>◆ ${esc(race.name)}</b><p class="muted">${RACE_SPORT[race.sport] || 'Triatlon'} · ${esc(race.distance)} · ${race.priority} yarış</p></div>` : ''}
    ${sess.length ? sess.map(sessionCard).join('') : (acts.length ? '' : '<p class="muted">Bu gün antrenman yok. Dinlen.</p>')}
    ${acts.length ? `<h3 style="margin:18px 0 8px">Yapılan</h3>${acts.map(activityCard).join('')}` : ''}
    ${sess.some((s) => s.sport === 'bike') && w ? `<div class="row" style="margin-top:16px"><button class="btn" id="exportWeek">Bu haftayı Zwift\'e yaz</button><span class="muted" style="font-size:12px">Zwift açıksa yeniden başlat.</span></div>` : ''}`;
  $('#modalBody').innerHTML = body;
  $('#modal').classList.remove('hidden');
  const btn = $('#exportWeek');
  if (btn) btn.onclick = () => exportWeek(w.index);
}

// Antrenman profili: genislik sure, yukseklik yogunluk. Adim detayi altta.
function profile(s) {
  const steps = (s.steps || []).filter((x) => x.minutes > 0);
  const bars = steps.map((st) => {
    const lvl = (st.low + st.high) / 2;
    const h = Math.max(6, Math.min(100, (lvl / 1.25) * 100));
    return `<i class="${lvl < 0.75 ? 'easy' : ''}" style="flex:${Math.max(1, st.minutes)};height:${h}%" title="${esc(st.name)} · ${st.minutes} dk"></i>`;
  }).join('');
  return `<div class="profile ${s.sport}">${bars}</div>`;
}

function sessionCard(s) {
  const rows = s.steps.map((st, i) => {
    const hard = !st.ramp && (st.kind === 'ftp' ? st.high >= 0.88 : st.low >= 0.95);
    return `<tr class="${hard ? 'hi' : ''}">
      <td>${i + 1}</td>
      <td>${esc(st.name)}</td>
      <td class="right">${fmtDur(st.minutes)}</td>
      <td class="target">${esc(st.target)}</td>
    </tr>`;
  }).join('');
  return `<div class="sess ${s.sport}">
    <div class="sess-head">
      <div class="bar"></div>
      <div style="flex:1">
        <div class="row" style="gap:8px"><h3>${esc(s.title)}</h3>
          ${s.done ? `<span class="badge">${s.actual ? "Strava'da var ✓" : 'Yapıldı ✓'}</span>` : ''}
          ${s.actual?.avgWatts ? `<span class="badge">${Math.round(s.actual.avgWatts)} W ort.</span>` : ''}
        </div>
        <div class="meta">${fmtDur(s.minutes)} · ${s.tss} TSS · <span class="badge ${s.sport}">${SPORT[s.sport]}</span></div>
        ${s.note ? `<div class="meta" style="margin-top:6px;color:var(--accent)">${esc(s.note)}</div>` : ''}
        <div style="margin-top:10px">${profile(s)}</div>
        <table class="steps">${rows}</table>
      </div>
    </div>
  </div>`;
}

async function exportWeek(index) {
  try {
    const r = await api('/api/zwift/export', { method: 'POST', body: JSON.stringify({ from: index, to: index }) });
    toast(`${r.count} bisiklet antrenmanı yazıldı → ${r.dir}`);
  } catch (e) {
    toast(e.message, true);
  }
}

// ---------- Plan ----------

function viewPlan() {
  if (!S.plan) return emptyPlan();
  const weeks = S.plan.weeks.map((w) => `
    <div class="week">
      <div class="week-meta">
        <b>${w.weekInBlock}. hafta · Blok ${w.block}</b>
        <span>${new Date(w.monday + 'T12:00:00Z').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} · ${w.targetHours}s · ${w.tss} TSS</span>
        <span><span class="phase ${w.recovery ? 'recovery' : w.phase}">${w.recovery ? 'toparlanma' : w.phase}</span></span>
        ${w.race ? `<span class="week-race">◆ ${esc(w.race.name)} · ${w.race.priority} yarış haftası${w.race.priority === 'C' ? '' : ', hacim hafifledi'}</span>` : ''}
      </div>
      <div class="week-sessions">
        ${w.sessions.map((s) => `<div class="mini ${s.sport}" title="${fmtDur(s.minutes)} · ${s.tss} TSS">${esc(s.title.replace(/^(Bisiklet|Koşu|Yüzme) - /, ''))} · ${Math.round(s.minutes)}dk</div>`).join('')}
      </div>
    </div>`).join('');
  return `<div class="card">
    <div class="spread" style="margin-bottom:8px">
      <h2>${S.settings.planWeeks} haftalık plan</h2>
      <div class="row">
        <button class="btn ghost small" id="genPlan">Yeniden oluştur</button>
        <button class="btn small" id="exportNext4">Önümüzdeki 4 haftayı Zwift'e yaz</button>
      </div>
    </div>
    <p class="muted" style="margin-bottom:12px">3 yükleme haftası + 1 toparlanma haftası. Yüklemede hacim %7 artar ve interval gücü bir kademe çıkar. Toparlanmada güç aynı kalır, hacim %40 düşer.</p>
    ${weeks}
  </div>`;
}

// ---------- Yarışlar ----------

function viewRaces() {
  const rows = (S.races || []).map((r) => {
    const days = Math.round((new Date(r.date + 'T12:00:00Z') - new Date(S.today + 'T12:00:00Z')) / 86400000);
    return `<tr>
      <td><b>${esc(r.name)}</b> <span class="badge">${RACE_SPORT[r.sport] || 'Triatlon'}</span><div class="muted" style="font-size:12px">${esc(r.notes)}</div></td>
      <td class="nowrap">${r.date}</td>
      <td><span class="badge ${r.priority === 'A' ? 'warn' : ''}">${r.priority}</span></td>
      <td class="nowrap">${esc(r.distance)}</td>
      <td class="right nowrap">${days >= 0 ? days + ' gün' : 'geçti'}</td>
      <td class="right"><button class="btn ghost small" data-fuel="${r.id}">Beslenme</button> <button class="btn ghost small" data-del="${r.id}">Sil</button></td>
    </tr>`;
  }).join('');

  return `<div class="grid2">
    <div class="card">
      <h2 style="margin-bottom:6px">Yarış ekle</h2>
      <p class="muted" style="font-size:12.5px;margin-bottom:14px">Yarışı eklediğin hafta hafifler: A yarışında hacim %45'e, B yarışında %62'ye düşer. Yarış günü antrenmansız kalır.</p>
      <form id="raceForm">
        <div class="field"><label>Ad</label><input name="name" required placeholder="Örn. Istanbul Triatlon"></div>
        <div class="field"><label>Tarih</label><input type="date" name="date" required></div>
        <div class="field-grid">
          <div class="field"><label>Spor</label>
            <select name="sport" id="raceSport">
              <option value="tri">Triatlon</option>
              <option value="bike">Bisiklet (gran fondo)</option>
              <option value="run">Koşu</option>
            </select>
          </div>
          <div class="field"><label>Mesafe</label>
            <select name="distance" id="raceDistance">${distanceOptions('tri')}</select>
          </div>
        </div>
        <div class="field-grid">
          <div class="field"><label>Öncelik</label>
            <select name="priority"><option value="A">A - ana yarış</option><option value="B">B - hazırlık</option><option value="C">C - antrenman</option></select>
          </div>
          <div class="field"><label>Not</label><input name="notes" placeholder="Opsiyonel"></div>
        </div>
        <button class="btn" type="submit">Ekle</button>
      </form>
    </div>
    <div class="card">
      <h2 style="margin-bottom:8px">Takvim</h2>
      ${rows ? `<div class="table-wrap"><table class="data"><thead><tr><th>Yarış</th><th>Tarih</th><th>Tip</th><th>Mesafe</th><th class="right">Kalan</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Henüz yarış yok. A yarışı ekle; plan ona göre kurulur.</p>'}
    </div>
  </div>
  ${raceCalendarCard()}`;
}

function raceCalendarCard() {
  const cats = [['all', 'Tümü'], ['road', 'Yol'], ['trail', 'Trail'], ['ultra', 'Ultra'], ['bike', 'Bisiklet']];
  const list = (S.raceCalendar || []).filter((r) => raceCat === 'all' || r.cat === raceCat);
  let month = '';
  const rows = [];
  for (const r of list) {
    const m = r.date.slice(0, 7);
    if (m !== month) {
      month = m;
      rows.push(`<tr class="month-row"><td colspan="4">${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</td></tr>`);
    }
    const key = esc(r.date + '|' + r.name);
    const added = (S.races || []).some((x) => x.date === r.date && x.name === r.name);
    rows.push(`<tr>
      <td class="race-day">${Number(r.date.slice(8))}</td>
      <td><b>${esc(r.name)}</b>${r.tbc ? ' <span class="badge">TBC</span>' : ''}
        <div class="muted race-meta">${esc(r.place)} · ${esc(r.dist)}</div></td>
      <td><span class="badge cat-${r.cat}">${RACE_CAT[r.cat] || r.cat}</span></td>
      <td class="right">${added ? '<span class="badge good">eklendi</span>' : `<button class="btn ghost small" data-addrace="${key}" title="Takvime ekle">Ekle</button>`}</td>
    </tr>`);
  }
  return `<div class="card" style="margin-top:14px">
    <h2 style="margin-bottom:4px">2027 Türkiye yarış takvimi</h2>
    <p class="muted" style="font-size:12.5px">Türkiye'de duyurulan yol, trail, ultra ve gran fondo yarışları. Ocak–Aralık 2027.</p>
    <div class="row" style="margin:12px 0">
      ${cats.map(([c, label]) => `<button class="${raceCat === c ? 'btn' : 'btn ghost'} small" data-racecat="${c}">${label}</button>`).join('')}
    </div>
    ${rows.length ? `<div class="table-wrap"><table class="data race-table"><thead><tr><th>Gün</th><th>Yarış</th><th>Tür</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<p class="muted">Bu kategoride yarış yok.</p>'}
    <p class="muted" style="font-size:12px;margin-top:12px">Kaynak: teamrunbo.com · 8 Aralık 2026. TBC = tarih henüz kesinleşmedi. Ağustos 2027 için henüz yarış duyurulmadı. Gran Fondo 2027 takvimi henüz yayımlanmadı; L'Etape tarihleri kesin.</p>
  </div>`;
}

// ---------- Beslenme ----------

function viewFood() {
  const d = foodDate || S.today;
  const day = foodData(d);
  const meals = (day.meals || []).map((m, i) => `<div class="meal"><span>${esc(m.name)} · <span class="muted">${esc(m.time || '')}</span></span>
    <span>${m.kcal} kcal <button data-meal="${i}">×</button></span></div>`).join('');
  return `<div class="row" style="justify-content:space-between;margin-bottom:14px">
      <h2>Beslenme</h2>
      <input type="date" id="foodDate" value="${d}" style="width:auto">
    </div>
    <div class="card">
      <div class="kcal-hero">
        <div class="kcal-box"><b>${day.intake}</b><span>alınan kcal</span></div>
        <div class="kcal-box"><b>${day.burn}</b><span>antrenman yakımı</span></div>
        <div class="kcal-box"><b>${day.target}</b><span>günlük harcama</span></div>
        <div class="kcal-box"><b style="color:${day.net > 0 ? 'var(--accent)' : 'var(--run)'}">${day.net > 0 ? '+' : ''}${day.net}</b><span>net denge</span></div>
      </div>
      <p class="muted" style="margin-top:10px;font-size:12px">Harcama = baz metabolizma ${day.bmr} kcal + günlük hareket + antrenman. Açlık hedefi için net dengeyi -300…-500 aralığında tut.</p>
    </div>
    <div class="grid2" style="margin-top:14px">
      <div class="card">
        <h3 style="margin-bottom:10px">Öğün ekle</h3>
        <form id="mealForm">
          <div class="field"><label>Ne yedin</label><input name="name" required placeholder="Örn. Tavuklu pilav"></div>
          <div class="field-grid">
            <div class="field"><label>Kalori</label><input name="kcal" type="number" min="0" required placeholder="650"></div>
            <div class="field"><label>Saat</label><input name="time" type="time"></div>
          </div>
          <button class="btn" type="submit">Ekle</button>
        </form>
      </div>
      <div class="card">
        <div class="spread" style="margin-bottom:10px"><h3>${d} öğünleri</h3><span class="badge">${day.meals.length}</span></div>
        ${meals || '<p class="muted">Kayıt yok.</p>'}
        <form id="weightForm" style="margin-top:14px" class="row">
          <div style="flex:1"><label>Sabah kilosu (kg)</label><input name="weightKg" type="number" step="0.1" value="${day.weightKg || ''}" placeholder="${S.settings.athlete.weightKg}"></div>
          <button class="btn ghost" type="submit">Kaydet</button>
        </form>
      </div>
    </div>`;
}

function foodData(date) {
  const log = S.logs?.[date] || {};
  const acts = (S.activities || []).filter((a) => a.date === date);
  const burnAct = acts.reduce((s, a) => s + (a.kcal || 0), 0);
  const bmr = Math.round(10 * S.settings.athlete.weightKg + 6.25 * S.settings.athlete.heightCm - 5 * S.settings.athlete.age + (S.settings.athlete.sex === 'f' ? -161 : 5));
  const plannedMin = sessionsOn(date).reduce((s, x) => s + x.minutes, 0);
  const base = Math.round(bmr * Math.min(1.9, 1.32 + (plannedMin / 60) * 0.03));
  const intake = Number(log.kcalIn) || (log.meals || []).reduce((s, m) => s + (Number(m.kcal) || 0), 0);
  return {
    date, bmr, intake,
    burn: burnAct,
    target: base + burnAct,
    net: intake - (base + burnAct),
    meals: log.meals || [],
    weightKg: log.weightKg || null,
  };
}

// ---------- Gelisim ----------

const sumBy = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const h1 = (v) => Math.round(v * 10) / 10;
const dShort = (s) => s.slice(5);
const fmtClock = (sec) => {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

function latestWeight() {
  const logs = Object.entries(S.logs || {}).filter(([, l]) => l.weightKg).sort((a, b) => a[0].localeCompare(b[0]));
  return logs.at(-1)?.[1].weightKg || S.settings.athlete.weightKg;
}

function activitySummary() {
  const acts = S.activities || [];
  const days = new Set(acts.map((a) => a.date));
  let streak = 0;
  for (let d = days.has(S.today) ? S.today : addDays(S.today, -1); days.has(d); d = addDays(d, -1)) streak++;
  const start = addDays(S.today, -27);
  const planned = allSessions().filter((x) => x.date >= start && x.date <= S.today);
  const sessions = allSessions();
  return {
    count: acts.length,
    sec: sumBy(acts, (a) => a.movingSec),
    km: sumBy(acts, (a) => a.distanceM) / 1000,
    kcal: sumBy(acts, (a) => a.kcal),
    streak,
    adherence: planned.length ? Math.round((planned.filter((x) => x.done).length / planned.length) * 100) : null,
    done: sessions.filter((x) => x.done).length,
    sessions: sessions.length,
  };
}

function sparkLine(values, dates, { color, fmt, invert = false }) {
  if (values.length < 2) return '<div class="spark empty">Veri yok</div>';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const lo = min === max ? min - 1 : min;
  const hi = min === max ? max + 1 : max;
  const pts = values.map((v, i) => {
    const x = 3 + (i * 94) / (values.length - 1);
    let t = (v - lo) / (hi - lo);
    if (invert) t = 1 - t;
    return `${x.toFixed(1)},${(4 + (1 - t) * 32).toFixed(1)}`;
  }).join(' ');
  return `<div class="spark">
    <div class="spark-plot">
      <span class="spark-y top">${fmt(invert ? min : max)}</span><span class="spark-y bot">${fmt(invert ? max : min)}</span>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>
    </div>
    <div class="spark-dates"><span>${dShort(dates[0])}</span><span>${dShort(dates.at(-1))}</span></div>
  </div>`;
}

function sparkBars(values, { from, to }) {
  if (!values.some((v) => v > 0)) return '<div class="spark empty">Veri yok</div>';
  const max = Math.max(...values, 1);
  const bw = 100 / values.length;
  const bars = values.map((v, i) => {
    const h = (v / max) * 32;
    return `<rect x="${(i * bw + bw * 0.22).toFixed(2)}" y="${(40 - h).toFixed(2)}" width="${(bw * 0.56).toFixed(2)}" height="${h.toFixed(2)}" fill="var(--bike)"/>`;
  }).join('');
  const labels = values.map((v, i) => `<span class="bar-lab" style="left:${((i + 0.5) * bw).toFixed(2)}%;bottom:calc(${((v / max) * 80).toFixed(2)}% + 2px)">${v >= 0.1 ? h1(v) + 'h' : v ? '<0.1h' : ''}</span>`).join('');
  return `<div class="spark">
    <div class="spark-plot">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none">${bars}</svg>${labels}
    </div>
    <div class="spark-dates"><span>${from}</span><span>${to}</span></div>
  </div>`;
}

const chartTile = (title, sub, chart) => `<div class="chart-tile">
  <h4>${title}</h4><p class="muted chart-sub">${sub}</p>${chart}
</div>`;

function seasonCard() {
  const acts = (S.activities || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(mondayOf(S.today), (i - 7) * 7));
  const volume = weeks.map((m) => sumBy(acts.filter((a) => a.date >= m && a.date <= addDays(m, 6)), (a) => a.movingSec) / 3600);
  const bikes = acts.filter((a) => a.sport === 'bike' && (a.avgWatts || a.npWatts)).slice(-14);
  const hr = acts.filter((a) => a.avgHr).slice(-14);
  const runs = acts.filter((a) => a.sport === 'run' && a.distanceM > 1000 && a.movingSec > 0).slice(-14);
  const since = S.settings.strava?.sinceDate || '2026-08-01';
  const sinceLabel = `${Number(since.slice(8))} ${MONTHS[Number(since.slice(5, 7)) - 1]} ${since.slice(0, 4)}`;
  return `<div class="card" style="margin-top:14px">
    <div class="spread"><h2>Sezon grafiği</h2><span class="badge">Veri: ${sinceLabel}'dan beri</span></div>
    <p class="muted" style="font-size:12px;margin-top:4px">Hacim son 8 hafta, çizgiler son 14 antrenman.</p>
    <div class="chart-grid">
      ${chartTile('Haftalık hacim (saat)', 'Son 8 hafta', sparkBars(volume, { from: dShort(weeks[0]), to: dShort(S.today) }))}
      ${chartTile('Ortalama güç (W)', 'Son 14 bisiklet', sparkLine(bikes.map((a) => a.avgWatts || a.npWatts), bikes.map((a) => a.date), { color: 'var(--bike)', fmt: (v) => Math.round(v) + ' W' }))}
      ${chartTile('Ortalama nabız (bpm)', 'Son 14 antrenman', sparkLine(hr.map((a) => a.avgHr), hr.map((a) => a.date), { color: '#e11d48', fmt: (v) => Math.round(v) }))}
      ${chartTile('Koşu temposu (dk/km)', 'Son 14 koşu', sparkLine(runs.map((a) => a.movingSec / (a.distanceM / 1000)), runs.map((a) => a.date), { color: 'var(--run)', fmt: (v) => fmtPace(v).replace('/km', ''), invert: true }))}
    </div>
  </div>`;
}

function prCard() {
  const a = S.settings.athlete;
  const runs = (S.activities || []).filter((x) => x.sport === 'run' && x.distanceM > 0 && x.movingSec > 0);
  const best = runs.map((x) => ({ x, eq: x.movingSec * Math.pow(10000 / x.distanceM, 1.06) })).sort((u, v) => u.eq - v.eq)[0];
  const est = (m) => (best ? fmtClock(best.x.movingSec * Math.pow(m / best.x.distanceM, 1.06)) : '—');
  const rows = [
    ['FTP', `${a.ftp} W`],
    ['5 km', est(5000)],
    ['10 km', est(10000)],
    ['Yarı maraton', est(21097.5)],
    ['Maraton', est(42195)],
    ['Kilo', `${latestWeight()} kg`],
  ];
  return `<div class="card">
    <h3 class="kicker">Kişisel rekorlar</h3>
    ${rows.map(([k, v]) => `<div class="rank"><span>${k}</span><b>${v}</b></div>`).join('')}
    <p class="muted tiny">${best ? `Riegel tahmini · taban ${h1(best.x.distanceM / 1000)} km · ${fmtPace(best.x.movingSec / (best.x.distanceM / 1000))}` : 'Koşu kaydı yok; süreler tahmin edilemiyor.'}</p>
  </div>`;
}

function goalCard() {
  const s = activitySummary();
  const acts = (S.activities || []).filter((x) => x.date > addDays(S.today, -28) && x.date <= S.today);
  const avg = sumBy(acts, (x) => x.movingSec) / 3600 / 4;
  const target = Number(S.settings.weeklyHoursStart) || 8;
  const pct = Math.min(100, Math.round((avg / target) * 100));
  return `<div class="card">
    <h3 class="kicker">Hedef ilerleme</h3>
    <div class="rank"><span>Haftalık hedef</span><b>${target} sa</b></div>
    <div class="rank"><span>Son 4 hafta ortalaması</span><b>${h1(avg)} sa</b></div>
    <div class="rank"><span>Hedefe kalan</span><b>${h1(Math.max(0, target - avg))} sa</b></div>
    <div class="rank"><span>28 gün uyumu</span><b>${s.adherence === null ? '—' : '%' + s.adherence}</b></div>
    <div class="meter"><i style="width:${pct}%"></i></div>
    <p class="muted tiny">%${pct} · hedefe ulaşma</p>
  </div>`;
}

function keyCard() {
  const a = S.settings.athlete;
  const lastRun = (S.activities || []).filter((x) => x.sport === 'run' && x.distanceM > 0).sort((u, v) => u.date.localeCompare(v.date)).at(-1);
  const rows = [
    ['Güncel FTP', `${a.ftp} W`],
    ['Kilo', `${latestWeight()} kg`],
    ['Eşik tempo', fmtPace(a.runPaceSec)],
    ['Yüzme eşiği', fmtPace(a.cssSec100, '100m')],
    ['Haftalık hedef', `${S.settings.weeklyHoursStart} sa`],
    ['Son koşu', lastRun ? `${h1(lastRun.distanceM / 1000)} km · ${fmtPace(lastRun.movingSec / (lastRun.distanceM / 1000))}` : '—'],
  ];
  return `<div class="card"><h3 class="kicker">Anahtar veriler</h3>${rows.map(([k, v]) => `<div class="rank"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
}

function monthlyCard() {
  const now = new Date(S.today + 'T12:00:00Z');
  const ms = Array.from({ length: 5 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 4 + i, 1));
    const key = d.toISOString().slice(0, 7);
    return {
      name: MONTHS[d.getUTCMonth()].slice(0, 3),
      hours: sumBy((S.activities || []).filter((x) => x.date.startsWith(key)), (x) => x.movingSec) / 3600,
    };
  });
  const max = Math.max(...ms.map((m) => m.hours), 1);
  return `<div class="card">
    <h3 class="kicker">Aylık hacim (saat)</h3>
    <div class="months">
      ${ms.map((m) => `<div class="month-col"><span class="month-val">${m.hours ? h1(m.hours) : '—'}</span><div class="month-track">${m.hours ? `<div class="month-bar" style="height:${Math.round((m.hours / max) * 100)}%"></div>` : ''}</div><span class="month-name">${m.name}</span></div>`).join('')}
    </div>
  </div>`;
}

function disciplineCard() {
  const acts = S.activities || [];
  return `<div class="card">
    <h3 class="kicker">Disiplin dağılımı</h3>
    ${['bike', 'run', 'swim'].map((sp) => {
      const n = acts.filter((x) => x.sport === sp).length;
      const pct = acts.length ? Math.round((n / acts.length) * 100) : 0;
      return `<div class="disc-row"><span><i class="disc-dot" style="background:var(--${sp})"></i>${SPORT[sp]}</span><span class="muted">${n} · %${pct}</span></div>
        <div class="meter"><i class="${sp}" style="width:${pct}%"></i></div>`;
    }).join('')}
  </div>`;
}

function bestPowerCard() {
  const rows = (S.activities || [])
    .filter((x) => x.sport === 'bike' && (x.npWatts || x.avgWatts))
    .sort((u, v) => (v.npWatts || v.avgWatts) - (u.npWatts || u.avgWatts))
    .slice(0, 5)
    .map((x) => `<div class="rank"><span>${dShort(x.date)} · ${h1((x.distanceM || 0) / 1000)} km</span><b>${Math.round(x.npWatts || x.avgWatts)} W</b></div>`)
    .join('');
  return `<div class="card"><h3 class="kicker">En iyi güçler</h3>${rows || '<p class="muted tiny">Bisiklet kaydı yok.</p>'}</div>`;
}

function bestRunCard() {
  const rows = (S.activities || [])
    .filter((x) => x.sport === 'run' && x.distanceM >= 3000 && x.movingSec > 0)
    .sort((u, v) => u.movingSec / u.distanceM - v.movingSec / v.distanceM)
    .slice(0, 5)
    .map((x) => `<div class="rank"><span>${h1(x.distanceM / 1000)} km · ${dShort(x.date)}</span><b>${fmtPace(x.movingSec / (x.distanceM / 1000))}</b></div>`)
    .join('');
  return `<div class="card"><h3 class="kicker">En iyi koşular</h3>${rows || '<p class="muted tiny">Koşu kaydı yok.</p>'}</div>`;
}

function hrCard() {
  const rows = (S.activities || [])
    .filter((x) => x.maxHr)
    .sort((u, v) => v.maxHr - u.maxHr)
    .slice(0, 5)
    .map((x) => `<div class="rank"><span>${dShort(x.date)} · ${esc(x.name || SPORT[x.sport] || '')}</span><b>${x.maxHr} bpm</b></div>`)
    .join('');
  return `<div class="card"><h3 class="kicker">En yüksek nabızlar</h3>${rows || '<p class="muted tiny">Nabız kaydı yok.</p>'}</div>`;
}

function progressDashboard() {
  const s = activitySummary();
  const cells = [
    ['Aktivite', s.count],
    ['Toplam süre', `${h1(s.sec / 3600)} sa`],
    ['Mesafe', `${Math.round(s.km).toLocaleString('tr-TR')} km`],
    ['Yakılan', `${Math.round(s.kcal / 1000)} bin kcal`],
    ['Seri', `${s.streak} gün`],
    ['Uyum', s.adherence === null ? '—' : `%${s.adherence}`],
    ['Bu hafta', `${h1((S.thisWeek?.minutes || 0) / 60)} sa`],
    ['Tamamlanan', `${s.done} / ${s.sessions}`],
  ].map(([k, v]) => `<div class="stat-cell"><b>${v}</b><span>${k}</span></div>`).join('');
  return `<div class="card" style="padding:12px"><div class="stat-grid">${cells}</div></div>
    ${(S.activities || []).length ? '' : '<p class="muted" style="font-size:12.5px;margin-top:10px">Grafikler için Strava\'yı bağla ve “Strava\'yı çek”e bas.</p>'}
    ${seasonCard()}
    <div class="grid4" style="margin-top:14px">${prCard()}${goalCard()}${keyCard()}${monthlyCard()}</div>
    <div class="grid4" style="margin-top:14px">${disciplineCard()}${bestPowerCard()}${bestRunCard()}${hrCard()}</div>`;
}

function viewProgress() {
  const data = volumeRows();
  const max = Math.max(60, ...data.map((d) => Math.max(d.planned, d.actual)));
  const bw = 100 / Math.max(data.length, 1);
  const bars = data.map((d, i) => {
    const x = i * bw;
    const ph = (d.planned / max) * 100;
    const ah = (d.actual / max) * 100;
    return `<rect x="${(x + bw * 0.12).toFixed(2)}" y="${(100 - ph).toFixed(2)}" width="${(bw * 0.34).toFixed(2)}" height="${ph.toFixed(2)}" fill="var(--line)"/>
            <rect x="${(x + bw * 0.5).toFixed(2)}" y="${(100 - ah).toFixed(2)}" width="${(bw * 0.34).toFixed(2)}" height="${ah.toFixed(2)}" fill="var(--bike)"/>`;
  }).join('');
  const since = S.settings.strava?.sinceDate || '2026-08-01';
  const sinceLabel = `${Number(since.slice(8))} ${MONTHS[Number(since.slice(5, 7)) - 1]} ${since.slice(0, 4)}`;
  const elapsed = data.filter((d) => d.monday <= mondayOf(S.today));
  const plannedTotal = elapsed.reduce((s, d) => s + d.planned, 0);
  const actualTotal = elapsed.reduce((s, d) => s + d.actual, 0);
  const rows = data.map((d) => {
    const pct = d.planned ? Math.round((d.actual / d.planned) * 100) : null;
    return `<tr>
      <td>${d.monday.slice(8)}.${d.monday.slice(5, 7)}.${d.monday.slice(2, 4)}</td>
      <td class="right">${d.planned ? fmtDur(d.planned) : '—'}</td>
      <td class="right">${d.actual ? fmtDur(d.actual) : '—'}</td>
      <td class="right">${pct === null ? '—' : pct + '%'}</td>
    </tr>`;
  }).join('');

  const tests = (S.tests || []).slice().reverse().map((t) => `<tr>
    <td>${t.at.slice(0, 10)}</td>
    <td>${t.kind === 'bike' ? 'Bisiklet FTP' : t.kind === 'run' ? 'Koşu eşik' : 'Yüzme CSS'}</td>
    <td class="right">${t.kind === 'bike' ? Math.round(t.avgWatts * 0.95) + ' W' : t.kind === 'run' ? fmtPace(1800 / t.distanceKm) : fmtPace((t.t400 - t.t200) / 2, '100m')}</td>
  </tr>`).join('');

  return `${progressDashboard()}
  <div class="grid2" style="margin-top:14px">
    <div class="card">
      <h2 style="margin-bottom:4px">Hacim: plan vs gerçek</h2>
      <p class="muted" style="font-size:12px;margin-bottom:10px">${sinceLabel}'dan itibaren dakika, hafta bazında. Haftalar pazartesi başlar.</p>
      <svg class="chart" viewBox="0 0 100 100" preserveAspectRatio="none">${bars}</svg>
      <div class="legend"><span><i style="background:var(--line)"></i>plan</span><span><i style="background:var(--bike)"></i>Strava</span></div>
      <p class="muted" style="font-size:12px;margin-top:8px">Bu haftaya kadar: ${fmtDur(plannedTotal)} plan · ${fmtDur(actualTotal)} gerçek.</p>
    </div>
    <div class="card">
      <h2 style="margin-bottom:12px">Testler</h2>
      ${tests ? `<table class="data"><thead><tr><th>Tarih</th><th>Test</th><th class="right">Sonuç</th></tr></thead><tbody>${tests}</tbody></table>` : '<p class="muted">Test kaydı yok.</p>'}
      <form id="testForm" style="margin-top:16px">
        <div class="field"><label>Test tipi</label>
          <select name="kind" id="testKind">
            <option value="bike" ${testKind === 'bike' ? 'selected' : ''}>Bisiklet - 20 dk ortalama watt</option>
            <option value="run" ${testKind === 'run' ? 'selected' : ''}>Koşu - 30 dk mesafe</option>
            <option value="swim" ${testKind === 'swim' ? 'selected' : ''}>Yüzme - 400m + 200m süre</option>
          </select>
        </div>
        <div id="testFields"></div>
        <button class="btn" type="submit">Kaydet ve eşikleri güncelle</button>
      </form>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="spread" style="margin-bottom:10px">
      <h2>Haftalık döküm</h2>
      <span class="badge">${data.length} hafta</span>
    </div>
    <div class="vol-scroll">
      <table class="data">
        <thead><tr><th>Hafta</th><th class="right">Plan</th><th class="right">Gerçek</th><th class="right">Gerçekleşme</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
  ${activitiesCard()}`;
}

// ---------- Gecmis antrenmanlar ----------

function activitiesCard() {
  const acts = (S.activities || [])
    .filter((a) => actFilter === 'all' || a.sport === actFilter)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));
  const filters = [['all', 'Tümü'], ['bike', 'Bisiklet'], ['run', 'Koşu'], ['swim', 'Yüzme']];
  const rows = acts.map((a) => `<tr data-act="${a.id}" style="cursor:pointer">
      <td>${a.date}</td>
      <td><span class="badge ${a.sport}">${SPORT[a.sport] || a.sport}</span></td>
      <td>${esc(a.name)}</td>
      <td class="right">${fmtDur(a.movingSec / 60)}</td>
      <td class="right">${a.distanceM ? (a.distanceM / 1000).toFixed(1) + ' km' : '—'}</td>
    </tr>`).join('');
  return `<div class="card" style="margin-top:14px">
    <div class="spread" style="margin-bottom:10px">
      <h2>Geçmiş antrenmanlar</h2>
      <div class="row">${filters.map(([f, label]) => `<button class="${actFilter === f ? 'btn' : 'btn ghost'} small" data-actfilter="${f}">${label}</button>`).join('')}</div>
    </div>
    ${rows ? `<table class="data"><thead><tr><th>Tarih</th><th>Spor</th><th>Ad</th><th class="right">Süre</th><th class="right">Mesafe</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">Kayıt yok. Üstteki "Strava\'yı çek" ile geçmiş antrenmanları indir.</p>'}
  </div>`;
}

function lapsView(d, sport) {
  const laps = (d.laps || []).filter((l) => l.avgWatts || l.avgHr);
  if (!laps.length) return '<p class="muted" style="font-size:13px">Bu antrenmanda aralık kaydı yok.</p>';
  const watts = laps.some((l) => l.avgWatts);
  const max = Math.max(...laps.map((l) => (watts ? l.avgWatts : l.avgHr))) || 1;
  const bars = laps.map((l) => {
    const v = watts ? l.avgWatts : l.avgHr;
    return `<i style="flex:${Math.max(1, l.minutes)};height:${Math.max(8, (v / max) * 100)}%" title="${esc(l.name || 'Aralık')} · ${Math.round(v)} ${watts ? 'W' : 'bpm'} · ${l.minutes} dk"></i>`;
  }).join('');
  return `<div class="spread" style="margin-bottom:8px">
      <h3>Aralıklar</h3>
      <span class="muted" style="font-size:12px">${laps.length} aralık · ${watts ? 'ortalama güç' : 'ortalama nabız'} · en yüksek ${Math.round(max)} ${watts ? 'W' : 'bpm'}</span>
    </div>
    <div class="profile ${sport}">${bars}</div>`;
}

async function openActivity(id) {
  const a = (S.activities || []).find((x) => String(x.id) === String(id));
  if (!a) return;
  const mins = (a.movingSec || 0) / 60;
  const plan = sessionsOn(a.date).find((s) => s.sport === a.sport);
  const tss = a.sport === 'bike' && a.npWatts && S.settings.athlete.ftp
    ? Math.round((mins / 60) * Math.pow(a.npWatts / S.settings.athlete.ftp, 2) * 100)
    : null;
  const cells = [
    ['Süre', fmtDur(mins)],
    a.distanceM ? ['Mesafe', (a.distanceM / 1000).toFixed(1) + ' km'] : null,
    a.elevationM ? ['Tırmanış', Math.round(a.elevationM) + ' m'] : null,
    tss ? ['Yük', tss + ' TSS'] : null,
    a.avgWatts ? ['Ort. güç', Math.round(a.avgWatts) + ' W'] : null,
    a.npWatts ? ['NP', Math.round(a.npWatts) + ' W'] : null,
    a.avgHr ? ['Ort. nabız', Math.round(a.avgHr) + ' bpm'] : null,
    a.maxHr ? ['Maks nabız', Math.round(a.maxHr) + ' bpm'] : null,
    a.kcal ? ['Kalori', Math.round(a.kcal) + ' kcal'] : null,
  ].filter(Boolean).map(([k, v]) => `<div class="stat-cell"><b>${esc(v)}</b><span>${k}</span></div>`).join('');

  $('#modalBody').innerHTML = `
    <div class="row" style="gap:8px;margin-bottom:6px">
      <span class="badge ${a.sport}">${SPORT[a.sport] || a.sport}</span>
      <span class="muted" style="font-size:13px">${a.date}</span>
    </div>
    <h2 style="margin-bottom:14px">${esc(a.name)}</h2>
    <div class="stat-grid">${cells}</div>
    <div id="lapBox" style="margin-bottom:18px"><p class="muted" style="font-size:13px">Aralıklar yükleniyor…</p></div>
    ${plan ? `<h3 style="margin-bottom:8px">Planlanan: ${esc(plan.title)}</h3>${profile(plan)}
      <p class="muted" style="font-size:12.5px;margin-top:8px">${fmtDur(plan.minutes)} · ${plan.tss} TSS planlandı · ${fmtDur(mins)}${tss ? ` · ${tss} TSS` : ''} yapıldı</p>` : ''}
    <div class="row" style="margin-top:18px"><a class="btn small" href="https://www.strava.com/activities/${a.id}" target="_blank" rel="noopener">Strava'da aç</a></div>`;
  $('#modal').classList.remove('hidden');
  try {
    const d = await api('/api/activity/' + a.id);
    const box = $('#lapBox');
    if (box) box.innerHTML = lapsView(d, a.sport);
  } catch {
    const box = $('#lapBox');
    if (box) box.innerHTML = '<p class="muted" style="font-size:13px">Aralık verisi alınamadı.</p>';
  }
}

// ---------- Profil ----------

function viewProfile() {
  const a = S.settings.athlete;
  const bmi = a.heightCm ? a.weightKg / Math.pow(a.heightCm / 100, 2) : null;
  const wkg = a.weightKg ? a.ftp / a.weightKg : null;
  const name = (a.name || '').trim() || 'Sporcu';
  const initials = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');
  const metrics = [
    ['Ad', name],
    ['Yaş', a.age],
    ['Boy', `${a.heightCm} cm`],
    ['Kilo', `${a.weightKg} kg`],
    ['BMI', bmi ? bmi.toFixed(1) : '—'],
    ['FTP', `${a.ftp} W`],
    ['FTP / kilo', wkg ? `${wkg.toFixed(2)} W/kg` : '—'],
    ['Koşu eşiği', fmtPace(a.runPaceSec)],
    ['Yüzme CSS', fmtPace(a.cssSec100, '100m')],
    ['Haftalık hedef', `${S.settings.weeklyHoursStart} saat`],
    ['Plan', `${S.settings.planWeeks} hafta`],
    ['Strava', S.stravaConnected ? 'Bağlı' : 'Bağlı değil'],
  ].map(([k, v]) => `<tr><td class="muted">${k}</td><td class="right">${esc(v)}</td></tr>`).join('');
  const zones = (S.bikeZones || []).map((z) => {
    const lo = Math.round(z.low * a.ftp);
    const hi = Math.round(z.high * a.ftp);
    return `<tr><td>${esc(z.name)}</td><td class="right">${Math.round(z.low * 100)}-${Math.round(z.high * 100)}%</td><td class="right">${lo}-${hi} W</td></tr>`;
  }).join('');

  return `<div class="card profile-head">
    <div class="avatar">${esc(initials)}</div>
    <div style="flex:1;min-width:0">
      <h2>${esc(name)}</h2>
      <p class="muted" style="font-size:13px">${a.age} yaş · ${a.weightKg} kg · ${a.heightCm} cm · ${S.settings.weeklyHoursStart}s/hafta</p>
    </div>
    <span class="badge ${S.stravaConnected ? 'good' : 'warn'}">Strava ${S.stravaConnected ? 'bağlı' : 'bağlı değil'}</span>
    <button class="btn ghost small" id="btnLogout">Çıkış yap</button>
  </div>
  ${S.auth?.user ? `<p class="muted" style="font-size:12.5px;margin-top:8px">Hesap: ${esc(S.auth.user.email)}</p>` : ''}
  <div class="grid2" style="margin-top:14px">
    <div class="card">
      <h2 style="margin-bottom:12px">Sporcu profili</h2>
      <table class="data"><tbody>${metrics}</tbody></table>
    </div>
    <div class="card">
      <h2 style="margin-bottom:12px">Bisiklet bölgeleri</h2>
      <table class="data"><thead><tr><th>Bölge</th><th class="right">% FTP</th><th class="right">Watt</th></tr></thead><tbody>${zones}</tbody></table>
      <p class="muted" style="font-size:12px;margin-top:10px">FTP ${a.ftp} W · ${wkg ? wkg.toFixed(2) : '—'} W/kg</p>
    </div>
  </div>
  ${equipmentSection()}
  <h2 style="margin:22px 0 12px">Ayarlar</h2>
  ${settingsCards()}
  ${accountCard()}`;
}

function accountCard() {
  const u = S.auth?.user;
  return `<div class="card" style="margin-top:14px">
    <h2 style="margin-bottom:8px">Hesap ve veri</h2>
    <p class="muted" style="font-size:12.5px;line-height:1.55">Antrenman verileri bu cihazda tutulur. Hesap doğrulaması Firebase'de yapılır; şifren bu uygulamada saklanmaz. Strava verisi yalnızca sana gösterilir.</p>
    ${u ? `<p class="muted" style="font-size:12.5px;margin-top:8px">Giriş: <b>${esc(u.email)}</b></p>` : ''}
    <div class="row" style="margin-top:12px">
      <button class="btn ghost small" id="btnExportData">Verilerimi indir</button>
      <button class="btn ghost small" id="btnDeleteAccount">Hesabımı sil</button>
    </div>
  </div>`;
}

function equipmentSection() {
  const eq = S.settings.equipment || [];
  const rows = eq.map((e) => {
    const [cls, label] = EQ_STATUS[e.status] || ['', e.status || '—'];
    return `<tr>
      <td><b>${esc(e.name)}</b>${e.note ? `<div class="muted" style="font-size:12px">${esc(e.note)}</div>` : ''}</td>
      <td>${esc(EQ_TYPES[e.type] || e.type || '—')}</td>
      <td><span class="badge ${cls}">${label}</span></td>
      <td class="right"><button class="btn ghost small" data-eq="${esc(e.id)}">Sil</button></td>
    </tr>`;
  }).join('');
  return `<div class="card" style="margin-top:14px">
    <h2 style="margin-bottom:4px">Ekipman</h2>
    <p class="muted" style="font-size:12.5px">Neyin var, neyin yok. Bisiklet, ayakkabı, wetsuit, saat… kendin ekle.</p>
    <form id="equipmentForm" style="margin:14px 0">
      <div class="field-grid">
        <div class="field"><label>Parça</label><input name="name" required placeholder="Örn. Garmin Forerunner 965"></div>
        <div class="field"><label>Tür</label><select name="type">${Object.entries(EQ_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        <div class="field"><label>Durum</label><select name="status"><option value="have">Var</option><option value="need">Yok</option><option value="want">Almak istiyorum</option></select></div>
      </div>
      <div class="row" style="gap:10px;align-items:flex-end">
        <div class="field" style="flex:1;min-width:180px;margin:0"><label>Not</label><input name="note" placeholder="Model, beden, yıl…"></div>
        <button class="btn small" type="submit">Ekle</button>
      </div>
    </form>
    ${rows ? `<div class="table-wrap"><table class="data"><thead><tr><th>Parça</th><th>Tür</th><th>Durum</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Henüz ekipman yok. İlk parçayı ekle.</p>'}
  </div>`;
}

function settingsCards() {
  const a = S.settings.athlete;
  const st = S.settings.strava;
  const cbDomain = window.TriPlanWeb ? location.hostname : 'localhost';
  return `<div class="grid2">
    <div class="card">
      <h2 style="margin-bottom:14px">Sporcu</h2>
      <form id="settingsForm">
        <div class="field"><label>Ad</label><input name="name" value="${esc(a.name || '')}" placeholder="Sporcu"></div>
        <div class="field-grid">
          <div class="field"><label>Kilo (kg)</label><input name="weightKg" type="number" step="0.1" value="${a.weightKg}"></div>
          <div class="field"><label>Boy (cm)</label><input name="heightCm" type="number" value="${a.heightCm}"></div>
          <div class="field"><label>Yaş</label><input name="age" type="number" value="${a.age}"></div>
          <div class="field"><label>Cinsiyet</label><select name="sex"><option value="m" ${a.sex === 'm' ? 'selected' : ''}>Erkek</option><option value="f" ${a.sex === 'f' ? 'selected' : ''}>Kadın</option></select></div>
        </div>
        <div class="field-grid">
          <div class="field"><label>Bisiklet FTP (W)</label><input name="ftp" type="number" value="${a.ftp}"></div>
          <div class="field"><label>Koşu eşik tempo (dk:sn/km)</label><input name="runPace" value="${fmtPace(a.runPaceSec).replace('/km', '')}"></div>
          <div class="field"><label>Yüzme CSS (dk:sn/100m)</label><input name="css" value="${fmtPace(a.cssSec100, '100m').replace('/100m', '')}"></div>
        </div>
        <div class="field-grid">
          <div class="field"><label>Başlangıç haftalık saat</label><input name="weeklyHoursStart" type="number" step="0.5" value="${S.settings.weeklyHoursStart}"></div>
          <div class="field"><label>Plan uzunluğu (hafta)</label><input name="planWeeks" type="number" min="4" max="52" value="${S.settings.planWeeks}"></div>
        </div>
        <button class="btn" type="submit">Kaydet</button>
      </form>
    </div>
    <div class="card">
      <h2 style="margin-bottom:14px">Bağlantılar</h2>
      <div class="field"><label>Zwift workout klasörü</label><input id="zwiftDir" value="${esc(S.zwiftDir || '')}" placeholder="~/Documents/Zwift/Workouts/…"></div>
      <p class="muted" style="font-size:12px;margin-bottom:14px">Bisiklet antrenmanları .zwo dosyası olarak buraya yazılır. Zwift'i yeniden başlatınca görünür.</p>
      <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
      <h3 style="margin-bottom:10px">Strava ${S.stravaConnected ? '<span class="badge">bağlı</span>' : '<span class="badge warn">bağlı değil</span>'}</h3>
      <div class="field-grid">
        <div class="field"><label>Client ID</label><input id="stravaId" value="${esc(st.clientId || '')}"></div>
        <div class="field"><label>Client Secret</label><input id="stravaSecret" type="password" value="${esc(st.clientSecret || '')}"></div>
      </div>
      <p class="muted" style="font-size:12px;margin-bottom:10px">strava.com/settings/api → Authorization Callback Domain: <code>${cbDomain}</code>. Bilgileri girip "Strava'ya bağlan"a basın.</p>
      <div class="row">
        <button class="btn ghost small" id="saveStrava">Kaydet</button>
        <a class="btn small" href="/api/strava/auth">Strava'ya bağlan</a>
      </div>
    </div>
  </div>`;
}

// ---------- Olaylar ----------

document.addEventListener('click', async (e) => {
  const authLink = e.target.closest('a[href="/api/strava/auth"]');
  if (authLink) {
    e.preventDefault();
    const clientId = $('#stravaId').value.trim();
    const clientSecret = $('#stravaSecret').value.trim();
    if (!clientId || !clientSecret) { toast('Client ID ve Client Secret gerekli', true); return; }
    try {
      S = await api('/api/settings', { method: 'POST', body: JSON.stringify({
        strava: { ...S.settings.strava, clientId, clientSecret },
      }) });
    } catch (err) { toast(err.message, true); return; }
    let redirect = null;
    if (window.TriPlan) redirect = 'http://localhost:7777/api/strava/callback';
    else if (window.TriPlanWeb) redirect = location.origin + '/api/strava-callback';
    if (redirect) {
      const q = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirect,
        response_type: 'code',
        scope: 'activity:read_all',
      });
      location.href = 'https://www.strava.com/oauth/authorize?' + q;
    } else {
      location.href = '/api/strava/auth';
    }
    return;
  }
  const t = e.target.closest('[data-tab]');
  if (t) {
    tab = t.dataset.tab;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === t));
    render();
    return;
  }
  if (e.target.id === 'btnLogout') {
    try {
      S = await api('/api/auth/logout', { method: 'POST', body: '{}' });
      showAuth('login');
    } catch (err) { toast(err.message, true); }
    return;
  }
  const doneBtn = e.target.closest('[data-done]');
  if (doneBtn) {
    const on = !doneBtn.dataset.undo;
    try {
      S = await api('/api/sessions/done', { method: 'POST', body: JSON.stringify({ id: doneBtn.dataset.done, done: on }) });
      render(); toast(on ? 'Antrenman tamamlandı' : 'İşaret kaldırıldı');
    } catch (err) { toast(err.message, true); }
    return;
  }
  const moveBtn = e.target.closest('[data-move]');
  if (moveBtn) {
    try {
      S = await api('/api/sessions/move', { method: 'POST', body: JSON.stringify({ id: moveBtn.dataset.move, to: moveBtn.dataset.to }) });
      render(); toast('Antrenman taşındı → ' + moveBtn.dataset.to);
    } catch (err) { toast(err.message, true); }
    return;
  }
  const skipBtn = e.target.closest('[data-skip]');
  if (skipBtn) {
    const on = !skipBtn.dataset.undo;
    try {
      S = await api('/api/sessions/skip', { method: 'POST', body: JSON.stringify({ id: skipBtn.dataset.skip, skip: on }) });
      render(); toast(on ? 'Antrenman atlandı' : 'Atlamayı geri al');
    } catch (err) { toast(err.message, true); }
    return;
  }
  const addRace = e.target.closest('[data-addrace]');
  if (addRace) {
    const key = addRace.dataset.addrace;
    const cut = key.indexOf('|');
    const date = key.slice(0, cut);
    const name = key.slice(cut + 1);
    const c = (S.raceCalendar || []).find((x) => x.date === date && x.name === name);
    if (!c) return;
    try {
      S = await api('/api/races', {
        method: 'POST',
        body: JSON.stringify({
          name: c.name,
          date: c.date,
          priority: 'B',
          sport: c.cat === 'bike' ? 'bike' : 'run',
          distance: c.dist,
          notes: c.place,
        }),
      });
      render(); toast('Yarış eklendi · o hafta hafifledi');
    } catch (err) { toast(err.message, true); }
    return;
  }
  const fuelBtn = e.target.closest('[data-fuel]');
  if (fuelBtn) { openFueling(fuelBtn.dataset.fuel); return; }
  if (e.target.id === 'btnExportData') {
    downloadJson('tri-plan-veriler.json', S);
    toast('Veri dosyası indirildi');
    return;
  }
  if (e.target.id === 'btnDeleteAccount') { openDelete(); return; }
  const af = e.target.closest('[data-actfilter]');
  if (af) {
    actFilter = af.dataset.actfilter;
    render();
    return;
  }
  const rf = e.target.closest('[data-racecat]');
  if (rf) {
    raceCat = rf.dataset.racecat;
    render();
    return;
  }
  const eqDel = e.target.closest('[data-eq]');
  if (eqDel) {
    const equipment = (S.settings.equipment || []).filter((x) => x.id !== eqDel.dataset.eq);
    try {
      S = await api('/api/settings', { method: 'POST', body: JSON.stringify({ equipment }) });
      render(); toast('Ekipman silindi');
    } catch (err) { toast(err.message, true); }
    return;
  }
  const actRow = e.target.closest('[data-act]');
  if (actRow) return openActivity(actRow.dataset.act);
  const day = e.target.closest('.cal-day');
  if (day) return openDay(day.dataset.date);
  if (e.target.id === 'calPrev' || e.target.id === 'calNext') {
    cal.m += e.target.id === 'calNext' ? 1 : -1;
    if (cal.m > 11) { cal.m = 0; cal.y++; }
    if (cal.m < 0) { cal.m = 11; cal.y--; }
    render();
  }
  if (e.target.id === 'calToday') { cal = { y: new Date().getFullYear(), m: new Date().getMonth() }; render(); }
  if (e.target.id === 'genPlan') {
    try { S = await api('/api/plan', { method: 'POST', body: '{}' }); render(); toast('Plan oluşturuldu'); }
    catch (err) { toast(err.message, true); }
  }
  if (e.target.id === 'exportNext4') {
    const from = currentWeekIndex();
    try {
      const r = await api('/api/zwift/export', { method: 'POST', body: JSON.stringify({ from, to: from + 3 }) });
      toast(`${r.count} dosya yazıldı → ${r.dir}`);
    } catch (err) { toast(err.message, true); }
  }
  if (e.target.id === 'btnExportAll') {
    const from = currentWeekIndex();
    e.target.disabled = true;
    try {
      const r = await api('/api/zwift/export', { method: 'POST', body: JSON.stringify({ from, to: from + 3 }) });
      toast(`${r.count} dosya yazıldı → ${r.dir}`);
    } catch (err) { toast(err.message, true); }
    e.target.disabled = false;
  }
  if (e.target.id === 'btnSync') {
    e.target.disabled = true;
    try {
      const r = await api('/api/strava/sync', { method: 'POST', body: '{}' });
      S = r.snapshot; render(); toast(`${r.count} aktivite alındı`);
    } catch (err) { toast(err.message, true); }
    e.target.disabled = false;
  }
  if (e.target.id === 'saveStrava') {
    try {
      S = await api('/api/settings', { method: 'POST', body: JSON.stringify({
        strava: { ...S.settings.strava, clientId: $('#stravaId').value.trim(), clientSecret: $('#stravaSecret').value.trim() },
      }) });
      render(); toast('Strava bilgileri kaydedildi');
    } catch (err) { toast(err.message, true); }
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    try { S = await api('/api/races/' + del.dataset.del, { method: 'DELETE' }); render(); toast('Yarış silindi'); }
    catch (err) { toast(err.message, true); }
  }
  const mealBtn = e.target.closest('[data-meal]');
  if (mealBtn) {
    const d = foodDate || S.today;
    const meals = (S.logs?.[d]?.meals || []).slice();
    meals.splice(Number(mealBtn.dataset.meal), 1);
    await saveLog({ date: d, meals });
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const fd = Object.fromEntries(new FormData(f));

  if (f.id === 'checkinForm') {
    try {
      S = await api('/api/checkins', {
        method: 'POST',
        body: JSON.stringify({ date: S.today, sleep: fd.sleep, mood: fd.mood, rpe: fd.rpe === '' ? 0 : fd.rpe, note: fd.note }),
      });
      render(); toast('Gün kaydedildi');
    } catch (err) { toast(err.message, true); }
    return;
  }

  if (f.id === 'deleteForm') {
    const err = $('#deleteError');
    err.textContent = '';
    try {
      S = await api('/api/auth/delete', { method: 'POST', body: JSON.stringify({ password: fd.password }) });
      $('#modal').classList.add('hidden');
      showAuth('register');
      toast('Hesap silindi');
    } catch (ex) {
      err.textContent = ex.message;
    }
    return;
  }

  if (f.id === 'raceForm') {
    try { S = await api('/api/races', { method: 'POST', body: JSON.stringify(fd) }); render(); toast('Yarış eklendi, plan güncellendi'); }
    catch (err) { toast(err.message, true); }
  }
  if (f.id === 'mealForm') {
    const d = foodDate || S.today;
    const meals = [...(S.logs?.[d]?.meals || []), { name: fd.name, kcal: Number(fd.kcal), time: fd.time }];
    await saveLog({ date: d, meals });
  }
  if (f.id === 'weightForm') {
    await saveLog({ date: foodDate || S.today, weightKg: Number(fd.weightKg) });
  }
  if (f.id === 'equipmentForm') {
    const item = {
      id: Date.now().toString(36),
      name: fd.name.trim(),
      type: fd.type,
      status: fd.status,
      note: (fd.note || '').trim(),
    };
    try {
      S = await api('/api/settings', { method: 'POST', body: JSON.stringify({ equipment: [...(S.settings.equipment || []), item] }) });
      render(); toast('Ekipman eklendi');
    } catch (err) { toast(err.message, true); }
  }
  if (f.id === 'settingsForm') {
    const body = {
      name: (fd.name || '').trim(),
      weightKg: Number(fd.weightKg), heightCm: Number(fd.heightCm), age: Number(fd.age), sex: fd.sex,
      ftp: Number(fd.ftp),
      runPaceSec: parsePace(fd.runPace) || S.settings.athlete.runPaceSec,
      cssSec100: parsePace(fd.css) || S.settings.athlete.cssSec100,
    };
    try {
      S = await api('/api/settings', { method: 'POST', body: JSON.stringify({ athlete: body, weeklyHoursStart: Number(fd.weeklyHoursStart), planWeeks: Number(fd.planWeeks) }) });
      await api('/api/plan', { method: 'POST', body: '{}' });
      S = await api('/api/state');
      render(); toast('Ayarlar kaydedildi, plan yenilendi');
    } catch (err) { toast(err.message, true); }
  }
  if (f.id === 'testForm') {
    const body = { kind: fd.kind };
    if (fd.kind === 'bike') body.avgWatts = Number(fd.avgWatts);
    if (fd.kind === 'run') body.distanceKm = Number(fd.distanceKm);
    if (fd.kind === 'swim') { body.t400 = parsePace(fd.t400); body.t200 = parsePace(fd.t200); }
    try { S = await api('/api/tests', { method: 'POST', body: JSON.stringify(body) }); render(); toast('Test kaydedildi'); }
    catch (err) { toast(err.message, true); }
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'foodDate') { foodDate = e.target.value; tab = 'food'; render(); }
  if (e.target.id === 'testKind') { testKind = e.target.value; renderTestFields(testKind); }
  if (e.target.id === 'raceSport') $('#raceDistance').innerHTML = distanceOptions(e.target.value);
});

async function saveLog(body) {
  try {
    await api('/api/logs', { method: 'POST', body: JSON.stringify({ ...body, kcalIn: undefined }) });
    S = await api('/api/state');
    tab = 'food'; render();
    toast('Kaydedildi');
  } catch (err) { toast(err.message, true); }
}

function renderTestFields(kind) {
  const box = $('#testFields');
  if (!box) return;
  if (kind === 'bike') box.innerHTML = `<div class="field"><label>20 dk ortalama watt</label><input name="avgWatts" type="number" required></div>`;
  if (kind === 'run') box.innerHTML = `<div class="field"><label>30 dk mesafe (km)</label><input name="distanceKm" type="number" step="0.01" required></div>`;
  if (kind === 'swim') box.innerHTML = `<div class="field-grid"><div class="field"><label>400m süre (dk:sn)</label><input name="t400" placeholder="6:40" required></div><div class="field"><label>200m süre (dk:sn)</label><input name="t200" placeholder="3:10" required></div></div>`;
}

$('#modalClose').onclick = () => $('#modal').classList.add('hidden');
$('#modal').onclick = (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); };

// ---------- Yaris beslenmesi, veri ve hesap ----------

function openFueling(id) {
  const f = (S.fueling || []).find((x) => x.id === id);
  const r = (S.races || []).find((x) => x.id === id);
  if (!f || !r) { toast('Beslenme verisi yok', true); return; }
  $('#modalBody').innerHTML = `<h2>${esc(r.name)}</h2>
    <p class="muted" style="margin:4px 0 16px">${esc(r.distance)} · tahmini ${f.hours} saat</p>
    <div class="fuel-grid">
      <div class="fuel-box"><b>${f.carbsPerHour} g</b><span>saatlik karbonhidrat</span></div>
      <div class="fuel-box"><b>${f.fluidPerHour} ml</b><span>saatlik sıvı</span></div>
      <div class="fuel-box"><b>${f.sodiumPerHour} mg</b><span>saatlik sodyum</span></div>
      <div class="fuel-box"><b>${f.gels}</b><span>jel (25 g)</span></div>
    </div>
    <ul class="fuel-list">${f.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <p class="muted" style="font-size:12px">Sıcak havada sıvıyı artır. Tüm ürünleri antrenmanda dene.</p>`;
  $('#modal').classList.remove('hidden');
}

function openDelete() {
  $('#modalBody').innerHTML = `<h2>Hesabımı sil</h2>
    <p class="muted" style="font-size:13px;line-height:1.55;margin:8px 0 18px">Firebase hesabın ve bu cihazdaki tüm antrenman verileri silinir. Bu işlem geri alınamaz.</p>
    <form id="deleteForm">
      <div class="field"><label for="delPass">Şifreni yaz</label><input id="delPass" name="password" type="password" required autocomplete="current-password" placeholder="Şifren"></div>
      <p class="auth-error" id="deleteError" role="alert"></p>
      <button class="btn" type="submit" style="background:var(--danger)">Hesabı sil</button>
    </form>`;
  $('#modal').classList.remove('hidden');
  setTimeout(() => $('#delPass')?.focus(), 80);
}

function downloadJson(name, data) {
  const text = JSON.stringify(data, null, 2);
  if (window.TriPlan) {
    window.TriPlan.saveFile(name, btoa(unescape(encodeURIComponent(text))));
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Giris / Kayit ----------

function showAuth(mode = 'register') {
  document.body.classList.add('auth');
  const stage = $('#auth');
  stage.classList.toggle('mode-login', mode === 'login');
  stage.setAttribute('aria-hidden', 'false');
  setTimeout(() => $(mode === 'login' ? '#loginEmail' : '#regName')?.focus(), 120);
}

function hideAuth() {
  document.body.classList.remove('auth');
  $('#auth').setAttribute('aria-hidden', 'true');
}

function enterApp(message) {
  hideAuth();
  render();
  if (message) toast(message);
}

function authSubmit(form, errorId, path, pick) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#' + errorId);
    err.textContent = '';
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      S = await api(path, { method: 'POST', body: JSON.stringify(pick(form)) });
      enterApp(path.endsWith('register') ? 'Hesap oluşturuldu, hoş geldin' : 'Tekrar hoş geldin');
    } catch (ex) {
      err.textContent = ex.message;
    } finally {
      btn.disabled = false;
    }
  });
}

authSubmit($('#registerForm'), 'registerError', '/api/auth/register', (f) => ({
  name: f.elements.name.value,
  email: f.elements.email.value,
  password: f.elements.password.value,
}));
authSubmit($('#loginForm'), 'loginError', '/api/auth/login', (f) => ({
  email: f.elements.email.value,
  password: f.elements.password.value,
}));
$('#auth').addEventListener('click', (e) => {
  const b = e.target.closest('[data-authmode]');
  if (b) showAuth(b.dataset.authmode);
});

// ---------- Baslat ----------

(async function init() {
  try {
    S = await api('/api/state');
    if (!S.auth || !S.auth.user) {
      document.body.classList.add('auth');
      showAuth('register');
      return;
    }
    hideAuth();
    const p = new URLSearchParams(location.search);
    if (p.get('strava') === 'ok') toast('Strava bağlandı');
    if (p.get('strava') === 'error') toast('Strava bağlanamadı: ' + (p.get('reason') || 'bilinmeyen hata'), true);
    render();
  } catch (e) {
    document.body.classList.remove('auth');
    $('#view').innerHTML = `<div class="card">Sunucuya ulaşılamadı: ${esc(e.message)}</div>`;
  }
})();
