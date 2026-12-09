// Hesap islemleri: Firebase Authentication (e-posta + sifre).
// Sunucu (server.js) ve telefon (mobile/api-local.js) ayni kodu kullanir.
// Yerelde yalnizca oturum bilgisi tutulur; sifre bu projede saklanmaz.

import { signUp, signIn, removeAccount } from './firebase.js';

const norm = (email) => String(email || '').trim().toLowerCase();
const isEmail = (mail) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail);

export function publicUser(auth) {
  const u = (auth?.users || []).find((x) => x.id === auth.current);
  // passHash: onceki surumun yerel hesabi; Firebase oturumu sayilmaz.
  return u && !u.passHash ? { id: u.id, name: u.name, email: u.email } : null;
}

function checkCredentials({ name, email, password }, withName) {
  if (withName && String(name || '').trim().length < 2) throw new Error('Adını yaz.');
  if (!isEmail(norm(email))) throw new Error('Geçerli bir e-posta yaz.');
  if (String(password || '').length < 6) throw new Error('Şifre en az 6 karakter olmalı.');
}

function remember(state, user) {
  const auth = state.auth;
  const name = String(user.name || '').trim();
  const rec = { id: user.id, name, email: norm(user.email) };
  const i = auth.users.findIndex((u) => u.id === rec.id);
  if (i >= 0) auth.users[i] = rec;
  else auth.users.push(rec);
  auth.current = rec.id;
  if (name && !state.settings.athlete.name) state.settings.athlete.name = name;
}

export async function register(state, { name, email, password }) {
  checkCredentials({ name, email, password }, true);
  remember(state, await signUp({ name: String(name).trim(), email: norm(email), password }));
  return publicUser(state.auth);
}

export async function login(state, { email, password }) {
  checkCredentials({ email, password }, false);
  remember(state, await signIn({ email: norm(email), password }));
  return publicUser(state.auth);
}

export function logout(state) {
  state.auth.current = null;
}

// Hesap silme: sifre ile yeniden giris yapilir, Firebase hesabi silinir.
// Cagiran taraf yerel veriyi sifirlar.
export async function deleteAccount(state, password) {
  const u = publicUser(state.auth);
  if (!u) throw new Error('Oturum yok.');
  const { idToken } = await signIn({ email: u.email, password: String(password || '') });
  await removeAccount(idToken);
}
