const { createHash, randomBytes } = require('node:crypto');

const providers = ['google', 'azure', 'x', 'facebook'];

function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  const origin = process.env.AUTH_APP_ORIGIN;
  if (!url || !key || !origin) return null;
  try {
    return { url: new URL(url).origin, key, redirect: new URL('/?social=callback', origin).href };
  } catch {
    return null;
  }
}

async function listProviders(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const settings = config();
    if (!settings) return res.json({ providers: [] });
    const response = await fetch(`${settings.url}/auth/v1/settings`, {
      headers: { apikey: settings.key }, signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error();
    const { external } = await response.json();
    res.json({ providers: providers.filter(provider => external?.[provider] === true) });
  } catch {
    res.status(503).json({ error: 'Social sign-in is temporarily unavailable.' });
  }
}

function startSocial(req, res) {
  const settings = config();
  if (!settings) return res.status(503).json({ error: 'Social sign-in is unavailable.' });
  const { provider } = req.body;
  if (!providers.includes(provider)) return res.status(400).json({ error: 'Choose a supported provider.' });
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL(`${settings.url}/auth/v1/authorize`);
  url.searchParams.set('provider', provider);
  url.searchParams.set('redirect_to', settings.redirect);
  url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
  url.searchParams.set('code_challenge_method', 's256');
  if (provider === 'azure') url.searchParams.set('scopes', 'email');
  res.set('Cache-Control', 'no-store').json({ url: url.href, verifier });
}

// Verify the one-time code before taking the app's database write lock.
async function verifySocial(req, res, next) {
  const settings = config();
  if (!settings) return res.status(503).json({ error: 'Social sign-in is unavailable.' });
  const { code, verifier } = req.body;
  if (typeof code !== 'string' || !code || code.length > 1024 ||
      typeof verifier !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) {
    return res.status(400).json({ error: 'Start sign-in again in this tab.' });
  }
  try {
    const response = await fetch(`${settings.url}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: { apikey: settings.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return res.status(401).json({ error: 'The sign-in request expired. Please try again.' });
    const { user } = await response.json();
    if (!user?.id || !user.identities?.some(identity => providers.includes(identity.provider))) {
      return res.status(401).json({ error: 'The provider could not confirm your identity.' });
    }
    req.socialIdentity = {
      subject: `${settings.url}/${user.id}`,
      email: user.email_confirmed_at ? user.email || '' : '',
      name: String(user.user_metadata?.full_name || user.user_metadata?.name || '').slice(0, 120),
    };
    next();
  } catch {
    res.status(503).json({ error: 'Could not reach the sign-in provider. Please try again.' });
  }
}

module.exports = { listProviders, startSocial, verifySocial };
