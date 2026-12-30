// Public on purpose, for the phone widget: only facts from public job postings. No name, status or note.
import { cutoff } from '../lib/jobs.js';
import { read } from '../lib/store.js';
export async function GET() {
  const { jobs } = await read(), open = jobs.filter(j => j.date >= cutoff()).sort((a, b) => b.date.localeCompare(a.date) || (b.addedAt || 0) - (a.addedAt || 0));
  return Response.json({ total: open.length, jobs: open.slice(0, 30).map(({ role, company, location, link, date, track }) => ({ role, company, location, link, date, track })) }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300' } });
}
