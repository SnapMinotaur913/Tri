import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, save, defaults } from './lib/store.js';
import { generatePlan } from './lib/plan.js';
import * as ZF from './lib/zwo-fs.js';
import * as S from './lib/strava.js';
import { dayCalories } from './lib/nutrition.js';
import { todayISO } from './lib/dates.js';
import { snapshot } from './lib/snapshot.js';
import * as AUTH from './lib/auth.js';

const PORT = Number(process.env.PORT || 7777);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');

let state = load();

const json = (res, code, data) => {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 2e6) reject(new Error('Cok buyuk istek'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const snap = () => snapshot(state, ZF.findZwiftDir(state.settings.zwiftDir));

function regenerate() {
  state.plan = generatePlan(state.settings, state.races);
  save(state);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  try {
    if (p === '/api/state' && req.method === 'GET') return json(res, 200, snap());

    if (p === '/api/auth/register' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        await AUTH.register(state, body);
      } catch (e) {
        return json(res, 400, { error: e.message });
      }
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/auth/login' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        await AUTH.login(state, body);
      } catch (e) {
        return json(res, 400, { error: e.message });
      }
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/auth/logout' && req.method === 'POST') {
      AUTH.logout(state);
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/auth/delete' && req.method === 'POST') {
      const body = await readBody(req);
      try {
        await AUTH.deleteAccount(state, body.password);
      } catch (e) {
        return json(res, 400, { error: e.message });
      }
      state = defaults();
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/sessions/done' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.id) return json(res, 400, { error: 'Antrenman gerekli' });
      const set = new Set(state.manualDone || []);
      if (b.done === false) set.delete(b.id);
      else set.add(b.id);
      state.manualDone = [...set];
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/sessions/skip' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.id) return json(res, 400, { error: 'Antrenman gerekli' });
      if (b.skip === false) delete state.adjustments[b.id];
      else state.adjustments[b.id] = { action: 'skip' };
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/sessions/move' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b.id || !/^\d{4}-\d{2}-\d{2}$/.test(b.to || '')) return json(res, 400, { error: 'Geçerli tarih gerekli' });
      state.adjustments[b.id] = { action: 'move', to: b.to };
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/checkins' && req.method === 'POST') {
      const b = await readBody(req);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return json(res, 400, { error: 'Geçerli tarih gerekli' });
      const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
      state.checkins[b.date] = {
        sleep: num(b.sleep, 1, 5),
        mood: num(b.mood, 1, 5),
        rpe: num(b.rpe, 0, 10),
        note: String(b.note || '').slice(0, 200),
      };
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req);
      Object.assign(state.settings, body);
      if (body.athlete) Object.assign(state.settings.athlete, body.athlete);
      save(state);
      return json(res, 200, snap());
    }

    if (p === '/api/races' && req.method === 'POST') {
      const r = await readBody(req);
      if (!r.date) return json(res, 400, { error: 'Tarih gerekli' });
      state.races.push({ id: cryptoId(), name: r.name || 'Yaris', date: r.date, priority: r.priority || 'B', sport: r.sport || 'tri', distance: r.distance || '', notes: r.notes || '' });
      state.races.sort((a, b) => a.date.localeCompare(b.date));
      save(state);
      if (state.plan) regenerate();
      return json(res, 200, snap());
    }

    if (p.startsWith('/api/races/') && req.method === 'DELETE') {
      const id = p.split('/').pop();
      state.races = state.races.filter((r) => r.id !== id);
      save(state);
      if (state.plan) regenerate();
      return json(res, 200, snap());
    }

    if (p === '/api/plan' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.planWeeks) state.settings.planWeeks = body.planWeeks;
      if (body.startDate) state.settings.startDate = body.startDate;
      regenerate();
      return json(res, 200, snap());
    }

    if (p === '/api/tests' && req.method === 'POST') {
      const t = await readBody(req);
      const a = state.settings.athlete;
      if (t.kind === 'bike' && t.avgWatts) a.ftp = Math.round(t.avgWatts * 0.95);
      if (t.kind === 'run' && t.distanceKm) a.runPaceSec = Math.round(1800 / t.distanceKm);
      if (t.kind === 'swim' && t.t400 && t.t200) a.cssSec100 = Math.round((t.t400 - t.t200) / 2);
      state.tests.push({ ...t, at: new Date().toISOString() });
      save(state);
      if (state.plan) regenerate();
      return json(res, 200, snap());
    }

    if (p === '/api/zwift/export' && req.method === 'POST') {
      const body = await readBody(req);
      const dir = body.dir || ZF.findZwiftDir(state.settings.zwiftDir);
      if (!dir) return json(res, 400, { error: 'Zwift klasoru bulunamadi. Ayarlardan yolu ver.' });
      if (!state.plan) return json(res, 400, { error: 'Once plan olustur' });
      if (body.dir) { state.settings.zwiftDir = body.dir; save(state); }
      const from = Number(body.from ?? 0);
      const to = Number(body.to ?? from);
      const files = ZF.exportRangeZwo(state.plan, from, to, dir);
      return json(res, 200, { count: files.length, dir, files: files.map((f) => path.basename(f)) });
    }

    if (p === '/api/strava/auth' && req.method === 'GET') {
      const cfg = state.settings.strava;
      if (!cfg.clientId || !cfg.clientSecret) {
        res.writeHead(302, { Location: '/?strava=error&reason=' + encodeURIComponent('Client ID ve Client Secret gerekli') });
        return res.end();
      }
      res.writeHead(302, { Location: S.authorizeUrl(cfg, PORT) });
      return res.end();
    }

    if (p === '/api/strava/callback' && req.method === 'GET') {
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      const fail = (msg) => {
        res.writeHead(302, { Location: '/?strava=error&reason=' + encodeURIComponent(msg) });
        res.end();
      };
      if (err) return fail(url.searchParams.get('error_description') || err);
      if (!code) return fail('Yetki kodu gelmedi');
      try {
        const t = await S.exchangeCode(state.settings.strava, PORT, code);
        state.settings.strava = {
          ...state.settings.strava,
          accessToken: t.access_token,
          refreshToken: t.refresh_token,
          expiresAt: t.expires_in + Math.floor(Date.now() / 1000),
          athleteId: t.athlete?.id,
        };
        save(state);
      } catch (e) {
        return fail(e.message);
      }
      res.writeHead(302, { Location: '/?strava=ok' });
      return res.end();
    }

    if (p.startsWith('/api/activity/') && req.method === 'GET') {
      const id = p.slice('/api/activity/'.length);
      if (!/^\d+$/.test(id)) return json(res, 400, { error: 'Gecersiz aktivite' });
      state.settings.strava = await S.refreshIfNeeded(state.settings.strava);
      save(state);
      return json(res, 200, await S.fetchActivityDetail(state.settings.strava, id));
    }

    if (p === '/api/strava/sync' && req.method === 'POST') {
      state.settings.strava = await S.refreshIfNeeded(state.settings.strava);
      save(state);
      const acts = await S.fetchActivities(state.settings.strava, state.settings.athlete.weightKg);
      const byId = new Map(state.activities.map((a) => [a.id, a]));
      for (const a of acts) byId.set(a.id, a);
      state.activities = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
      save(state);
      return json(res, 200, { count: acts.length, snapshot: snap() });
    }

    if (p === '/api/logs' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.date) return json(res, 400, { error: 'Tarih gerekli' });
      const cur = state.logs[body.date] || {};
      state.logs[body.date] = { ...cur, ...body, meals: body.meals ?? cur.meals ?? [] };
      save(state);
      return json(res, 200, { day: dayCalories({ ...state }, body.date) });
    }

    if (p === '/api/calories' && req.method === 'GET') {
      const date = url.searchParams.get('date') || todayISO();
      return json(res, 200, dayCalories({ ...state }, date));
    }

    // ---- statik dosyalar ----
    const file = path.join(PUBLIC, p === '/' ? 'index.html' : p);
    if (!file.startsWith(PUBLIC)) return json(res, 403, { error: 'Yasak' });
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type });
      return fs.createReadStream(file).pipe(res);
    }

    json(res, 404, { error: 'Bulunamadi' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: e.message });
  }
});

function cryptoId() {
  return Math.random().toString(36).slice(2, 10);
}

server.listen(PORT, () => {
  console.log(`Tri Plan hazir: http://localhost:${PORT}`);
  console.log(`Zwift klasoru: ${ZF.findZwiftDir(state.settings.zwiftDir) || 'bulunamadi'}`);
});
