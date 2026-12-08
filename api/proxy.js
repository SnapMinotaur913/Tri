// Tarayici Strava API'ye CORS nedeniyle dogrudan gidemez.
// Bu fonksiyon istegi Strava'ya iletir ve yaniti aynen dondurur.
const ALLOWED = 'https://www.strava.com/';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST gerekli' });

  let body = req.body;
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body.url !== 'string' || !body.url.startsWith(ALLOWED)) {
    return send(res, 400, { error: 'Gecersiz adres' });
  }

  try {
    const r = await fetch(body.url, {
      method: body.method || 'GET',
      headers: body.headers || {},
      body: body.body || undefined,
    });
    res.statusCode = r.status;
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(await r.text());
  } catch (e) {
    send(res, 502, { error: e.message });
  }
}

function send(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}
