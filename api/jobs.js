import { json, mayAdd, isOwner } from '../lib/auth.js';
import { clean, merge } from '../lib/jobs.js';
import { notify } from '../lib/push.js';
import { update } from '../lib/store.js';
const known = new Set(); // ids this instance has already handled, to save storage reads
// POST {jobs: [{link, role, company, date?, location?, ...}]} adds new openings and notifies the phone.
export async function POST(req) {
  if (!await mayAdd(req)) return json({ error: 'Not allowed' }, 401);
  const body = await req.json().catch(() => null), list = Array.isArray(body?.jobs) ? body.jobs.slice(0, 200) : null;
  if (!list) return json({ error: 'Send {"jobs": [...]}' }, 400);
  const good = list.map(clean).filter(Boolean), unseen = good.filter(j => !known.has(j.id));
  let added = [];
  if (unseen.length) await update(d => { added = merge(d, unseen); return added.length ? true : false; });
  for (const j of good) known.add(j.id);
  const notified = isOwner(req) ? 0 : await notify(added);
  return json({ received: list.length, unusable: list.length - good.length, added: added.length, notified });
}
