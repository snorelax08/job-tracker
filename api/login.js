import { cookie, json, passcodeOk } from '../lib/auth.js';
export async function POST(req) {
  const { passcode } = await req.json().catch(() => ({}));
  if (!passcodeOk(String(passcode ?? '').trim().toLowerCase())) { await new Promise(r => setTimeout(r, 800)); return json({ error: 'Wrong passcode' }, 401); }
  return json({ ok: true }, 200, { 'Set-Cookie': cookie() });
}
