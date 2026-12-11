import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlan, regeneratePlan } from '../lib/plan.js';
import { describeStep } from '../lib/zones.js';
import { toZwo } from '../lib/zwo.js';
import { defaults } from '../lib/store.js';
import { tssOf, bikeSweetSpot, bikeVo2 } from '../lib/workouts.js';

const settings = { ...defaults().settings, planWeeks: 12, weeklyHoursStart: 8 };
const races = [{ id: '1', name: 'A', date: '2027-06-01', priority: 'A' }];

test('her 4. hafta toparlanma ve hacim %40 duser', () => {
  const plan = generatePlan(settings, races, '2026-12-07');
  for (let i = 3; i < plan.weeks.length; i += 4) {
    assert.equal(plan.weeks[i].recovery, true, `hafta ${i} toparlanma olmali`);
    const prev = plan.weeks[i - 1].targetHours;
    assert.ok(Math.abs(plan.weeks[i].targetHours - prev * 0.6) < 0.15, `hafta ${i} hacmi %60 olmali`);
  }
});

test('toparlanma haftasinda guc kademesi ayni kalir', () => {
  const plan = generatePlan(settings, races, '2026-12-07');
  for (let i = 3; i < plan.weeks.length; i += 4) {
    assert.equal(plan.weeks[i].level, plan.weeks[i - 1].level);
  }
});

test('yukleme haftalarinda guc kademesi artar', () => {
  const plan = generatePlan(settings, races, '2026-12-07');
  assert.ok(plan.weeks[1].level > plan.weeks[0].level);
  assert.ok(plan.weeks[2].level > plan.weeks[1].level);
});

test('haftalik hacim blok icinde artar', () => {
  const plan = generatePlan(settings, races, '2026-12-07');
  assert.ok(plan.weeks[1].targetHours > plan.weeks[0].targetHours);
  assert.ok(plan.weeks[2].targetHours > plan.weeks[1].targetHours);
});

test('plan her hafta bisiklet, kosu ve yuzme icerir', () => {
  const plan = generatePlan(settings, races, '2026-12-07');
  for (const w of plan.weeks) {
    const sports = new Set(w.sessions.map((s) => s.sport));
    assert.ok(sports.has('bike') && sports.has('run') && sports.has('swim'), w.monday);
  }
});

test('watt hedefi FTP yuzdesinden hesaplanir', () => {
  const st = { kind: 'ftp', name: 'x', minutes: 10, low: 0.9, high: 0.9 };
  const d = describeStep(st, { ftp: 300 });
  assert.equal(d.powerLow, 270);
  assert.equal(d.target, '270 W');
});

test('zwo guc degerleri FTP orani olarak yazilir', () => {
  const s = { title: 'Test', date: '2026-12-08', steps: [
    { name: 'Isınma', minutes: 10, kind: 'ftp', low: 0.45, high: 0.7, ramp: true },
    { name: 'Eşik', minutes: 10, kind: 'ftp', low: 0.95, high: 1.0 },
  ] };
  const xml = toZwo(s);
  assert.match(xml, /<Warmup Duration="600" PowerLow="0.45" PowerHigh="0.7"\/>/);
  assert.match(xml, /<SteadyState Duration="600" Power="0.975"\/>/);
  assert.match(xml, /<sportType>bike<\/sportType>/);
});

test('tss sure ve yogunlukla artar', () => {
  const short = bikeSweetSpot(60, 0);
  const long = bikeSweetSpot(90, 2);
  assert.ok(tssOf(long.steps) > tssOf(short.steps));
});

test('vo2max araligi FTP ustunde kalir', () => {
  const w = bikeVo2(60, 2);
  const work = w.steps.filter((s) => !s.ramp && s.low >= 1.1);
  assert.ok(work.length >= 3);
});

test('plan yeniden uretilirken baslangic haftasi korunur', () => {
  const state = { settings, races: [], plan: generatePlan(settings, [], '2026-10-05') };
  const again = regeneratePlan(state);
  assert.equal(again.start, '2026-10-05');
  assert.equal(again.weeks[0].monday, '2026-10-05');
});

test('A yarisi sonrasi hafta toparlanma olur ve kalite icermez', () => {
  const r = [{ id: 'a', name: 'A Yaris', date: '2027-01-18', priority: 'A', sport: 'run' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const raceWeek = plan.weeks.find((w) => w.monday === '2027-01-18');
  const post = plan.weeks.find((w) => w.monday === '2027-01-25');
  assert.equal(post.recovery, true, 'yaris sonrasi hafta toparlanma');
  assert.equal(post.postRace, 'A');
  const qualityKinds = ['sweetspot', 'threshold', 'vo2', 'test'];
  const afterRace = raceWeek.sessions.filter((s) => s.date > '2027-01-18');
  assert.ok(afterRace.length > 0, 'yaris sonrasi gunler var');
  assert.ok(!afterRace.some((s) => qualityKinds.includes(s.kind)), 'yaris sonrasi kalite yok');
  assert.ok(!post.sessions.some((s) => qualityKinds.includes(s.kind)), 'toparlanma haftasinda kalite yok');
  const prior = plan.weeks[0].targetHours;
  assert.ok(post.targetHours < prior * 0.6, `A sonrasi hacim ${post.targetHours}`);
});

test('bisiklet yarisi haftasinda kosu hacmi duser', () => {
  const r = [{ id: 'b', name: 'Gran Fondo', date: '2027-01-12', priority: 'A', sport: 'bike' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const wk = plan.weeks.find((w) => w.race);
  assert.ok(wk, 'yaris haftasi bulundu');
  const mins = (w, sport) => w.sessions.filter((s) => s.sport === sport).reduce((s, x) => s + x.minutes, 0);
  assert.ok(mins(wk, 'run') < mins(plan.weeks[0], 'run'), 'kosu hacmi dustu');
  assert.ok(!wk.sessions.some((s) => s.date === '2027-01-12'), 'yaris gunu bos');
});

test('kosu yarisi haftasinda bisiklet hacmi duser', () => {
  const r = [{ id: 'r', name: 'Maraton', date: '2027-01-12', priority: 'A', sport: 'run' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const wk = plan.weeks.find((w) => w.race);
  assert.ok(wk, 'yaris haftasi bulundu');
  const mins = (w, sport) => w.sessions.filter((s) => s.sport === sport).reduce((s, x) => s + x.minutes, 0);
  assert.ok(mins(wk, 'bike') < mins(plan.weeks[0], 'bike'), 'bisiklet hacmi dustu');
});

test('takvime eklenen B yarisi haftayi taper yapar', () => {
  const r = [{ id: 'b', name: 'B Yaris', date: '2026-12-16', priority: 'B', sport: 'run' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const wk = plan.weeks.find((w) => w.monday === '2026-12-14');
  assert.equal(wk.phase, 'taper');
  assert.equal(wk.race.name, 'B Yaris');
  assert.ok(Math.abs(wk.targetHours - 5.3) < 0.15, `taper hacmi ${wk.targetHours}`);
  assert.ok(!wk.sessions.some((s) => s.date === '2026-12-16'), 'yaris gunu bos');
  assert.notEqual(plan.weeks[2].phase, 'taper', 'yarissiz hafta normal');
});

test('A yarisi haftasi daha derin taper olur', () => {
  const r = [{ id: 'a', name: 'A Yaris', date: '2026-12-19', priority: 'A', sport: 'run' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const wk = plan.weeks.find((w) => w.monday === '2026-12-14');
  assert.equal(wk.phase, 'taper');
  assert.ok(Math.abs(wk.targetHours - 3.9) < 0.15, `A taper hacmi ${wk.targetHours}`);
});

test('C yarisi hacmi korur, faz degismez', () => {
  const r = [{ id: 'c', name: 'C Yaris', date: '2026-12-16', priority: 'C', sport: 'run' }];
  const plan = generatePlan(settings, r, '2026-12-07');
  const wk = plan.weeks.find((w) => w.monday === '2026-12-14');
  assert.equal(wk.phase, plan.weeks[1].phase);
  assert.ok(wk.targetHours > 7, `C hacmi ${wk.targetHours}`);
  assert.ok(!wk.sessions.some((s) => s.date === '2026-12-16'), 'yaris gunu bos');
});
