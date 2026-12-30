// One JSON document {jobs, marks, subs} in a private Vercel Blob store (a local file when testing).
import { get, put } from '@vercel/blob';
import { readFile, writeFile } from 'node:fs/promises';
const FILE = process.env.STORE_FILE;
async function load(useCache = false) {
  if (FILE) { try { return { data: JSON.parse(await readFile(FILE, 'utf8')) }; } catch { return { data: null }; } }
  const r = await get('data.json', { access: 'private', useCache });
  // A larger reply arrives compressed, with a weak ETag (W/"..."), which a conditional write never matches.
  return r ? { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag.replace(/^W\//, '') } : { data: null };
}
const fresh = () => ({ jobs: [], marks: {}, subs: [] });
export const read = async cached => (await load(cached)).data ?? fresh();
// Applies change(data) and saves. If another request saved in between, reads again and repeats.
export async function update(change) {
  for (let i = 0; ; i++) {
    const { data, etag } = await load(), d = data ?? fresh();
    const result = change(d);
    if (result === false) return false;
    const body = JSON.stringify(d);
    try {
      if (FILE) await writeFile(FILE, body);
      else await put('data.json', body, { access: 'private', contentType: 'application/json', addRandomSuffix: false, ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}) });
      return result;
    } catch (e) { if (i === 4) throw e; await new Promise(r => setTimeout(r, 100 * 2 ** i)); }
  }
}
