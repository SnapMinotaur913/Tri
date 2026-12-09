import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256, hashPassword, register, login, logout, publicUser } from '../lib/auth.js';
import { defaults } from '../lib/defaults.js';
import { snapshot } from '../lib/snapshot.js';

const base = () => defaults();

test('sha256 bilinen vektorleri verir', () => {
  assert.equal(sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.notEqual(hashPassword('abc', 'x'), hashPassword('abc', 'y'));
});

test('kayit hesabi olusturur ve sifreyi duz metin saklamaz', () => {
  const s = base();
  const u = register(s, { name: 'Ada', email: 'Ada@Ornek.com', password: 'gizli123' });
  assert.equal(u.email, 'ada@ornek.com');
  assert.equal(s.auth.users.length, 1);
  assert.equal(s.auth.current, u.id);
  assert.ok(!JSON.stringify(s.auth).includes('gizli123'));
  assert.equal(s.settings.athlete.name, 'Ada');
});

test('ayni e-posta ikinci kez kayit olamaz', () => {
  const s = base();
  register(s, { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' });
  assert.throws(() => register(s, { name: 'Bora', email: 'ADA@ornek.com', password: 'baska123' }), /e-posta/);
  assert.equal(s.auth.users.length, 1);
});

test('gecersiz kayit alanlari reddedilir', () => {
  const s = base();
  assert.throws(() => register(s, { name: 'A', email: 'a@b.com', password: '123456' }), /Ad/);
  assert.throws(() => register(s, { name: 'Ada', email: 'bozuk', password: '123456' }), /e-posta/);
  assert.throws(() => register(s, { name: 'Ada', email: 'a@b.com', password: '123' }), /6 karakter/);
});

test('giris sifreyi dogrular, cikis oturumu kapatir', () => {
  const s = base();
  register(s, { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' });
  logout(s);
  assert.equal(publicUser(s.auth), null);
  assert.throws(() => login(s, { email: 'ada@ornek.com', password: 'yanlis' }), /hatalı/);
  assert.throws(() => login(s, { email: 'yok@ornek.com', password: 'gizli123' }), /hatalı/);
  const u = login(s, { email: '  ADA@ornek.com ', password: 'gizli123' });
  assert.equal(u.name, 'Ada');
});

test('ozet sifre hashlerini disari vermez', () => {
  const s = base();
  register(s, { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' });
  const snap = snapshot(s);
  assert.equal(snap.auth.user.email, 'ada@ornek.com');
  assert.equal(snap.auth.users, undefined);
  assert.ok(!JSON.stringify(snap).includes('passHash'));
});
