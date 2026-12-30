import * as webpush from 'web-push';
import { read, update } from './store.js';
export async function notify(jobs) {
  if (!jobs.length || !process.env.VAPID_PRIVATE) return 0;
  webpush.setVapidDetails(process.env.SITE_URL, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  const one = jobs.length === 1, j = jobs[0];
  const msg = JSON.stringify({ title: one ? j.role : jobs.length + ' new openings', body: one ? [j.company, j.location].filter(Boolean).join(' · ') : jobs.slice(0, 3).map(x => x.company + ': ' + x.role).join('\n') });
  const { subs } = await read(), gone = [];
  let sent = 0;
  await Promise.all(subs.map(s => webpush.sendNotification(s, msg, { TTL: 86400, urgency: 'high', timeout: 8000 }).then(() => sent++, e => { if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.endpoint); else console.error('push failed', e.statusCode || e.message); })));
  if (gone.length) await update(d => { d.subs = d.subs.filter(s => !gone.includes(s.endpoint)); });
  return sent;
}
