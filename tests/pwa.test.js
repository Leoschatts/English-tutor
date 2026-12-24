const { JSDOM } = require('jsdom');
const fs = require('fs');
const base = require('path').join(__dirname, '..') + '/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const { ok, done } = require('./lib');
(async () => {
  // ---------- Worker ----------
  const W = (await import(require('url').pathToFileURL(base + 'worker/worker.js').href)).default;
  const env = { ANTHROPIC_API_KEY: 'sk-test', APP_TOKEN: 'abc123', ALLOWED_ORIGIN: 'https://me.github.io' };
  const mk = (o = {}) => new Request('https://w.dev/v1/sample', { method: 'POST', headers: { origin: 'https://me.github.io', 'x-app-token': 'abc123', 'content-type': 'application/json', ...(o.h || {}) }, body: JSON.stringify(o.b || { input: 'hi' }) });
  let upstream = [], seenBody = null, seenHeaders = null;
  global.fetch = async (u, init) => { seenBody = JSON.parse(init.body); seenHeaders = init.headers; const r = upstream.shift(); return { status: r.status || 200, ok: (r.status || 200) < 400, json: async () => r.body }; };
  upstream = [{ body: { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"a":1}' }] } }];
  let r = await W.fetch(mk(), env), j = await r.json();
  ok('worker ok path', r.status === 200 && j.text === '{"a":1}' && r.headers.get('access-control-allow-origin') === 'https://me.github.io');
  ok('worker sends key upstream, no key to client', seenHeaders['x-api-key'] === 'sk-test' && !JSON.stringify(j).includes('sk-test') && !seenBody.tools);
  r = await W.fetch(mk({ h: { origin: 'https://evil.com' } }), env); ok('worker rejects other origin', r.status === 403);
  r = await W.fetch(mk({ h: { 'x-app-token': 'nope' } }), env); ok('worker rejects bad token', r.status === 401);
  r = await W.fetch(mk({ b: { input: 'x'.repeat(61000) } }), env); ok('worker rejects huge input', r.status === 400);
  r = await W.fetch(new Request('https://w.dev/v1/sample', { method: 'OPTIONS', headers: { origin: 'https://me.github.io' } }), env); ok('worker preflight', r.status === 204);
  r = await W.fetch(mk(), { ...env, APP_TOKEN: '' }); ok('worker unconfigured fails closed', r.status === 500);
  upstream = [
    { body: { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', name: 'web_search', input: {} }, { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.com/x', title: 'A' }, { type: 'web_search_result', url: 'javascript:alert(1)', title: 'bad' }] }] } },
    { body: { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"found":false}' }] } }];
  r = await W.fetch(mk({ b: { input: 'news', webSearch: true } }), env); j = await r.json();
  ok('worker web search + pause_turn loop + https-only sources', r.status === 200 && j.text === '{"found":false}' && j.sources.length === 1 && j.sources[0].url === 'https://a.com/x' && seenBody.tools[0].type === 'web_search_20250305');
  upstream = [{ status: 429, body: {} }]; r = await W.fetch(mk(), env); ok('worker maps 429', r.status === 429);
  upstream = [{ status: 500, body: {} }]; r = await W.fetch(mk(), env); ok('worker maps upstream error', r.status === 502);

  // ---------- Shim + app in a browser-like page ----------
  const html = fs.readFileSync(base + 'index.html', 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '').replace(/<script>if \('serviceWorker'[\s\S]*?<\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://me.github.io/english/' });
  const w = dom.window; w.matchMedia = () => ({ matches: false });
  const calls = []; let status = 200;
  const reply = { reply: 'Hey Leo!', correction: null, facts: [], people: [], stories: [], values: [], reflection: null, confirm: null, declined: false, safety: 'none', vocab: [] };
  w.fetch = async (u, o) => { calls.push({ u, o: JSON.parse(o.body), h: o.headers }); return { status, ok: status < 400, json: async () => ({ text: '```json\n' + JSON.stringify(reply) + '\n```', truncated: false, sources: [] }) }; };
  w.prompt = () => 'abc123';
  w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', level: 'B1' }, prof: { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 1, done: {}, onboarded: true, hyp: null, pauseUntil: 0 } }));
  const errs = []; w.addEventListener('error', e => errs.push(e.message));
  w.eval('window.EF_CONFIG={API:"https://w.dev"}');
  w.eval(fs.readFileSync(base + 'claude-shim.js', 'utf8'));
  w.eval(fs.readFileSync(base + 'app.js', 'utf8'));
  await sleep(400);
  const $$ = s => [...w.document.querySelectorAll(s)];
  $$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(500);
  ok('app opens a session through the shim', $$('.msg.tutor').length === 1 && $$('.msg.tutor')[0].textContent.includes('Hey Leo'));
  ok('request goes to proxy with token, fenced JSON parsed', calls.length === 1 && calls[0].u === 'https://w.dev/v1/sample' && calls[0].h['x-app-token'] === 'abc123' && calls[0].o.webSearch === false);
  ok('token stored locally', w.localStorage.getItem('ef:token') === 'abc123');
  ok('no mic or voice crash without browser APIs', errs.length === 0 && (await w.claude.use('dictation')) === null && (await w.claude.use('tts')) === null);
  const lim = await (await w.claude.use('sample')).limits(); ok('limits report web search', lim.webSearch === true);
  status = 401; let code = null; try { await (await w.claude.use('sample')).json('x'); } catch (e) { code = e.code; }
  ok('401 clears token and reports not_granted', code === 'not_granted' && !w.localStorage.getItem('ef:token'));

  // backup round trip (through the UI)
  w.document.querySelector('#tabs button:nth-child(3)').click(); await sleep(100); w.document.querySelector('[data-sec="data"]').click(); await sleep(60);
  const btn = t => $$('button').find(x => x.textContent.trim() === t);
  btn('Export backup').click(); await sleep(100);
  const out = $$('textarea').find(x => x.hasAttribute('readonly'));
  const d = JSON.parse(out.value);
  ok('export has app marker and data', d.app === 'english-sessions' && d.main.settings.name === 'Leo' && Array.isArray(d.facts));
  d.facts.push({ id: 'z1', dim: 'you', depth: 1, text: 'Restored fact', ts: 1, sid: 's' });
  const ta = $$('textarea').find(x => x.placeholder && x.placeholder.startsWith('Paste a backup'));
  ta.value = JSON.stringify(d); btn('Restore from backup').click(); await sleep(100);
  ok('restore asks for confirmation', !!w.document.querySelector('#overlay .dlg'));
  [...w.document.querySelectorAll('#overlay button')].find(x => x.textContent.includes('Restore')).click(); await sleep(300);
  ok('import writes data', JSON.parse(w.localStorage.getItem('ef:facts')).some(f => f.id === 'z1'));
  ta.value = '{"x":1}'; btn('Restore from backup').click(); await sleep(100);
  [...w.document.querySelectorAll('#overlay button')].find(x => x.textContent.includes('Restore')).click(); await sleep(300);
  ok('import rejects foreign json (toast)', /not a backup/i.test(w.document.querySelector('#toast').textContent));
  ok('no page errors', errs.length === 0);
  done();
})();
