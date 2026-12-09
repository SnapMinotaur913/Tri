// Varsayilan uygulama durumu. Saf JS: dosya sistemi veya ag gerektirmez,
// boylece hem sunucu hem telefon (APK) tarafinda kullanilabilir.

export function defaults() {
  return {
    settings: {
      athlete: {
        name: '',
        weightKg: 75,
        heightCm: 178,
        age: 35,
        sex: 'm',
        ftp: 250,            // bisiklet FTP, watt
        runPaceSec: 300,     // esik kosu temposu, saniye/km
        cssSec100: 115,      // kritik yuzme hizi, saniye/100m
      },
      weeklyHoursStart: 8,
      startDate: null,       // planin ilk pazartesisi
      planWeeks: 26,
      zwiftDir: null,        // bos ise otomatik bulunur
      strava: { clientId: '', clientSecret: '', accessToken: null, refreshToken: null, expiresAt: 0, sinceDate: '2026-08-01' },
      equipment: [],         // [{ id, name, type, status, note }]
    },
    races: [],
    plan: null,
    logs: {},
    activities: [],
    tests: [],
    checkins: {},      // { 'YYYY-MM-DD': { sleep, mood, rpe, note } }
    manualDone: [],    // Strava disinda "yaptim" isaretlenen antrenman id'leri
    adjustments: {},   // { [sessionId]: { action: 'skip' | 'move', to } }
    auth: { users: [], current: null }, // Firebase ile dogrulanir (lib/auth.js)
  };
}

export function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (saved[k] === undefined) continue;
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      base[k] = merge(base[k], saved[k]);
    } else {
      base[k] = saved[k];
    }
  }
  return base;
}
