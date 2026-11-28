// Finishes GitHub sign-in and hands the token to the dashboard window, never to any other site.
module.exports = async (req, res) => {
  const url = new URL(req.url, 'https://x');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('decap_state='));
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const origin = `https://${host}`;

  let status = 'error', payload = { error: 'Sign-in failed. Close this window and try again.' };
  if (code && state && cookie && cookie.slice('decap_state='.length) === state) {
    try {
      const r = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code, redirect_uri: `${origin}/api/callback`
        })
      });
      const data = await r.json();
      if (data.access_token) { status = 'success'; payload = { token: data.access_token, provider: 'github' }; }
    } catch (e) { /* keep error */ }
  }

  const msg = JSON.stringify(`authorization:github:${status}:${JSON.stringify(payload)}`);
  res.setHeader('Set-Cookie', 'decap_state=; Path=/api; Max-Age=0');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><meta charset="utf-8"><title>Signing in…</title><body><p>Signing in…</p><script>
(function () {
  var target = ${JSON.stringify(origin)};
  function done(e) {
    if (e.origin !== target) return;
    window.opener.postMessage(${msg}, target);
    window.removeEventListener('message', done);
  }
  window.addEventListener('message', done);
  if (window.opener) window.opener.postMessage('authorizing:github', target);
})();
</script></body>`);
};
