// Strava OAuth ve aktivite senkronizasyonu.

const API = 'https://www.strava.com/api/v3';
const OAUTH = 'https://www.strava.com/oauth/token';

export function redirectUri(port) {
  return `http://localhost:${port}/api/strava/callback`;
}

export function authorizeUrl(cfg, port) {
  const p = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri(port),
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'activity:read_all',
  });
  return `https://www.strava.com/oauth/authorize?${p}`;
}

export async function exchangeCode(cfg, port, code) {
  const res = await fetch(OAUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) throw new Error(`Strava token hatasi: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function refreshIfNeeded(cfg) {
  if (!cfg.refreshToken) throw new Error('Strava baglantisi yok');
  if (cfg.expiresAt && cfg.expiresAt > Date.now() / 1000 + 120) return cfg;
  const res = await fetch(OAUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`Strava yenileme hatasi: ${res.status} ${await res.text()}`);
  const t = await res.json();
  return { ...cfg, accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: t.expires_in + Math.floor(Date.now() / 1000) };
}

function mapSport(t) {
  if (!t) return null;
  if (/Ride/i.test(t)) return 'bike';
  if (/Run/i.test(t)) return 'run';
  if (/Swim/i.test(t)) return 'swim';
  return null;
}

// Detay cagrisi yapmadan ozet veriden kalori tahmini.
export function estimateKcal(a, weightKg) {
  if (a.calories) return Math.round(a.calories);
  const hours = (a.moving_time || 0) / 3600;
  if (a.sport_type && /Ride/i.test(a.sport_type) && a.kilojoules) return Math.round(a.kilojoules);
  const met = { run: 10, swim: 8, bike: 8 }[mapSport(a.sport_type)] || 7;
  return Math.round(met * weightKg * hours);
}

export async function fetchActivities(cfg, weightKg, sinceDate = null) {
  // Varsayilan: 1 Agustos 2026'dan itibaren tum gecmis. cfg.sinceDate ile degisir.
  const since = sinceDate || cfg.sinceDate || '2026-08-01';
  const after = Math.floor(new Date(since + 'T00:00:00Z').getTime() / 1000);
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const url = `${API}/athlete/activities?after=${after}&per_page=100&page=${page}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${cfg.accessToken}` } });
    if (!res.ok) throw new Error(`Strava aktivite hatasi: ${res.status} ${await res.text()}`);
    const batch = await res.json();
    for (const a of batch) {
      out.push({
        id: a.id,
        date: (a.start_date_local || a.start_date).slice(0, 10),
        sport: mapSport(a.sport_type),
        name: a.name,
        movingSec: a.moving_time,
        distanceM: a.distance,
        avgWatts: a.average_watts || null,
        npWatts: a.weighted_average_watts || null,
        avgHr: a.average_heartrate || null,
        maxHr: a.max_heartrate || null,
        elevationM: a.total_elevation_gain || null,
        kcal: estimateKcal(a, weightKg),
      });
    }
    if (batch.length < 100) break;
  }
  return out.filter((a) => a.sport);
}

// Tek aktivite detayi: Strava araliklari (laps) grafik icin dondurulur.
export async function fetchActivityDetail(cfg, id) {
  const res = await fetch(`${API}/activities/${id}`, {
    headers: { Authorization: `Bearer ${cfg.accessToken}` },
  });
  if (!res.ok) throw new Error(`Strava detay hatasi: ${res.status}`);
  const a = await res.json();
  return {
    maxWatts: a.max_watts || null,
    laps: (a.laps || []).map((l) => ({
      name: l.name,
      minutes: Math.round((l.moving_time || 0) / 60),
      distanceM: l.distance || null,
      avgWatts: l.average_watts || null,
      avgHr: l.average_heartrate || null,
    })),
  };
}

// En iyi 20 dk NP'den kaba FTP tahmini (Zwift surusleri icin anlamli).
export function ftpSuggestion(activities, currentFtp) {
  const rides = activities.filter((a) => a.sport === 'bike' && a.npWatts && a.movingSec >= 1100 && a.movingSec <= 2700);
  if (!rides.length) return null;
  const best = rides.sort((a, b) => b.npWatts - a.npWatts)[0];
  const ftp = Math.round(best.npWatts * 0.95);
  return { ftp, from: best.date, name: best.name, current: currentFtp };
}
