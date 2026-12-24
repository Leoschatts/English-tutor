// Private proxy between the app and the Anthropic API. The API key lives only here.
// Secrets: ANTHROPIC_API_KEY, APP_TOKEN. Variables: ALLOWED_ORIGIN, DAILY_LIMIT, WEB_DAILY_LIMIT.
// Optional KV binding EF_KV: daily caps and cloud backup. Without it both are off.
const MODELS = { quick: 'claude-haiku-5-5', default: 'claude-sonnet-5-5', complex: 'claude-sonnet-5-5' };
const MAX_INPUT = 60000, MAX_SYSTEM = 20000, MAX_SCHEMA = 12000, MAX_BACKUP = 2_000_000;

function cors(env, req) {
  const o = req.headers.get('origin') || '';
  const allowed = String(env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, ''); // tolerate a trailing slash
  const ok = !!allowed && o === allowed;
  return { ok, headers: {
    'access-control-allow-origin': ok ? o : 'null',
    'access-control-allow-headers': 'content-type, x-app-token',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-max-age': '86400', 'vary': 'origin'
  } };
}
const json = (obj, status, headers) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
const dayKey = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); // Brasília day

// Counts are approximate (KV is not transactional); fine as a spending guard for one person.
async function overLimit(env, kind) {
  if (!env.EF_KV) return false;
  const lim = kind === 'web' ? +(env.WEB_DAILY_LIMIT || 8) : +(env.DAILY_LIMIT || 200);
  const key = `count:${kind}:${dayKey()}`;
  const n = +(await env.EF_KV.get(key)) || 0;
  if (n >= lim) return true;
  await env.EF_KV.put(key, String(n + 1), { expirationTtl: 172800 });
  return false;
}

async function sample(req, env, h) {
  let b; try { b = await req.json(); } catch { return json({ error: 'bad_request' }, 400, h); }
  const input = typeof b.input === 'string' ? b.input : '';
  const system = typeof b.system === 'string' ? b.system : '';
  const schema = b.schema && typeof b.schema === 'object' ? b.schema : null;
  const web = b.webSearch === true;
  if (!input || input.length > MAX_INPUT || system.length > MAX_SYSTEM) return json({ error: 'bad_input' }, 400, h);
  if (schema && (JSON.stringify(schema).length > MAX_SCHEMA || schema.type !== 'object')) return json({ error: 'bad_schema' }, 400, h);
  if (await overLimit(env, 'all')) return json({ error: 'daily_limit' }, 429, h);
  if (web && await overLimit(env, 'web')) return json({ error: 'daily_limit' }, 429, h);

  const messages = [{ role: 'user', content: input }];
  const body = { model: MODELS[b.modelTier] || MODELS.default, max_tokens: web || schema ? 2500 : 1500, messages };
  // The fixed part is cached for 5 minutes: later turns of a session pay about a tenth for it.
  if (system) body.system = [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }];
  if (web) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }];
  else if (schema) {
    body.tools = [{ name: 'respond', description: 'Send your answer in this exact shape.', input_schema: schema }];
    body.tool_choice = { type: 'tool', name: 'respond' };
  }

  let text = '', out = null, truncated = false; const sources = [];
  // Auth: x-api-key first; some key types (e.g. user-linked) need a Bearer header instead.
  let auth = { 'x-api-key': env.ANTHROPIC_API_KEY };
  const call = () => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...auth },
    body: JSON.stringify(body)
  });
  try {
    for (let round = 0; round < 6; round++) {
      let r = await call();
      if (r.status === 401 && auth['x-api-key']) { auth = { authorization: 'Bearer ' + env.ANTHROPIC_API_KEY }; r = await call(); }
      if (r.status === 400 && body.tool_choice) { // structured reply refused: fall back to plain JSON text
        const why = await r.text(); console.log('schema refused, falling back', why.slice(0, 500));
        delete body.tool_choice; delete body.tools; r = await call();
      }
      if (r.status === 429) return json({ error: 'rate_limited' }, 429, h);
      if (!r.ok) {
        let detail = ''; try { const e = await r.json(); detail = (e.error && (e.error.type + ': ' + e.error.message)) || ''; } catch { /* ignore */ }
        console.log('upstream error', r.status, detail);
        return json({ error: 'upstream', status: r.status, detail: detail.slice(0, 300) }, 502, h);
      }
      const j = await r.json();
      const content = Array.isArray(j.content) ? j.content : [];
      for (const blk of content) {
        if (blk.type === 'text') text += blk.text || '';
        if (blk.type === 'tool_use' && blk.name === 'respond' && blk.input && typeof blk.input === 'object') out = blk.input;
        if (blk.type === 'web_search_tool_result' && Array.isArray(blk.content))
          for (const s of blk.content) if (s && /^https:\/\//.test(s.url || '') && sources.length < 8) sources.push({ url: s.url, title: String(s.title || '').slice(0, 120) });
      }
      if (j.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content }); continue; } // long search: continue it
      truncated = j.stop_reason === 'max_tokens';
      if (truncated && !web && body.max_tokens < 5000) { // cut off mid-answer: ask again with more room
        console.log('truncated at', body.max_tokens, 'retrying');
        body.max_tokens = 5000; text = ''; out = null; continue;
      }
      break;
    }
  } catch (e) { console.log('upstream unreachable', String(e)); return json({ error: 'upstream_unreachable' }, 502, h); }
  return json(out ? { json: out, text: '', truncated, sources } : { text, truncated, sources }, 200, h);
}

// ---- voice (ElevenLabs) ----
// Secret ELEVENLABS_API_KEY. Optional vars: ELEVEN_MODEL (default eleven_v3), TTS_DAILY_CHARS (default 25000).
const MAX_TTS = 700;
async function ttsOver(env, n) {
  if (!env.EF_KV) return false;
  const lim = +(env.TTS_DAILY_CHARS || 25000), key = `count:ttschars:${dayKey()}`;
  const used = +(await env.EF_KV.get(key)) || 0;
  if (used + n > lim) return true;
  await env.EF_KV.put(key, String(used + n), { expirationTtl: 172800 });
  return false;
}
async function tts(req, env, h) {
  if (!env.ELEVENLABS_API_KEY) return json({ error: 'voice_off' }, 501, h);
  let b; try { b = await req.json(); } catch { return json({ error: 'bad_request' }, 400, h); }
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, MAX_TTS) : '';
  const voice = typeof b.voiceId === 'string' && /^[A-Za-z0-9]{8,40}$/.test(b.voiceId) ? b.voiceId : '';
  if (!text || !voice) return json({ error: 'bad_input' }, 400, h);
  if (await ttsOver(env, text.length)) return json({ error: 'daily_limit' }, 429, h);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'xi-api-key': env.ELEVENLABS_API_KEY, accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: env.ELEVEN_MODEL || 'eleven_v3' })
  });
  if (!r.ok) {
    let detail = ''; try { const e = await r.json(); detail = JSON.stringify(e.detail || e).slice(0, 300); } catch { /* ignore */ }
    console.log('tts error', r.status, detail);
    return json({ error: 'voice_upstream', status: r.status, detail }, 502, h);
  }
  return new Response(r.body, { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', ...h } });
}
async function voices(env, h) {
  if (!env.ELEVENLABS_API_KEY) return json({ error: 'voice_off' }, 501, h);
  const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY } });
  if (!r.ok) return json({ error: 'voice_upstream', status: r.status }, 502, h);
  const j = await r.json();
  const list = (Array.isArray(j.voices) ? j.voices : []).map(v => ({
    id: v.voice_id, name: String(v.name || '').slice(0, 60), gender: (v.labels && v.labels.gender) || '',
    accent: (v.labels && v.labels.accent) || '', desc: String((v.labels && (v.labels.description || v.labels.descriptive)) || v.description || '').slice(0, 80),
    preview: /^https:\/\//.test(v.preview_url || '') ? v.preview_url : ''
  })).filter(v => v.id);
  return json({ voices: list }, 200, h);
}

async function backup(req, env, h) {
  if (!env.EF_KV) return json({ error: 'backup_off' }, 501, h);
  if (req.method === 'GET') {
    const v = await env.EF_KV.get('backup');
    return v ? json(JSON.parse(v), 200, h) : json({ error: 'none' }, 404, h);
  }
  const raw = await req.text();
  if (raw.length > MAX_BACKUP) return json({ error: 'too_large' }, 413, h);
  let b; try { b = JSON.parse(raw); } catch { return json({ error: 'bad_request' }, 400, h); }
  if (typeof b.data !== 'string' || !b.data.includes('"english-sessions"')) return json({ error: 'bad_backup' }, 400, h);
  const prev = await env.EF_KV.get('backup');
  if (prev) await env.EF_KV.put('backup:prev', prev); // one step of undo
  const at = new Date().toISOString();
  await env.EF_KV.put('backup', JSON.stringify({ data: b.data, at }));
  return json({ ok: true, at }, 200, h);
}

export default {
  async fetch(req, env) {
    const c = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: c.ok ? 204 : 403, headers: c.headers });
    if (!c.ok) return json({ error: 'forbidden_origin' }, 403, c.headers);
    if (!env.APP_TOKEN || !env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 500, c.headers);
    if (!safeEqual(req.headers.get('x-app-token'), env.APP_TOKEN)) return json({ error: 'unauthorized' }, 401, c.headers);
    const path = new URL(req.url).pathname;
    if (path === '/v1/sample' && req.method === 'POST') return sample(req, env, c.headers);
    if (path === '/v1/backup' && (req.method === 'GET' || req.method === 'PUT')) return backup(req, env, c.headers);
    if (path === '/v1/tts' && req.method === 'POST') return tts(req, env, c.headers);
    if (path === '/v1/voices' && req.method === 'GET') return voices(env, c.headers);
    return json({ error: 'not_found' }, 404, c.headers);
  }
};
