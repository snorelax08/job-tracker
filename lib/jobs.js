export const day = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(t);
export const cutoff = () => day(Date.now() - 2 * 864e5);
// Same as idOf in public/index.html: the key of a job's status.
export const idOf = s => { let a = 5381, b = 52711; for (const c of s) { a = (a * 33 ^ c.charCodeAt(0)) >>> 0; b = (b * 31 + c.charCodeAt(0)) >>> 0; } return a.toString(36) + b.toString(36); };
export function titleTrack(t) {
  t = t.toLowerCase();
  if (/\b(ai|ml|llm|genai|machine learning|data scien\w*|computer vision|deep learning|nlp)\b/.test(t)) return 'ai';
  return /software|sde\b|developer|back.?end|full.?stack|front.?end|devops|\bqa\b|security/.test(t) ? 'sde' : 'apm';
}
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
export const jobId = link => { const m = /linkedin\.com\/jobs\/view\/(?:[^/?]*-)?(\d+)/.exec(link); if (m) return 'li' + m[1]; const k = /indeed\.com\/.*[?&]jk=([0-9a-f]+)/i.exec(link); return k ? 'in' + k[1].toLowerCase() : link.split(/[?#]/)[0].replace(/\/$/, '').toLowerCase(); };
// Checks one incoming job. Returns the clean job, or null when it is unusable or too old.
export function clean(j) {
  const link = str(j?.link, 600), role = str(j?.role, 160), company = str(j?.company, 100), date = str(j?.date, 10) || day();
  if (!/^https:\/\/\S+$/i.test(link) || !role || !company || !/^\d{4}-\d\d-\d\d$/.test(date) || date < cutoff() || date > day()) return null;
  return { id: jobId(link), link, role, company, date, location: str(j.location, 120), experience: str(j.experience, 80), pay: str(j.pay, 60), note: str(j.note, 200),
    applyBy: /^\d{4}-\d\d-\d\d$/.test(j.applyBy) ? j.applyBy : '', track: ['ai', 'apm', 'sde'].includes(j.track) ? j.track : titleTrack(role), checkYears: j.checkYears === true, good: j.good === true, addedAt: Date.now() };
}
const pair = j => (j.company + '|' + j.role).toLowerCase().replace(/[^a-z0-9|]/g, '');
// Adds the jobs that are not listed yet to d.jobs and returns them. Drops month-old ones that were never applied to.
export function merge(d, incoming) {
  const ids = new Set(d.jobs.map(j => j.id)), pairs = new Set(d.jobs.map(pair)), added = [];
  for (const j of incoming) if (!ids.has(j.id) && !pairs.has(pair(j))) { ids.add(j.id); pairs.add(pair(j)); added.push(j); }
  const old = day(Date.now() - 30 * 864e5);
  if (added.length) d.jobs = [...added, ...d.jobs].filter(j => j.date >= old || ['Applied', 'Interview'].includes(d.marks[idOf(j.id)]?.status));
  return added;
}
