// Telefon (APK) icin API katmani: Node sunucu yerine localStorage kullanir,
// /api/* cagirilarini yerinde karsilar. Strava cagrilari CORS yerine Java
// koprusune (TriPlan.stravaFetch) gonderilir; OAuth geri donusu WebView icinde
// yakalanir (MainActivity callbackResponse).

import { defaults, merge } from '../lib/defaults.js';
import { snapshot } from '../lib/snapshot.js';
import * as AUTH from '../lib/auth.js';
import { generatePlan } from '../lib/plan.js';
import { toZwo, safeName } from '../lib/zwo.js';
import { dayCalories } from '../lib/nutrition.js';
import { todayISO } from '../lib/dates.js';
import * as S from '../lib/strava.js';

const KEY = 'tri-plan-state';
const DOWNLOAD_DIR = 'İndirilenler';
const STRAVA_PORT = 7777; // redirect_uri ayni kalmali: http://localhost:7777/...

function load() {
  try { return merge(defaults(), JSON.parse(localStorage.getItem(KEY) || 'null')); }
  catch { return defaults(); }
}
function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); return s; }

let state = load();
const snap = () => snapshot(state, DOWNLOAD_DIR);

// Web surumu: dosya kaydetme koprusu yok. ZIP yerine tek tek indirir.
if (!window.TriPlan) {
  window.TriPlanWeb = {
    saveFile(name, b64) {
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
      } catch {
        return false;
      }
    },
  };
}

function regenerate() {
  state.plan = generatePlan(state.settings, state.races);
  save(state);
}

function cryptoId() {
  return Math.random().toString(36).slice(2, 10);
}

const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

function say(msg, bad) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.borderColor = bad ? 'var(--danger)' : 'var(--line)';
  t.classList.remove('hidden');
  clearTimeout(t.t);
  t.t = setTimeout(() => t.classList.add('hidden'), 4000);
}

function toBase64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function handleApi(pathname, method, body) {
  try {
    if (pathname === '/api/state' && method === 'GET') return jsonRes(snap());

    if (pathname === '/api/auth/register' && method === 'POST') {
      try {
        await AUTH.register(state, body);
      } catch (e) {
        return jsonRes({ error: e.message }, 400);
      }
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      try {
        await AUTH.login(state, body);
      } catch (e) {
        return jsonRes({ error: e.message }, 400);
      }
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      AUTH.logout(state);
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/auth/delete' && method === 'POST') {
      try {
        await AUTH.deleteAccount(state, body.password);
      } catch (e) {
        return jsonRes({ error: e.message }, 400);
      }
      state = defaults();
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/sessions/done' && method === 'POST') {
      if (!body.id) return jsonRes({ error: 'Antrenman gerekli' }, 400);
      const set = new Set(state.manualDone || []);
      if (body.done === false) set.delete(body.id);
      else set.add(body.id);
      state.manualDone = [...set];
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/sessions/skip' && method === 'POST') {
      if (!body.id) return jsonRes({ error: 'Antrenman gerekli' }, 400);
      if (body.skip === false) delete state.adjustments[body.id];
      else state.adjustments[body.id] = { action: 'skip' };
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/sessions/move' && method === 'POST') {
      if (!body.id || !/^\d{4}-\d{2}-\d{2}$/.test(body.to || '')) return jsonRes({ error: 'Geçerli tarih gerekli' }, 400);
      state.adjustments[body.id] = { action: 'move', to: body.to };
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/checkins' && method === 'POST') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || '')) return jsonRes({ error: 'Geçerli tarih gerekli' }, 400);
      const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
      state.checkins[body.date] = {
        sleep: num(body.sleep, 1, 5),
        mood: num(body.mood, 1, 5),
        rpe: num(body.rpe, 0, 10),
        note: String(body.note || '').slice(0, 200),
      };
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/settings' && method === 'POST') {
      Object.assign(state.settings, body);
      if (body.athlete) Object.assign(state.settings.athlete, body.athlete);
      save(state);
      return jsonRes(snap());
    }

    if (pathname === '/api/races' && method === 'POST') {
      if (!body.date) return jsonRes({ error: 'Tarih gerekli' }, 400);
      state.races.push({ id: cryptoId(), name: body.name || 'Yaris', date: body.date, priority: body.priority || 'B', sport: body.sport || 'tri', distance: body.distance || '', notes: body.notes || '' });
      state.races.sort((a, b) => a.date.localeCompare(b.date));
      save(state);
      if (state.plan) regenerate();
      return jsonRes(snap());
    }

    if (pathname.startsWith('/api/races/') && method === 'DELETE') {
      state.races = state.races.filter((r) => r.id !== pathname.split('/').pop());
      save(state);
      if (state.plan) regenerate();
      return jsonRes(snap());
    }

    if (pathname === '/api/plan' && method === 'POST') {
      if (body.planWeeks) state.settings.planWeeks = body.planWeeks;
      if (body.startDate) state.settings.startDate = body.startDate;
      regenerate();
      return jsonRes(snap());
    }

    if (pathname === '/api/tests' && method === 'POST') {
      const a = state.settings.athlete;
      if (body.kind === 'bike' && body.avgWatts) a.ftp = Math.round(body.avgWatts * 0.95);
      if (body.kind === 'run' && body.distanceKm) a.runPaceSec = Math.round(1800 / body.distanceKm);
      if (body.kind === 'swim' && body.t400 && body.t200) a.cssSec100 = Math.round((body.t400 - body.t200) / 2);
      state.tests.push({ ...body, at: new Date().toISOString() });
      save(state);
      if (state.plan) regenerate();
      return jsonRes(snap());
    }

    if (pathname === '/api/zwift/export' && method === 'POST') {
      if (!state.plan) return jsonRes({ error: 'Önce plan oluştur' }, 400);
      const from = Number(body.from ?? 0);
      const to = Number(body.to ?? from);
      const files = [];
      for (let i = from; i <= to && i < state.plan.weeks.length; i++) {
        for (const s of state.plan.weeks[i].sessions) {
          if (s.sport !== 'bike') continue;
          files.push({ name: `TriPlan_${s.date}_${safeName(s.title)}.zwo`, content: toZwo(s) });
        }
      }
      const saver = window.TriPlan || window.TriPlanWeb;
      if (!saver || typeof saver.saveFile !== 'function') return jsonRes({ error: 'Dosya indirme bu ortamda yok' }, 400);
      let ok = 0;
      for (const f of files) if (saver.saveFile(f.name, toBase64(f.content))) ok++;
      if (!ok) return jsonRes({ error: 'Dosya kaydedilemedi' }, 500);
      return jsonRes({ count: ok, dir: DOWNLOAD_DIR, files: files.map((f) => f.name) });
    }

    if (pathname === '/api/strava/auth') {
      return jsonRes({ error: 'Bağlantı WebView üzerinden kurulur' }, 400);
    }

    if (pathname === '/api/strava/sync' && method === 'POST') {
      state.settings.strava = await S.refreshIfNeeded(state.settings.strava);
      save(state);
      const acts = await S.fetchActivities(state.settings.strava, state.settings.athlete.weightKg);
      const byId = new Map(state.activities.map((a) => [a.id, a]));
      for (const a of acts) byId.set(a.id, a);
      state.activities = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
      save(state);
      return jsonRes({ count: acts.length, snapshot: snap() });
    }

    if (pathname === '/api/logs' && method === 'POST') {
      if (!body.date) return jsonRes({ error: 'Tarih gerekli' }, 400);
      const cur = state.logs[body.date] || {};
      state.logs[body.date] = { ...cur, ...body, meals: body.meals ?? cur.meals ?? [] };
      save(state);
      return jsonRes({ day: dayCalories({ ...state }, body.date) });
    }

    if (pathname === '/api/calories' && method === 'GET') {
      return jsonRes(dayCalories({ ...state }, body.date || todayISO()));
    }

    const actId = pathname.match(/^\/api\/activity\/(\d+)$/);
    if (actId && method === 'GET') {
      state.settings.strava = await S.refreshIfNeeded(state.settings.strava);
      save(state);
      return jsonRes(await S.fetchActivityDetail(state.settings.strava, actId[1]));
    }

    return jsonRes({ error: 'Bulunamadi' }, 404);
  } catch (e) {
    return jsonRes({ error: e.message }, 500);
  }
}

// --- Strava: telefon koprusu veya web proxy ---
const origFetch = window.fetch.bind(window);

function bridgeFetch(url, opts) {
  let raw;
  try {
    raw = window.TriPlan.stravaFetch(
      url,
      (opts.method || 'GET').toUpperCase(),
      opts.body == null ? '' : String(opts.body),
      JSON.stringify(opts.headers || {}),
    );
  } catch (e) {
    return Promise.resolve(new Response(String(e && e.message || e), { status: 502 }));
  }
  const i = raw.indexOf('\n');
  const status = Number(raw.slice(0, i)) || 502;
  const text = raw.slice(i + 1);
  const body = status === 204 || status === 304 ? null : text;
  return Promise.resolve(new Response(body, { status: status < 200 || status > 599 ? 502 : status }));
}

async function webFetch(url, opts) {
  const res = await origFetch('/api/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url,
      method: (opts.method || 'GET').toUpperCase(),
      headers: opts.headers || {},
      body: opts.body == null ? '' : String(opts.body),
    }),
  });
  return new Response(await res.text(), { status: res.status });
}

// --- fetch yakalama: /api/* yerinde, Strava kopru veya proxy uzerinden ---
window.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : (input && input.url) || '';
  const opts = init || {};
  if (url.startsWith('/api/')) {
    const method = (opts.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
    let body = {};
    if (opts.body) { try { body = JSON.parse(opts.body); } catch { body = {}; } }
    return handleApi(new URL(url, location.href).pathname, method, body);
  }
  if (url.startsWith('https://www.strava.com/')) {
    if (window.TriPlan && typeof window.TriPlan.stravaFetch === 'function') return bridgeFetch(url, opts);
    return webFetch(url, opts);
  }
  return origFetch(input, init);
};

// --- OAuth geri donusu: ?strava_code= gelince token al ve kaydet ---
const q = new URLSearchParams(location.search);
const incomingCode = q.get('strava_code');
if (incomingCode) {
  (async () => {
    try {
      const cfg = state.settings.strava;
      const t = await S.exchangeCode(cfg, STRAVA_PORT, incomingCode);
      state.settings.strava = {
        ...cfg,
        accessToken: t.access_token,
        refreshToken: t.refresh_token,
        expiresAt: t.expires_in + Math.floor(Date.now() / 1000),
        athleteId: t.athlete && t.athlete.id,
      };
      save(state);
      location.replace(location.pathname + '?strava=ok');
    } catch (e) {
      say('Strava bağlanamadı: ' + e.message, true);
      history.replaceState(null, '', location.pathname);
    }
  })();
}
