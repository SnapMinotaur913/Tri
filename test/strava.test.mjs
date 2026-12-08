import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchActivities, exchangeCode } from '../lib/strava.js';

const mock = (body) => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: true, json: async () => body };
  };
  return calls;
};

test('strava 1 Agustos 2026 sonrasini ister', async () => {
  const calls = mock([]);
  await fetchActivities({ accessToken: 'x' }, 75);
  const after = Math.floor(new Date('2026-08-01T00:00:00Z').getTime() / 1000);
  assert.ok(calls[0].includes(`after=${after}`), calls[0]);
});

test('strava ozet alanlari detay icin eslenir', async () => {
  mock([{
    id: 42,
    start_date_local: '2026-08-02T10:00:00Z',
    sport_type: 'Ride',
    name: 'Gran Fondo',
    moving_time: 3600,
    distance: 100000,
    average_watts: 200,
    weighted_average_watts: 230,
    average_heartrate: 140,
    max_heartrate: 170,
    total_elevation_gain: 1200,
    kilojoules: 700,
  }]);
  const [a] = await fetchActivities({ accessToken: 'x' }, 75);
  assert.equal(a.sport, 'bike');
  assert.equal(a.date, '2026-08-02');
  assert.equal(a.npWatts, 230);
  assert.equal(a.avgHr, 140);
  assert.equal(a.maxHr, 170);
  assert.equal(a.elevationM, 1200);
  assert.equal(a.kcal, 700);
});

test('token istegi form olarak gonderilir', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, json: async () => ({ access_token: 'a' }) };
  };
  await exchangeCode({ clientId: '1', clientSecret: 's' }, 7777, 'CODE');
  const { init } = calls[0];
  assert.match(init.headers['Content-Type'], /x-www-form-urlencoded/);
  assert.match(String(init.body), /grant_type=authorization_code/);
  assert.match(String(init.body), /code=CODE/);
});

test('kosu aktivitesi run olarak eslenir', async () => {
  mock([{ id: 43, start_date_local: '2026-08-03T10:00:00Z', sport_type: 'Run', name: 'Kosu', moving_time: 1800, distance: 5000 }]);
  const [a] = await fetchActivities({ accessToken: 'x' }, 75);
  assert.equal(a.sport, 'run');
});
