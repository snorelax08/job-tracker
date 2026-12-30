// Public on purpose, for the phone widget: only facts from public job postings. No name, status or note.
import { waitUntil } from '@vercel/functions';
import { agentKey } from '../lib/auth.js';
import { cutoff } from '../lib/jobs.js';
import { read } from '../lib/store.js';
const TRACKS = ['ai', 'apm', 'sde'];
// The phone widget asks for this all day, so its requests also start the check of the job boards, at most every 15 minutes.
let checked = 0;
function checkBoards() {
  if (!process.env.VERCEL || Date.now() - checked < 78e4) return;
  checked = Date.now();
  waitUntil(fetch(process.env.SITE_URL + '/api/boards', { method: 'POST', headers: { Authorization: 'Bearer ' + agentKey() } }).then(async r => console.log('check', r.status, await r.text()), e => console.error('check failed', e.message)));
}
export async function GET() {
  checkBoards();
  const { jobs } = await read(), open = jobs.filter(j => j.date >= cutoff()).sort((a, b) => b.date.localeCompare(a.date) || (b.addedAt || 0) - (a.addedAt || 0));
  // How many openings each day has, by kind of role, newest day first.
  const days = [...new Set(open.map(j => j.date))].map(date => ({ date, ...Object.fromEntries(TRACKS.map(t => [t, open.filter(j => j.date === date && j.track === t).length])) }));
  // The newest 20 of each kind, so that every filter of the widget has jobs to show.
  const top = new Set(TRACKS.flatMap(t => open.filter(j => j.track === t).slice(0, 20)));
  return Response.json({ total: open.length, days, jobs: open.filter(j => top.has(j)).map(({ role, company, location, link, date, track }) => ({ role, company, location, link, date, track })) }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=900' } });
}
