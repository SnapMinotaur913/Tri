import test from 'node:test';
import assert from 'node:assert/strict';
import { raceFueling, fuelingLines } from '../lib/fueling.js';
import { routineFor, ROUTINES } from '../lib/strength.js';
import { applyAdjustments, markDone, snapshot } from '../lib/snapshot.js';
import { defaults } from '../lib/defaults.js';
import { todayISO } from '../lib/dates.js';

const mini = () => ({
  weeks: [{ sessions: [
    { id: 'a', date: '2026-12-08', sport: 'bike', minutes: 60, done: false },
    { id: 'b', date: '2026-12-09', sport: 'run', minutes: 30, done: false },
  ] }],
});

test('atlanan ve tasinan antrenman plana yansir', () => {
  const plan = applyAdjustments(mini(), { a: { action: 'skip' }, b: { action: 'move', to: '2026-12-10' } });
  const [a, b] = plan.weeks[0].sessions;
  assert.equal(a.skipped, true);
  assert.equal(b.date, '2026-12-10');
});

test('hafta sinirini asan tasima oturumu hedef haftaya yazar', () => {
  const plan = {
    weeks: [
      { monday: '2026-12-07', minutes: 90, tss: 80, sessions: [
        { id: 'a', date: '2026-12-13', sport: 'swim', minutes: 45, tss: 40 },
        { id: 'b', date: '2026-12-08', sport: 'bike', minutes: 45, tss: 40 },
      ] },
      { monday: '2026-12-14', minutes: 0, tss: 0, sessions: [] },
    ],
  };
  applyAdjustments(plan, { a: { action: 'move', to: '2026-12-14' } });
  assert.deepEqual(plan.weeks[0].sessions.map((s) => s.id), ['b']);
  assert.deepEqual(plan.weeks[1].sessions.map((s) => s.id), ['a']);
  assert.equal(plan.weeks[0].minutes, 45);
  assert.equal(plan.weeks[1].minutes, 45);
  assert.equal(plan.weeks[1].tss, 40);
});

test('elle isaretlenen antrenman tamam sayilir', () => {
  const plan = markDone(mini(), [], ['a']);
  assert.equal(plan.weeks[0].sessions[0].done, true);
  assert.equal(plan.weeks[0].sessions[1].done, false);
});

test('70.3 beslenmesi kilo ve suresine gore hesaplanir', () => {
  const f = raceFueling({ sport: 'tri', distance: '70.3' }, { weightKg: 70 });
  assert.equal(f.hours, 5.75);
  assert.equal(f.carbsPerHour, 90);
  assert.equal(f.totalCarbs, 518);
  assert.equal(f.gels, 21);
  assert.equal(f.fluidPerHour, 500);
  assert.equal(f.sodiumPerHour, 600);
  assert.equal(f.bottles, 4);
  assert.equal(f.short, false);
  assert.equal(fuelingLines(f).length, 5);
});

test('agir sporcuda sivi ve sodyum artar', () => {
  const f = raceFueling({ sport: 'tri', distance: 'Ironman' }, { weightKg: 100 });
  assert.equal(f.fluidPerHour, 700);
  assert.equal(f.sodiumPerHour, 800);
  assert.equal(f.totalCarbs, 1150);
  assert.equal(f.preCarbs, 150);
});

test('kisa yarista karbonhidrat hedefi dusuk', () => {
  const f = raceFueling({ sport: 'run', distance: '5K' }, { weightKg: 75 });
  assert.equal(f.short, true);
  assert.equal(f.carbsPerHour, 30);
  assert.match(fuelingLines(f)[0], /3 saat/);
});

test('takvim mesafesi aralikliysa en uzun mesafe alinir', () => {
  const f = raceFueling({ sport: 'run', distance: '10K · 21K' }, { weightKg: 75 });
  assert.equal(f.hours, 2);
  assert.equal(f.carbsPerHour, 60);
  const u = raceFueling({ sport: 'run', distance: '107K' }, { weightKg: 75 });
  assert.equal(u.hours, 11.89);
  assert.equal(u.carbsPerHour, 100);
});

test('kuvvet rutini hafta gunune gore secilir', () => {
  assert.equal(ROUTINES.length, 3);
  assert.equal(routineFor('2026-12-07').id, 'a'); // pazartesi
  assert.equal(routineFor('2026-12-09').id, 'b'); // carsamba
  assert.equal(routineFor('2026-12-13'), null);   // pazar
});

test('ozet kontrol, kuvvet ve yaris beslenmesini tasir', () => {
  const s = defaults();
  s.races = [{ id: 'r1', name: 'Test', date: '2027-05-01', priority: 'A', sport: 'tri', distance: 'Olimpik' }];
  s.checkins = { '2026-12-09': { sleep: 4, mood: 4, rpe: 6, note: '' } };
  const snap = snapshot(s);
  assert.equal(snap.checkins['2026-12-09'].sleep, 4);
  assert.equal(snap.strength?.id ?? null, routineFor(todayISO())?.id ?? null);
  assert.equal(snap.fueling[0].id, 'r1');
  assert.ok(Array.isArray(snap.fueling[0].lines));
});
