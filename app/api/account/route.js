import { NextResponse } from 'next/server';
import { backend } from '../../../server/provider.mjs';
import { ticket } from '../../../server/security.mjs';
import { AccountError } from '../../../server/account.mjs';

export const runtime = 'nodejs';
const cookie = '__Host-sc-session',
  challenge = '__Host-sc-verify';
const options = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };
function json(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
export async function GET() {
  // Only readiness information, never environment values, user data or exception details.
  try {
    const { ready } = backend();
    await ready();
    return json({ history: true, email: Boolean(process.env.RESEND_API_KEY) });
  } catch (error) {
    const reason = [401, 403, 404, 503].includes(error.status)
      ? 'gateway ' + error.status
      : 'configuration or transport';
    console.warn('Statement Check readiness', reason);
    return json({ history: false, email: Boolean(process.env.RESEND_API_KEY) }, 503);
  }
}
async function payload(req) {
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json' || !req.body) return null;
  const reader = req.body.getReader(),
    parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > 150000) return null;
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    return null;
  }
}
export async function POST(req) {
  const origin = req.headers.get('origin');
  if (
    !origin ||
    origin !== (process.env.VERCEL ? 'https://' + req.headers.get('host') : req.nextUrl.origin) ||
    (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin')
  )
    return json({ error: 'Please return to Statement Check and try again.' }, 403);
  const body = await payload(req);
  if (!body || typeof body.action !== 'string') return json({ error: 'Check your request.' }, 400);
  const token = req.cookies.get(cookie)?.value;
  if (body.action === 'status' && !token) return json({ signedIn: false });
  try {
    const { service } = backend(origin, req.headers.get('x-vercel-oidc-token'));
    if (body.action === 'start') {
      if (!process.env.RESEND_API_KEY)
        return json({ error: 'Email sign-in is being set up. You can still explore the samples.' }, 503);
      const { nonce, flow } = await service.start(
        body.email,
        req.headers.get('x-vercel-forwarded-for')?.split(',')[0] || 'local',
        body.upload === true,
      );
      const res = json({ sent: true, flow });
      res.cookies.set(challenge, nonce, { ...options, maxAge: 600 });
      return res;
    }
    if (body.action === 'verify') {
      const raw = await service.verify(
        body.email,
        body.code,
        req.cookies.get(challenge)?.value,
        body.upload === true,
      );
      const profile = await service.run(raw, { action: 'status' });
      const res = json(profile);
      res.cookies.set(cookie, raw, options);
      res.cookies.set(challenge, '', { ...options, maxAge: 0 });
      return res;
    }
    // Only the current page has the in-memory guard issued after email proof.
    if (!service.validVisit(token, body.guard))
      return body.action === 'status'
        ? json({ signedIn: false })
        : json({ error: 'Please sign in again.' }, 401);
    const replacement = body.action === 'enable' ? ticket() : null;
    const result = token ? await service.run(token, body, replacement) : null;
    if (!result && body.action !== 'logout') return json({ error: 'Please sign in again.' }, 401);
    const res = json(result ?? { signedIn: false });
    if (replacement) res.cookies.set(cookie, replacement, options);
    if (body.action === 'logout' || (body.action === 'erase' && result?.deleted === true)) {
      res.cookies.set(cookie, '', { ...options, maxAge: 0 });
      res.cookies.set(challenge, '', { ...options, maxAge: 0 });
    }
    return res;
  } catch (e) {
    if (e instanceof AccountError) {
      if (e.status === 401 && body.action === 'status') return json({ signedIn: false });
      return json({ error: e.message }, e.status);
    }
    return json({ error: 'Your account is temporarily unavailable. Please try again.' }, 503);
  }
}
