// Natural voice through the proxy: worker routes, laugh tags, fallback.
const path = require('path'), { pathToFileURL } = require('url');
const { ROOT, sleep, ok, E, page, done } = require('./lib');
(async () => {
  const W = (await import(pathToFileURL(path.join(ROOT, 'worker/worker.js')).href)).default;
  const base = { ANTHROPIC_API_KEY: 'sk', APP_TOKEN: 'tok', ALLOWED_ORIGIN: 'https://me.github.io' };
  const rq = (p, method, body) => new Request('https://w.dev' + p, { method, headers: { origin: 'https://me.github.io', 'x-app-token': 'tok', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let calls = [];
  global.fetch = async (u, init) => { calls.push({ u, init }); if (u.includes('/v1/voices')) return { ok: true, status: 200, json: async () => ({ voices: [{ voice_id: 'abcDEF12345', name: 'Jess', labels: { gender: 'female', accent: 'american' }, preview_url: 'https://x/p.mp3' }, { voice_id: 'zzz99999999', name: 'Tom', labels: { gender: 'male' }, preview_url: 'javascript:x' }] }) };
    return { ok: true, status: 200, body: 'AUDIO', json: async () => ({}) }; };
  ok('voice off without key', (await W.fetch(rq('/v1/tts', 'POST', { text: 'hi', voiceId: 'abcDEF12345' }), base)).status === 501);
  const env = { ...base, ELEVENLABS_API_KEY: 'el' };
  let r = await W.fetch(rq('/v1/voices', 'GET'), env), j = await r.json();
  ok('voices listed, unsafe preview dropped', j.voices.length === 2 && j.voices[0].gender === 'female' && j.voices[1].preview === '');
  r = await W.fetch(rq('/v1/tts', 'POST', { text: 'Ha [laughs] nice', voiceId: 'abcDEF12345' }), env);
  const c = calls[calls.length - 1], b = JSON.parse(c.init.body);
  ok('tts goes to ElevenLabs with v3 and keeps tags', r.status === 200 && r.headers.get('content-type') === 'audio/mpeg' && c.u.includes('/v1/text-to-speech/abcDEF12345') && b.model_id === 'eleven_v3' && b.text.includes('[laughs]') && c.init.headers['xi-api-key'] === 'el');
  ok('bad voice id refused', (await W.fetch(rq('/v1/tts', 'POST', { text: 'hi', voiceId: '../x' }), env)).status === 400);
  const kv = new Map(), KV = { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
  const env2 = { ...env, EF_KV: KV, TTS_DAILY_CHARS: '10' };
  ok('daily character cap', (await W.fetch(rq('/v1/tts', 'POST', { text: 'hello', voiceId: 'abcDEF12345' }), env2)).status === 200 && (await W.fetch(rq('/v1/tts', 'POST', { text: 'hello world', voiceId: 'abcDEF12345' }), env2)).status === 429);

  // app
  const t = page('https://me.github.io/english/');
  const played = [], devSpoken = [];
  t.w.speechSynthesis = { getVoices: () => [], speak: u => { devSpoken.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }, cancel() {}, addEventListener() {} };
  t.w.SpeechSynthesisUtterance = function (x) { this.text = x; };
  t.w.Audio = function () { this.dataset = {}; this.pause = () => {}; this.play = () => { played.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); }; };
  t.w.URL.createObjectURL = () => 'blob:x'; t.w.URL.revokeObjectURL = () => {};
  let ttsFail = false; const sentTts = [], prompts = [];
  const replies = [E({ reply: 'Hi Leo.' }), E({ reply: 'Sicilian wine near Serra Gaúcha? [laughs] Bold.' }), E({ reply: 'Again [chuckles] funny.' }), E({ reply: 'Fine.' })]; let n = 0;
  t.w.fetch = async (u, o) => {
    if (u.endsWith('/v1/voices')) return { ok: true, status: 200, json: async () => ({ voices: [{ id: 'abcDEF12345', name: 'Jess', gender: 'female', preview: 'https://x/p.mp3' }, { id: 'zzz99999999', name: 'Tom', gender: 'male', preview: '' }] }) };
    if (u.endsWith('/v1/tts')) { sentTts.push(JSON.parse(o.body)); return ttsFail ? { ok: false, status: 502, json: async () => ({ detail: 'quota' }) } : { ok: true, status: 200, blob: async () => ({}) }; }
    if (u.endsWith('/v1/backup')) return { ok: false, status: 404, json: async () => null };
    const body = JSON.parse(o.body); prompts.push(body.system + body.input);
    return { ok: true, status: 200, json: async () => ({ json: replies[Math.min(n++, replies.length - 1)], text: '' }) };
  };
  t.w.localStorage.setItem('ef:token', 'tok');
  t.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Bela', news: false, auto: true }, prof: { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', done: {}, onboarded: true } }));
  t.w.eval('window.EF_CONFIG={API:"https://w.dev"}'); t.run('claude-shim.js'); t.run('app.js');
  await sleep(300);
  t.$$('#tabs button')[2].click(); await sleep(300); t.$('[data-sec="voice"]').click(); await sleep(60);
  const engine = t.$$('.seg').find(s => s.textContent.includes('Natural (ElevenLabs)'));
  ok('engine switch appears when the proxy has a voice key', !!engine);
  [...engine.querySelectorAll('button')].find(b => b.textContent.includes('Natural')).click(); await sleep(700);
  const st = JSON.parse(t.w.localStorage.getItem('ef:main')).settings;
  ok('switching picks a female voice', st.engine === 'cloud' && st.cloudVoiceId === 'abcDEF12345');
  t.$$('button').find(b => b.textContent.includes('Sample (free)')).click(); await sleep(30);
  ok('free sample plays the preview file, no credits', played.includes('https://x/p.mp3') && sentTts.length === 0);
  t.$$('#tabs button')[0].click(); await sleep(50);
  t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(300);
  ok('laugh rule in prompt with natural voice', prompts[0].includes('[laughs], [chuckles] or [laughs softly]'));
  const say = async x => { const i = t.$('textarea'); i.value = x; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(250); };
  await say('I bought Sicilian wine.');
  const last = t.$$('.msg.tutor .t').pop().textContent;
  ok('tag hidden in the text', last === 'Sicilian wine near Serra Gaúcha? Bold.');
  ok('tag sent to the voice', sentTts.some(x => x.text.includes('[laughs]') && x.voiceId === 'abcDEF12345'));
  await say('Ha, yes.');
  ok('no second laugh right after one', sentTts[sentTts.length - 1].text === 'Again funny.');
  ttsFail = true; await say('ok');
  await sleep(100);
  ok('voice failure falls back to the device voice', devSpoken.some(x => x === 'Fine.') && t.$('#toast').textContent.includes('device voice'));
  ok('no page errors', t.errs.length === 0);
  done();
})();
