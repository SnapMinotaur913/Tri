// Firebase kimlik dogrulama (e-posta + sifre) - SDK'siz REST katmani.
// SDK eklemek tarayici/APK paketini buyutur; Identity Toolkit ayni isi yapar.
// apiKey herkese aciktir, Firebase web uygulamalarinda normaldir.

export const FIREBASE = {
  apiKey: 'AIzaSyDuD7RoSDtTuQBRB9CKBSBxm0APzd7e6mE',
  authDomain: 'receptri.firebaseapp.com',
  projectId: 'receptri',
  storageBucket: 'receptri.firebasestorage.app',
  messagingSenderId: '1091759917802',
  appId: '1:1091759917802:web:a4429ef0033330f613e593',
};

const BASE = 'https://identitytoolkit.googleapis.com/v1/accounts:';

const MESSAGES = {
  EMAIL_EXISTS: 'Bu e-posta ile bir hesap var. Giriş yap.',
  EMAIL_NOT_FOUND: 'E-posta veya şifre hatalı.',
  INVALID_PASSWORD: 'E-posta veya şifre hatalı.',
  INVALID_LOGIN_CREDENTIALS: 'E-posta veya şifre hatalı.',
  INVALID_EMAIL: 'Geçerli bir e-posta yaz.',
  MISSING_PASSWORD: 'Şifreni yaz.',
  WEAK_PASSWORD: 'Şifre en az 6 karakter olmalı.',
  OPERATION_NOT_ALLOWED: 'E-posta/şifre girişi Firebase konsolunda kapalı.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Çok fazla deneme. Biraz sonra tekrar dene.',
  USER_DISABLED: 'Bu hesap kapatılmış.',
  CONFIGURATION_NOT_FOUND: 'Firebase konsolunda Authentication başlat ve E-posta/Şifre yöntemini aç.',
};

export function mapAuthError(code) {
  return MESSAGES[String(code || '').split(' ')[0]] || 'Giriş yapılamadı. Tekrar dene.';
}

async function call(method, body) {
  let res;
  try {
    res = await fetch(`${BASE}${method}?key=${FIREBASE.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('İnternet bağlantısı yok.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error?.message;
    if (/API key not valid/i.test(code || '')) throw new Error('Firebase anahtarı geçersiz.');
    throw new Error(mapAuthError(code));
  }
  return data;
}

export async function signUp({ name, email, password }) {
  const u = await call('signUp', { email, password, returnSecureToken: true });
  await call('update', { idToken: u.idToken, displayName: name, returnSecureToken: false }).catch(() => {});
  return { id: u.localId, email: u.email, name };
}

export async function signIn({ email, password }) {
  const u = await call('signInWithPassword', { email, password, returnSecureToken: true });
  return { id: u.localId, email: u.email, name: u.displayName || '', idToken: u.idToken };
}

export async function removeAccount(idToken) {
  await call('delete', { idToken });
}
