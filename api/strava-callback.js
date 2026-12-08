// Strava OAuth geri donusu: kodu uygulama sayfasina tasir.
// Token degisimi tarayicida /api/proxy uzerinden yapilir.
export default function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const url = new URL(req.url, `${proto}://${host}`);
  const code = url.searchParams.get('code');
  const reason = url.searchParams.get('error_description') || url.searchParams.get('error');

  let query = code ? 'strava_code=' + encodeURIComponent(code) : 'strava=error';
  if (!code && reason) query += '&reason=' + encodeURIComponent(reason);

  res.statusCode = 302;
  res.setHeader('Location', `${proto}://${host}/index.html?${query}`);
  res.end();
}
