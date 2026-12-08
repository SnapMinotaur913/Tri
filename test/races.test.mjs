import test from 'node:test';
import assert from 'node:assert/strict';
import { TR_RACES_2027 } from '../lib/races-tr.js';
import { snapshot } from '../lib/snapshot.js';
import { defaults } from '../lib/defaults.js';

test('2027 Turkiye yaris takvimi sirali ve gecerli', () => {
  assert.ok(TR_RACES_2027.length >= 80, `en az 80 yaris, got ${TR_RACES_2027.length}`);
  let prev = '';
  for (const r of TR_RACES_2027) {
    assert.match(r.date, /^2027-\d{2}-\d{2}$/);
    assert.ok(r.date >= prev, `${r.date} sirali olmali`);
    prev = r.date;
    assert.ok(['road', 'trail', 'ultra', 'bike'].includes(r.cat), `${r.name}: gecersiz tur`);
    for (const k of ['name', 'place', 'dist']) assert.ok(r[k], `${r.name}: ${k} eksik`);
  }
});

test('takvim ocak-aralik 2027 araliginda', () => {
  assert.equal(TR_RACES_2027[0].date.slice(0, 7), '2027-01');
  assert.equal(TR_RACES_2027.at(-1).date.slice(0, 7), '2027-12');
});

test('snapshot takvimi ve bisiklet bolgelerini tasir', () => {
  const s = snapshot(defaults());
  assert.equal(s.raceCalendar.length, TR_RACES_2027.length);
  assert.equal(s.bikeZones.length, 6);
  assert.ok(Array.isArray(s.settings.equipment));
});
