import test from 'node:test';
import assert from 'node:assert/strict';
import proxy from '../api/proxy.js';
import callback from '../api/strava-callback.js';

async function call(handler, { method = 'POST', url = '/api/proxy', body, headers = {} } = {}) {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    end(v) { this.body = v; },
  };
  await handler({ method, url, body, headers }, res);
  return res;
}

test('proxy yalnizca Strava adresini kabul eder', async () => {
  const res = await call(proxy, { body: { url: 'https://example.com/x' } });
  assert.equal(res.statusCode, 400);
});

test('proxy istegi Strava yanitiyle dondurur', async () => {
  let seen;
  globalThis.fetch = async (url, init) => {
    seen = { url, init };
    return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const res = await call(proxy, {
    body: { url: 'https://www.strava.com/api/v3/athlete', method: 'GET', headers: { Authorization: 'Bearer x' } },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, '{"ok":1}');
  assert.equal(seen.url, 'https://www.strava.com/api/v3/athlete');
  assert.equal(seen.init.headers.Authorization, 'Bearer x');
});

test('callback kodu uygulamaya tasir', async () => {
  const res = await call(callback, {
    method: 'GET',
    url: '/api/strava-callback?code=ABC',
    headers: { host: 'tri.vercel.app', 'x-forwarded-proto': 'https' },
  });
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.Location, 'https://tri.vercel.app/index.html?strava_code=ABC');
});

test('callback hata nedenini tasir', async () => {
  const res = await call(callback, {
    method: 'GET',
    url: '/api/strava-callback?error=access_denied&error_description=Izin%20yok',
    headers: { host: 'tri.vercel.app', 'x-forwarded-proto': 'https' },
  });
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.Location, 'https://tri.vercel.app/index.html?strava=error&reason=Izin%20yok');
});
