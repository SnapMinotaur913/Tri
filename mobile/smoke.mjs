// mobile/api-local.js bundle'inin sahte tarayici ortaminda duman testi.
// Kullanim: ./android/build-apk.sh sonrasinda `node mobile/smoke.mjs`
globalThis.window = globalThis;
globalThis.location = {
  href: 'https://app.tri.local/index.html?strava_code=TESTCODE',
  search: '?strava_code=TESTCODE',
  pathname: '/index.html',
  replace: () => {},
};
globalThis.history = { replaceState: () => {} };
globalThis.document = { addEventListener() {}, getElementById() { return null; } };
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
// Strava baglantisi onceden yapilmis varsayilir (Kaydet butonuyla girilmis)
mem.set('tri-plan-state', JSON.stringify({ settings: { strava: { clientId: 'CID', clientSecret: 'SEC' } } }));

// Firebase ag cagrilari testte yerinde karsilanir (gercek hesap acilmasin).
const nodeFetch = globalThis.fetch;
const fbUsers = new Map();
const fbRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('identitytoolkit.googleapis.com')) {
    const body = JSON.parse(opts.body || '{}');
    if (u.includes('accounts:signUp')) {
      if (fbUsers.has(body.email)) return fbRes({ error: { message: 'EMAIL_EXISTS' } }, 400);
      fbUsers.set(body.email, body.password);
      return fbRes({ localId: 'uid-smoke', email: body.email, idToken: 'T', refreshToken: 'R' });
    }
    if (u.includes('accounts:signInWithPassword')) {
      if (fbUsers.get(body.email) !== body.password) return fbRes({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400);
      return fbRes({ localId: 'uid-smoke', email: body.email, displayName: 'Ada' });
    }
    return fbRes({});
  }
  return nodeFetch(url, opts);
};

const savedFiles = [];
const stravaCalls = [];
globalThis.TriPlan = {
  saveFile: (name, b64) => { savedFiles.push({ name, b64 }); return true; },
  // Java koprusu: token ve aktivite cagrilari
  stravaFetch: (url, method, body, headers) => {
    // Java metodu String bekler; obje gecerse WebView kopru hatasi verir.
    if (typeof body !== 'string' || typeof headers !== 'string') throw new Error('Kopru parametreleri String olmali');
    stravaCalls.push({ url, method, body, headers });
    if (url.includes('/oauth/token')) {
      return '200\n{"access_token":"AT","refresh_token":"RT","expires_in":21600,"athlete":{"id":42}}';
    }
    if (url.includes('/athlete/activities')) return '200\n[]';
    return '404\n{}';
  },
};

await import('../android/build/assets/api-local.js');
await new Promise((r) => setTimeout(r, 20)); // OAuth degisiminin bitmesini bekle

const api = async (path, method = 'GET', body) => {
  const res = await globalThis.fetch(path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, data: await res.json() };
};
const assert = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } };

// 1) OAuth geri donusu: ?strava_code= token'a cevrildi ve kaydedildi
let st = JSON.parse(mem.get('tri-plan-state'));
assert(st.settings.strava.refreshToken === 'RT', 'strava refresh token kaydedildi, got ' + st.settings.strava.refreshToken);
assert(st.settings.strava.accessToken === 'AT', 'strava access token');
assert(st.settings.strava.clientId === 'CID', 'clientId korundu');
const tokenCall = stravaCalls.find((c) => c.url.includes('/oauth/token'));
assert(tokenCall && tokenCall.method === 'POST', 'token istegi POST');
assert(String(tokenCall.body).includes('grant_type=authorization_code'), 'token istegi form govde');
assert(String(tokenCall.headers).includes('application/x-www-form-urlencoded'), 'token istegi form basligi');

// 2) baslangic durumu
let r = await api('/api/state');
assert(r.status === 200, 'state 200');
assert(r.data.settings.athlete.ftp === 250, 'varsayilan FTP');
assert(r.data.stravaConnected === true, 'bagli rozeti');
assert(r.data.settings.strava.sinceDate === '2026-08-01', 'strava baslangic tarihi');
assert(Array.isArray(r.data.settings.equipment), 'ekipman listesi');
assert(r.data.raceCalendar && r.data.raceCalendar.length >= 80, '2027 yaris takvimi');
assert(r.data.bikeZones && r.data.bikeZones.length === 6, 'bisiklet bolgeleri');

// 2b) hesap: kayit, cikis, hatali giris, giris
r = await api('/api/auth/register', 'POST', { name: 'Ada', email: 'ada@ornek.com', password: 'gizli123' });
assert(r.status === 200 && r.data.auth.user.email === 'ada@ornek.com', 'kayit oldu');
assert(!JSON.stringify(r.data).includes('passHash') && !JSON.stringify(r.data).includes('gizli123'), 'sifre disari sizmaz');
r = await api('/api/auth/register', 'POST', { name: 'Ada', email: 'ada@ornek.com', password: 'baska123' });
assert(r.status === 400, 'ayni e-posta reddedildi');
r = await api('/api/auth/logout', 'POST', {});
assert(r.status === 200 && r.data.auth.user === null, 'cikis yapildi');
r = await api('/api/auth/login', 'POST', { email: 'ada@ornek.com', password: 'yanlis' });
assert(r.status === 400, 'hatali sifre reddedildi');
r = await api('/api/auth/login', 'POST', { email: 'ada@ornek.com', password: 'gizli123' });
assert(r.status === 200 && r.data.auth.user.email === 'ada@ornek.com', 'giris yapildi');
assert(JSON.parse(mem.get('tri-plan-state')).auth.users.length === 1, 'hesap kalici');

// 3) plan olustur
r = await api('/api/plan', 'POST', {});
assert(r.status === 200 && r.data.plan.weeks.length === 26, '26 hafta plan');
assert(r.data.plan.weeks[0].sessions.length >= 3, 'ilk hafta en az 3 antrenman');
const planStart = r.data.plan.start;

// 4) yaris ekle -> plan yeniden uretilir, baslangic korunur
r = await api('/api/races', 'POST', { date: '2027-05-16', name: 'Istanbul Maraton', priority: 'A', sport: 'run', distance: 'Maraton' });
assert(r.status === 200 && r.data.races.length === 1, 'yaris eklendi');
assert(r.data.plan.start === planStart, 'yaris eklemek plan baslangicini korur, got ' + r.data.plan.start);
assert(r.data.races[0].sport === 'run' && r.data.races[0].distance === 'Maraton', 'kosu yarisi kaydedildi');
assert(r.data.nextRace && r.data.nextRace.days > 0, 'nextRace gun sayisi');
const post = r.data.plan.weeks.find((w) => w.monday === '2027-05-17');
assert(post && post.recovery && post.postRace === 'A', 'A yarisi sonrasi toparlanma haftasi');

// 4b) gunluk kontrol, antrenman islemleri, yaris beslenmesi
r = await api('/api/checkins', 'POST', { date: '2026-12-09', sleep: 2, mood: 3, rpe: 8, note: 'test' });
assert(r.data.checkins['2026-12-09'].sleep === 2, 'kontrol kaydi');
const sid = r.data.plan.weeks[0].sessions[0].id;
r = await api('/api/sessions/done', 'POST', { id: sid, done: true });
assert(r.data.plan.weeks[0].sessions.find((s) => s.id === sid).done === true, 'elle tamam');
r = await api('/api/sessions/done', 'POST', { id: sid, done: false });
assert(r.data.plan.weeks[0].sessions.find((s) => s.id === sid).done === false, 'isaret kalkti');
r = await api('/api/sessions/skip', 'POST', { id: sid, skip: true });
assert(r.data.plan.weeks[0].sessions.find((s) => s.id === sid).skipped === true, 'atlandi');
r = await api('/api/sessions/skip', 'POST', { id: sid, skip: false });
assert(!r.data.plan.weeks[0].sessions.find((s) => s.id === sid).skipped, 'atlama geri alindi');
r = await api('/api/sessions/move', 'POST', { id: sid, to: '2026-12-20' });
assert(!r.data.plan.weeks[0].sessions.some((s) => s.id === sid), 'tasinan oturum eski haftadan cikti');
assert(r.data.plan.weeks[1].sessions.some((s) => s.id === sid && s.date === '2026-12-20'), 'tasindi, hedef haftada');
assert(r.data.fueling.length === 1 && Array.isArray(r.data.fueling[0].lines), 'yaris beslenmesi');
assert(r.data.strength === null || typeof r.data.strength.id === 'string', 'kuvvet rutini');

// 5) test kaydi -> FTP guncellenir
r = await api('/api/tests', 'POST', { kind: 'bike', avgWatts: 300 });
assert(r.data.settings.athlete.ftp === 285, 'FTP 300*0.95=285, got ' + r.data.settings.athlete.ftp);

// 6) beslenme logu
r = await api('/api/logs', 'POST', { date: '2026-12-07', meals: [{ name: 'Test', kcal: 650 }] });
assert(r.data.day.meals.length === 1 && r.data.day.meals[0].kcal === 650, 'ogun kaydi');

// 6b) ekipman settings uzerinden kaydedilir
r = await api('/api/settings', 'POST', { equipment: [{ id: 'e1', name: 'Kask', type: 'bike', status: 'have', note: '' }] });
assert(r.data.settings.equipment.length === 1 && r.data.settings.equipment[0].name === 'Kask', 'ekipman kaydi');

// 7) Strava senkronizasyonu Java koprusu uzerinden calisir
r = await api('/api/strava/sync', 'POST', {});assert(r.status === 200 && r.data.count === 0, 'sync 200, 0 aktivite (bos sayfa)');
assert(r.data.snapshot.stravaConnected === true, 'sync sonrasi bagli');
const after = Math.floor(new Date('2026-08-01T00:00:00Z').getTime() / 1000);
assert(stravaCalls.some((c) => c.url.includes('/athlete/activities') && c.url.includes(`after=${after}`)), '1 Agustos sonrasi istendi');

// 8) Zwift export -> bridge'e .zwo dosyalari gonderilir
r = await api('/api/zwift/export', 'POST', { from: 0, to: 1 });
assert(r.status === 200 && r.data.count > 0, 'en az 1 .zwo, got ' + r.data.count);
assert(r.data.dir === 'İndirilenler', 'dir etiketi');
const xml = Buffer.from(savedFiles[0].b64, 'base64').toString('utf8');
assert(xml.includes('<workout_file>') && xml.includes('<sportType>bike</sportType>'), 'gecerli zwo XML');

// 9) localStorage'a kaydedildi
const stored = JSON.parse(mem.get('tri-plan-state'));
assert(stored.races.length === 1, 'kalici depolama');
assert(stored.settings.equipment.length === 1, 'ekipman kalici');

// 10) bilinmeyen yol -> 404
r = await api('/api/olmayan');
assert(r.status === 404, '404');

console.log('Mobil API duman testi: TUMU GECTI (' + savedFiles.length + ' zwo, strava OK)');
