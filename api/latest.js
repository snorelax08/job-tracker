// Public on purpose, for the phone widget: only facts from public job postings. No name, status or note.
import { cutoff } from '../lib/jobs.js';
import { read } from '../lib/store.js';
const TRACKS = ['ai', 'apm', 'sde'];
export async function GET() {
  const { jobs } = await read(), open = jobs.filter(j => j.date >= cutoff()).sort((a, b) => b.date.localeCompare(a.date) || (b.addedAt || 0) - (a.addedAt || 0));
  // How many openings each day has, by kind of role, newest day first.
  const days = [...new Set(open.map(j => j.date))].map(date => ({ date, ...Object.fromEntries(TRACKS.map(t => [t, open.filter(j => j.date === date && j.track === t).length])) }));
  // The newest 20 of each kind, so that every filter of the widget has jobs to show.
  const top = new Set(TRACKS.flatMap(t => open.filter(j => j.track === t).slice(0, 20)));
  return Response.json({ total: open.length, days, jobs: open.filter(j => top.has(j)).map(({ role, company, location, link, date, track }) => ({ role, company, location, link, date, track })) }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300' } });
}
