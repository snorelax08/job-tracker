import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
const need = k => { const v = process.env[k]; if (!v) throw new Error(k + ' is not set'); return v; };
const sha = s => createHash('sha256').update(String(s)).digest();
export const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const sign = what => createHmac('sha256', need('SECRET')).update(what).digest('hex');
export const agentKey = () => sign('agent');
export const passcodeOk = p => same(p, need('PASSCODE'));
export const cookie = () => `session=${sign('session:' + need('PASSCODE'))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`;
export const isOwner = req => {
  const c = /(?:^|;\s*)session=([0-9a-f]+)/.exec(req.headers.get('cookie') || '');
  return !!c && same(c[1], sign('session:' + need('PASSCODE')));
};
// Who may add jobs: the owner's AI agent with its key, or this repository's own GitHub workflow with GitHub's signed token.
const keys = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));
export async function mayAdd(req) {
  if (isOwner(req)) return true;
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!t) return false;
  if (!t.includes('.')) return same(t, agentKey());
  try {
    const { payload } = await jwtVerify(t, keys, { issuer: 'https://token.actions.githubusercontent.com', audience: 'job-tracker' });
    return payload.repository === need('REPO') && payload.ref === 'refs/heads/main';
  } catch { return false; }
}
export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
