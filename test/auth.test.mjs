import test from 'node:test';
import assert from 'node:assert/strict';
import { register, login, logout, publicUser } from '../lib/auth.js';
import { mapAuthError } from '../lib/firebase.js';
import { defaults } from '../lib/defaults.js';
import { snapshot } from '../lib/snapshot.js';

const base = () => defaults();
const ok = (data) => ({ ok: true, status: 200, json: async () => data });
const bad = (message) => ({ ok: false, status: 400, json: async () => ({ error: { message } }) });

function stubFetch(handler) {
  const orig = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body || '{}') });
    return handler(url, JSON.parse(opts.body || '{}'));
  };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}

const signedUp = (url) => url.includes('accounts:signUp')
  ? ok({ localId: 'uid-1', email: 'ada@ornek.com', idToken: 'T', refreshToken: 'R' })
  : ok({});

test('gecersiz alanlar aga cikmadan reddedilir', async () => {
  const s = base();
  await assert.rejects(register(s, { name: 'A', email: 'a@b.com', password: '123456' }), /Ad/);
  await assert.rejects(register(s, { name: 'Ada', email: 'bozuk', password: '123456' }), /e-posta/);
  await assert.rejects(register(s, { name: 'Ada', email: 'a@b.com', password: '123' }), /6 karakter/);
  await assert.rejects(login(s, { email: 'bozuk', password: '123456' }), /e-posta/);
});

test('kayit Firebase signUp cagirir ve oturumu kaydeder', async () => {
  const s = base();
  const f = stubFetch(signedUp);
  try {
    const u = await register(s, { name: 'Ada', email: 'Ada@Ornek.com ', password: 'gizli123' });
    assert.equal(u.email, 'ada@ornek.com');
    assert.equal(u.name, 'Ada');
    assert.equal(s.auth.current, 'uid-1');
    assert.equal(s.settings.athlete.name, 'Ada');
    const signUp = f.calls.find((c) => c.url.includes('accounts:signUp'));
    assert.match(signUp.url, /accounts:signUp\?key=AIzaSy/);
    assert.equal(signUp.body.email, 'ada@ornek.com');
    assert.equal(signUp.body.password, 'gizli123');
    assert.ok(!JSON.stringify(s).includes('gizli123'), 'sifre saklanmaz');
  } finally { f.restore(); }
});

test('var olan e-posta Turkce hataya cevrilir', async () => {
  const s = base();
  const f = stubFetch(() => bad('EMAIL_EXISTS'));
  try {
    await assert.rejects(register(s, { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' }), /Bu e-posta/);
    assert.equal(s.auth.current, null);
  } finally { f.restore(); }
});

test('giris hesabi dogrular, cikis oturumu kapatir', async () => {
  const s = base();
  let f = stubFetch(() => bad('INVALID_LOGIN_CREDENTIALS'));
  try {
    await assert.rejects(login(s, { email: 'ada@ornek.com', password: 'yanlis' }), /hatalı/);
  } finally { f.restore(); }

  f = stubFetch(() => ok({ localId: 'uid-2', email: 'ada@ornek.com', displayName: 'Ada Yılmaz' }));
  try {
    const u = await login(s, { email: 'ADA@ornek.com', password: 'gizli123' });
    assert.equal(u.name, 'Ada Yılmaz');
    assert.equal(f.calls[0].body.email, 'ada@ornek.com');
  } finally { f.restore(); }

  logout(s);
  assert.equal(publicUser(s.auth), null);
});

test('ag hatasi anlasilir mesaj verir', async () => {
  const s = base();
  const f = stubFetch(() => { throw new TypeError('fetch failed'); });
  try {
    await assert.rejects(login(s, { email: 'ada@ornek.com', password: 'gizli123' }), /İnternet/);
  } finally { f.restore(); }
});

test('hata kodlari eslenir', () => {
  assert.match(mapAuthError('WEAK_PASSWORD : Password should be at least 6 characters'), /6 karakter/);
  assert.match(mapAuthError('TOO_MANY_ATTEMPTS_TRY_LATER'), /Çok fazla/);
  assert.match(mapAuthError('BILINMEYEN'), /Tekrar dene/);
});

test('eski yerel hesap oturumu gecersiz sayilir', () => {
  const s = base();
  s.auth.users.push({ id: 'old', name: 'Ada', email: 'ada@ornek.com', salt: 'x', passHash: 'y' });
  s.auth.current = 'old';
  assert.equal(publicUser(s.auth), null);
});

test('ozet kullanici listesini disari vermez', async () => {
  const s = base();
  const f = stubFetch(signedUp);
  try {
    await register(s, { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' });
  } finally { f.restore(); }
  const snap = snapshot(s);
  assert.equal(snap.auth.user.email, 'ada@ornek.com');
  assert.equal(snap.auth.users, undefined);
});
