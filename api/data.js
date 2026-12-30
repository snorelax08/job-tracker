import { agentKey, isOwner, json } from '../lib/auth.js';
import { read, update } from '../lib/store.js';
const STATUSES = ['Not applied', 'Applied', 'Interview', 'Rejected', 'Skipped'];
export async function GET(req) {
  if (!isOwner(req)) return json({ error: 'Sign in' }, 401);
  const { jobs, marks } = await read();
  return json({ jobs, marks, agentKey: agentKey(), vapid: process.env.VAPID_PUBLIC || '' });
}
// {id, status, at}: the status of one job
export async function POST(req) {
  if (!isOwner(req)) return json({ error: 'Sign in' }, 401);
  const { id, status, at } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || !/^[a-z0-9]{2,20}$/.test(id) || !STATUSES.includes(status)) return json({ error: 'Bad status' }, 400);
  await update(d => { d.marks[id] = { status, at: String(at).slice(0, 10) }; });
  return json({ ok: true });
}
