// Node 20+, no dependencies. Offline by default.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function summarize(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Expected a non-empty JSON array');
  let timeouts = 0, missing = 0, different = 0;
  const times = [], failures = {};
  for (const r of rows) {
    if (!r || !Number.isSafeInteger(r.status) ||
        !(r.status === 0 || (r.status >= 100 && r.status <= 599)) ||
        !Number.isFinite(r.ms) || r.ms < 0 || typeof r.text !== 'boolean' ||
        (r.timeout !== undefined && (typeof r.timeout !== 'boolean' || (r.timeout && r.status !== 0))) ||
        (r.requested != null && typeof r.requested !== 'string') ||
        (r.returned != null && typeof r.returned !== 'string')) throw Error('Invalid sample. See sample.json');
    const ok = r.status >= 200 && r.status < 300 && r.text;
    if (!ok) {
      const reason = r.timeout ? 'timeout' : !r.status ? 'network' :
        r.status >= 200 && r.status < 300 ? 'no_text' : 'HTTP_' + r.status;
      failures[reason] = (failures[reason] || 0) + 1;
      if (r.timeout) timeouts++;
      continue;
    }
    times.push(r.ms);
    if (!r.returned || !r.requested) missing++;
    else if (r.requested !== r.returned) different++;
  }
  times.sort((a,b) => a-b);
  const n = times.length;
  return {
    attempts: rows.length, validText: n, timeouts, failures,
    successPercent: +(n / rows.length * 100).toFixed(4),
    medianMs: !n ? null : (times[Math.floor((n-1)/2)] + times[Math.floor(n/2)]) / 2,
    p95Ms: n ? times[Math.ceil(.95*n)-1] : null,
    under20ValidSamples: n < 20, differentIds: different, missingIds: missing
  };
}

export async function once(env, send = fetch) {
  const model = env.MODEL?.trim();
  if (!model || !env.API_KEY || !env.CHAT_URL) throw Error('Set MODEL, CHAT_URL and API_KEY');
  const url = new URL(env.CHAT_URL);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !url.pathname.endsWith('/chat/completions')) throw Error('Use a trusted HTTPS Chat Completions URL without credentials or query');
  const start = performance.now();
  const signal = AbortSignal.timeout(30000);
  const elapsed = () => Math.round(performance.now() - start);
  try {
    const response = await send(url, {
      signal, redirect:'manual', method:'POST',
      headers:{Authorization:'Bearer '+env.API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({model,messages:[{role:'user',content:'Reply only with OK'}],max_tokens:32,stream:false})
    });
    let data;
    if (response.ok) {
      try { data = await response.json(); } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    } else await response.body?.cancel();
    const value = data?.choices?.[0]?.message?.content;
    return {status:response.status, ms:elapsed(), text:typeof value==='string' && !!value.trim(),
      requested:model, returned:typeof data?.model==='string' ? data.model : null};
  } catch {
    return {status:0, ms:elapsed(), text:false, timeout:signal.aborted};
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = process.argv[2];
    if (process.argv.length !== 3) throw Error('node check.mjs sample.json | --live');
    const samples = input === '--live' ? [await once(process.env)] :
      JSON.parse(await readFile(input, 'utf8'));
    console.log(JSON.stringify(summarize(samples), null, 2));
  } catch {
    console.error('Check JSON format or --live settings. See README.md.');
    process.exitCode = 1;
  }
}
