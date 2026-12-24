// Prompt split + cached system prompt, enforced JSON, daily caps and cloud backup.
const path = require('path'), { pathToFileURL } = require('url');
const { ROOT, sleep, ok, E, page, done } = require('./lib');
const fakeKV = () => { const m = new Map(); return { m, get: async k => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); } }; };
const PROF = { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 1, done: {}, onboarded: true, hyp: null, pauseUntil: 0 };

(async () => {
  /* ---------- Worker ---------- */
  const W = (await import(pathToFileURL(path.join(ROOT, 'worker/worker.js')).href)).default;
  const base = { ANTHROPIC_API_KEY: 'sk-test', APP_TOKEN: 'tok', ALLOWED_ORIGIN: 'https://me.github.io' };
  const rq = (p, method, body, hdr = {}) => new Request('https://w.dev' + p, { method, headers: { origin: 'https://me.github.io', 'x-app-token': 'tok', 'content-type': 'application/json', ...hdr }, body: body === undefined ? undefined : JSON.stringify(body) });
  let up = [], sent = [];
  global.fetch = async (u, init) => { sent.push(JSON.parse(init.body)); const r = up.shift() || { body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'x' }] } }; return { status: r.status || 200, ok: (r.status || 200) < 400, json: async () => r.body }; };

  up = [{ body: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'respond', input: { reply: 'Hi', safety: 'none' } }] } }];
  let r = await W.fetch(rq('/v1/sample', 'POST', { input: 'SESSION...', system: 'ROLE...', schema: { type: 'object', properties: { reply: { type: 'string' } } } }), base), j = await r.json();
  const b0 = sent.pop();
  ok('worker: system sent with cache_control', Array.isArray(b0.system) && b0.system[0].text === 'ROLE...' && b0.system[0].cache_control.type === 'ephemeral');
  ok('worker: schema forces the respond tool', b0.tool_choice && b0.tool_choice.name === 'respond' && b0.tools[0].input_schema.type === 'object');
  ok('worker: tool input returned as json', r.status === 200 && j.json && j.json.reply === 'Hi');
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x', schema: { type: 'array' } }), base); ok('worker: rejects non-object schema', r.status === 400);
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x', webSearch: true, schema: { type: 'object' } }), base); const b1 = sent.pop();
  ok('worker: web search wins over schema (no forced tool)', r.status === 200 && b1.tools[0].type === 'web_search_20250305' && !b1.tool_choice);

  // auth fallback and schema fallback
  let hdrs = [];
  const prevFetch = global.fetch;
  global.fetch = async (u, init) => { hdrs.push(init.headers); sent.push(JSON.parse(init.body)); const r = up.shift(); return { status: r.status, ok: r.status < 400, json: async () => r.body, text: async () => JSON.stringify(r.body) }; };
  up = [{ status: 401, body: { error: { type: 'authentication_error', message: 'bad' } } }, { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] } }];
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), base); j = await r.json();
  ok('worker: retries with Bearer after 401', r.status === 200 && j.text === 'ok' && hdrs[1].authorization === 'Bearer sk-test' && !hdrs[1]['x-api-key']);
  hdrs = []; sent = [];
  up = [{ status: 400, body: { error: { type: 'invalid_request_error', message: 'schema' } } }, { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"reply":"hi"}' }] } }];
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x', schema: { type: 'object' } }), base); j = await r.json();
  ok('worker: falls back to plain JSON when the schema is refused', r.status === 200 && j.text === '{"reply":"hi"}' && !sent[1].tool_choice);
  up = [{ status: 404, body: { error: { type: 'not_found_error', message: 'model: x' } } }];
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), base); j = await r.json();
  ok('worker: reports upstream status and reason', r.status === 502 && j.status === 404 && j.detail.includes('not_found_error'));
  hdrs = []; sent = [];
  up = [{ status: 200, body: { stop_reason: 'max_tokens', content: [{ type: 'tool_use', name: 'respond', input: {} }] } }, { status: 200, body: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'respond', input: { reply: 'Full answer', safety: 'none' } }] } }];
  r = await W.fetch(rq('/v1/sample', 'POST', { input: 'x', schema: { type: 'object' } }), base); j = await r.json();
  ok('worker: a cut-off reply is retried with more room', r.status === 200 && j.json && j.json.reply === 'Full answer' && sent[1].max_tokens === 5000);
  global.fetch = prevFetch;

  const kv = fakeKV(), env = { ...base, EF_KV: kv, DAILY_LIMIT: '3', WEB_DAILY_LIMIT: '1' };
  const st = []; for (let i = 0; i < 4; i++) st.push((await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), env)).status);
  ok('worker: daily cap blocks after limit', st.join(',') === '200,200,200,429');
  const lim = await (await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), env)).json(); ok('worker: cap reports daily_limit', lim.error === 'daily_limit');
  const kv2 = fakeKV(), env2 = { ...base, EF_KV: kv2, WEB_DAILY_LIMIT: '1' };
  const w1 = (await W.fetch(rq('/v1/sample', 'POST', { input: 'x', webSearch: true }), env2)).status, w2 = (await W.fetch(rq('/v1/sample', 'POST', { input: 'x', webSearch: true }), env2)).status;
  const w3 = (await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), env2)).status;
  ok('worker: separate cap for web searches', w1 === 200 && w2 === 429 && w3 === 200);
  ok('worker: ALLOWED_ORIGIN with trailing slash still works', (await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), { ...base, ALLOWED_ORIGIN: 'https://me.github.io/ ' })).status === 200);
  ok('worker: no KV means no cap', (await W.fetch(rq('/v1/sample', 'POST', { input: 'x' }), { ...base, DAILY_LIMIT: '0' })).status === 200);

  const data1 = JSON.stringify({ app: 'english-sessions', v: 1 }), data2 = JSON.stringify({ app: 'english-sessions', v: 2 });
  ok('backup: 404 before first save', (await W.fetch(rq('/v1/backup', 'GET'), env)).status === 404);
  ok('backup: save', (await W.fetch(rq('/v1/backup', 'PUT', { data: data1 }), env)).status === 200);
  await W.fetch(rq('/v1/backup', 'PUT', { data: data2 }), env);
  const got = await (await W.fetch(rq('/v1/backup', 'GET'), env)).json();
  ok('backup: read latest and keep previous', got.data === data2 && JSON.parse(kv.m.get('backup:prev')).data === data1);
  ok('backup: rejects foreign data', (await W.fetch(rq('/v1/backup', 'PUT', { data: '{"x":1}' }), env)).status === 400);
  ok('backup: needs the token', (await W.fetch(rq('/v1/backup', 'GET', undefined, { 'x-app-token': 'bad' }), env)).status === 401);
  ok('backup: off without KV', (await W.fetch(rq('/v1/backup', 'GET'), base)).status === 501);
  ok('backup: other origin refused', (await W.fetch(rq('/v1/backup', 'GET', undefined, { origin: 'https://evil.com' }), env)).status === 403);

  /* ---------- App + shim against a fake proxy ---------- */
  const boot = ({ main, facts = [], backupStatus = 200, remote = null, reply = { reply: 'Opening line.', safety: 'none' }, status = 200, errBody = {} } = {}) => {
    const t = page('https://me.github.io/english/'); const calls = [];
    if (main) t.w.localStorage.setItem('ef:main', JSON.stringify(main));
    t.w.localStorage.setItem('ef:facts', JSON.stringify(facts));
    t.w.localStorage.setItem('ef:token', 'tok');
    t.w.fetch = async (u, o) => {
      const body = o.body ? JSON.parse(o.body) : null; calls.push({ u, method: o.method, body });
      if (u.endsWith('/v1/backup')) {
        if (o.method === 'GET') return { status: remote ? 200 : 404, ok: !!remote, json: async () => remote };
        return { status: backupStatus, ok: backupStatus < 400, json: async () => ({ ok: true, at: '2026-12-20T22:00:00Z' }) };
      }
      return { status, ok: status < 400, json: async () => (status < 400 ? { json: reply, text: '' } : errBody) };
    };
    t.w.eval('window.EF_CONFIG={API:"https://w.dev"}'); t.run('claude-shim.js'); t.run('app.js');
    return { ...t, calls };
  };
  const start = async t => { t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(500); };

  let t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF }, facts: [{ id: 'f1', dim: 'routine', depth: 1, text: 'Drinks coffee at dawn', ts: 1, sid: 'x' }] });
  await sleep(400); await start(t);
  const s1 = t.calls.find(c => c.u.endsWith('/v1/sample'));
  ok('app: fixed part goes as system', s1 && s1.body.system.startsWith('ROLE') && s1.body.system.includes('OUTPUT FORMAT') && s1.body.system.includes('HOW YOU GET TO KNOW'));
  ok('app: personal data stays out of the cached part', !s1.body.system.includes('coffee') && s1.body.input.includes('coffee'));
  ok('app: per-turn part starts with SESSION', s1.body.input.startsWith('SESSION'));
  ok('app: schema sent with enums', s1.body.schema.properties.safety.enum.join() === 'none,concern,crisis' && s1.body.schema.properties.facts.items.properties.dim.enum.includes('routine'));
  ok('app: enforced json used without parsing', t.$$('.msg.tutor').length === 1 && t.$('.msg.tutor').textContent.includes('Opening line'));
  // finish -> cloud push
  for (let i = 0; i < 8; i++) { const inp = t.$('textarea'); if (!inp) break; inp.value = 'Reply number ' + i; inp.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(150); }
  t.$('.finish .btn').click(); await sleep(1400);
  const push = t.calls.find(c => c.u.endsWith('/v1/backup') && c.method === 'PUT');
  ok('app: session end pushes cloud backup', push && JSON.parse(push.body.data).app === 'english-sessions' && JSON.parse(push.body.data).sessions.length === 1);
  ok('app: last sync stored', t.w.localStorage.getItem('ef:syncAt') === '2026-12-20T22:00:00Z');
  t.$$('#tabs button')[2].click(); await sleep(80);
  ok('app: You shows cloud backup state', t.$$('.card').some(c => c.textContent.includes('Cloud backup is on')));
  ok('app: no page errors', t.errs.length === 0);

  // fresh device: offers restore from cloud
  const backupData = JSON.stringify({ v: 1, app: 'english-sessions', main: { settings: { name: 'Leo', tutor: 'Sam' }, prof: { ...PROF } }, facts: [{ id: 'r1', dim: 'you', depth: 1, text: 'From cloud', ts: 1, sid: 's' }], people: [], stories: [], sessions: [] });
  t = boot({ remote: { data: backupData, at: '2026-12-19T10:00:00Z' } }); await sleep(600);
  ok('fresh device: restore offered', !!t.$('#overlay .dlg') && t.$('#overlay').textContent.includes('cloud backup'));
  [...t.$$('#overlay button')].find(b => b.textContent === 'Restore').click(); await sleep(300);
  ok('fresh device: restore writes data', JSON.parse(t.w.localStorage.getItem('ef:facts')).some(f => f.id === 'r1'));

  // existing device: no unprompted dialog
  t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF }, remote: { data: backupData, at: 'x' } }); await sleep(600);
  ok('existing device: no restore prompt', !t.$('#overlay .dlg'));
  // backup off on the proxy -> feature hides
  t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF }, backupStatus: 501 }); await sleep(400);
  await start(t);
  for (let i = 0; i < 8; i++) { const inp = t.$('textarea'); if (!inp) break; inp.value = 'x ' + i; inp.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(120); }
  t.$('.finish .btn').click(); await sleep(1400); t.$$('#tabs button')[2].click(); await sleep(80);
  ok('backup off: section falls back to manual', !t.$$('.card').some(c => c.textContent.includes('Cloud backup is on')) && t.$$('button').some(b => b.textContent === 'Export backup'));
  // empty reply: retried once automatically
  { let n = 0; t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF } }); 
    t.w.fetch = async (u, o) => { if (u.endsWith('/v1/backup')) return { status: 404, ok: false, json: async () => null }; n++; return { status: 200, ok: true, json: async () => ({ json: n === 1 ? {} : { reply: 'Second try worked', safety: 'none' }, text: '' }) }; };
    await sleep(400); await start(t);
    ok('empty reply is retried once and then works', n === 2 && t.$('.msg.tutor') && t.$('.msg.tutor').textContent.includes('Second try')); }
  { t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF } });
    t.w.fetch = async (u) => u.endsWith('/v1/backup') ? { status: 404, ok: false, json: async () => null } : { status: 200, ok: true, json: async () => ({ json: {}, text: '' }) };
    await sleep(400); await start(t);
    ok('persistent empty reply shows its reason', t.$('.err') && t.$('.err').textContent.includes('(empty)')); }
  // daily limit message
  t = boot({ main: { settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF }, status: 429, errBody: { error: 'daily_limit' } }); await sleep(400); await start(t);
  ok('daily limit shown plainly', t.$('.err') && t.$('.err').textContent.includes('Daily limit reached'));
  // artifact mode (no split): one prompt, no schema
  const a = page(); const seen = [];
  a.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: PROF }));
  a.w.claude = { use: async n => n === 'sample' ? { json: async (p, o) => { seen.push([p, o]); return E({ reply: 'hi' }); } } : null };
  a.run('app.js'); await sleep(300); await start(a);
  ok('artifact mode: single prompt, no system/schema', seen.length === 1 && seen[0][0].startsWith('ROLE') && seen[0][0].includes('SESSION') && !seen[0][1].system && !seen[0][1].schema);
  done();
})();
