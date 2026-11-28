// Starts GitHub sign-in for the portfolio dashboard (/admin).
// Needs two Vercel environment variables: GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.
const crypto = require('crypto');

module.exports = (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) { res.statusCode = 500; return res.end('GITHUB_CLIENT_ID is not set in Vercel.'); }
  const state = crypto.randomBytes(16).toString('hex');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const redirect = `https://${host}/api/callback`;
  res.setHeader('Set-Cookie', `decap_state=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  res.statusCode = 302;
  res.setHeader('Location',
    'https://github.com/login/oauth/authorize?' + new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, scope: 'public_repo,read:user', state
    }));
  res.end();
};
