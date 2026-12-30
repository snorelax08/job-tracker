import { isOwner, json } from '../lib/auth.js';
import { notify } from '../lib/push.js';
import { update } from '../lib/store.js';
// POST {subscription} turns alerts on for this device and sends a test alert.
export async function POST(req) {
  if (!isOwner(req)) return json({ error: 'Sign in' }, 401);
  const { subscription: s } = await req.json().catch(() => ({}));
  if (!/^https:\/\//.test(s?.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return json({ error: 'Bad subscription' }, 400);
  await update(d => { d.subs = [...d.subs.filter(x => x.endpoint !== s.endpoint), { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }].slice(-5); });
  return json({ sent: await notify([{ role: 'Alerts are on', company: 'You will hear about new openings here' }]) });
}
