const { JSDOM } = require('jsdom');
const fs = require('fs');
const base = require('path').join(__dirname, '..') + '/';
const html = fs.readFileSync(base + 'index.html', 'utf8').replace('<script src="app.js"></script>', '').replace('<link rel="stylesheet" href="styles.css">', '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const E = (x = {}) => ({ reply: 'ok', correction: null, facts: [], people: [], stories: [], values: [], reflection: null, confirm: null, declined: false, safety: 'none', vocab: [], ...x });
const { ok, done } = require('./lib');
function boot({ settings = {}, search, webSearch = true }) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/' });
  const w = dom.window; w.matchMedia = () => ({ matches: false });
  const prof = { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 1, done: {}, onboarded: true, hyp: null, pauseUntil: 0 };
  w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', level: 'B1', ...settings }, prof }));
  w.localStorage.setItem('ef:facts', JSON.stringify([{ id: 'f1', dim: 'routine', depth: 1, text: 'Drinks coffee at dawn', ts: 1, sid: 'x' }]));
  const calls = [];
  w.claude = { use: async name => {
    if (name === 'sample') { const f = { json: async (p, o) => { calls.push({ p, o }); return o && o.webSearch ? search : E({ reply: 'Opening line.' }); }, limits: async () => ({ webSearch }) }; return f; }
    if (name === 'tts') return { speak: async () => {}, stop() {}, onState() {} };
    return null;
  } };
  const errs = []; w.addEventListener('error', e => errs.push(e.message));
  w.eval(fs.readFileSync(base + 'app.js', 'utf8'));
  return { w, calls, errs, $: s => w.document.querySelector(s), $$: s => [...w.document.querySelectorAll(s)] };
}
const good = { found: true, headline: 'Sinner wins in Turin', source: 'Reuters', url: 'https://example.com/a', date: '2026-12-18', summary: 'Two sentences in own words. Second one.', angle: 'Is the ranking system broken?' };
(async () => {
  // 1: hook found
  let t = boot({ settings: { news: true, topics: ['tennis'], custom: ['Wine'] }, search: good });
  await sleep(300); t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(600);
  const sp = t.calls.find(c => c.o && c.o.webSearch), op = t.calls.find(c => !(c.o && c.o.webSearch));
  ok('search call made with webSearch', !!sp);
  ok('search prompt has topic and no personal data', sp && /Tennis|Wine/.test(sp.p) && !sp.p.includes('Leo') && !sp.p.includes('coffee') && !sp.p.includes('Sam'));
  ok('opener has news hook block', op && op.p.includes('NEWS HOOK') && op.p.includes('Open the session with this story') && op.p.includes('Reuters'));
  const card = t.$('.news');
  ok('news card shown with https link', card && card.getAttribute('href') === 'https://example.com/a' && card.textContent.includes('Sinner wins'));
  const main = JSON.parse(t.w.localStorage.getItem('ef:main'));
  ok('hook url remembered', main.prof.news && main.prof.news.urls.includes('https://example.com/a'));
  ok('no page errors', t.errs.length === 0);

  // 2: unsafe url / not found -> normal opener
  for (const [label, bad] of [['http url', { ...good, url: 'http://x.com/a' }], ['javascript url', { ...good, url: 'javascript:alert(1)' }], ['not found', { found: false }]]) {
    t = boot({ settings: { news: true, topics: ['tennis'] }, search: bad });
    await sleep(300); t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(600);
    const o = t.calls.find(c => !(c.o && c.o.webSearch));
    ok('no hook: ' + label, !t.$('.news') && o && !o.p.includes('NEWS HOOK (from'));
  }
  // 3: no topics -> no search, home nudge
  t = boot({ settings: { news: true, topics: [] }, search: good });
  await sleep(300);
  ok('home nudge shown without topics', t.$$('.card.slot').some(x => x.textContent.includes('Choose your news topics')));
  t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(600);
  ok('no search without topics', !t.calls.some(c => c.o && c.o.webSearch));
  // 4: webSearch unavailable
  t = boot({ settings: { news: true, topics: ['tennis'] }, search: good, webSearch: false });
  await sleep(300); t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(600);
  ok('no search call when unavailable, session still opens', !t.calls.some(c => c.o && c.o.webSearch) && t.$$('.msg.tutor').length === 1);
  // 5: toggle off
  t = boot({ settings: { news: false, topics: ['tennis'] }, search: good });
  await sleep(300); t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(600);
  ok('toggle off: no search', !t.calls.some(c => c.o && c.o.webSearch));
  // 6: You UI: pick, cap, custom, preview
  t = boot({ settings: { news: true, topics: [] }, search: good });
  await sleep(300); t.$$('#tabs button')[2].click(); await sleep(100); t.$('[data-sec="news"]').click(); await sleep(60);
  const tps = () => t.$$('.tp');
  ok('topic chips rendered', tps().length >= 13);
  for (let i = 0; i < 7; i++) { tps()[i].click(); await sleep(20); }
  const sel = JSON.parse(t.w.localStorage.getItem('ef:main') || '{}');
  await sleep(600);
  const st = JSON.parse(t.w.localStorage.getItem('ef:main')).settings;
  ok('topic cap at 6', st.topics.length === 6);
  tps()[0].click(); await sleep(20);
  const inp = t.$$('input.in').find(i => i.placeholder === 'Add your own topic');
  inp.value = 'Bordeaux'; inp.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: 'Enter' })); await sleep(700);
  const st2 = JSON.parse(t.w.localStorage.getItem('ef:main')).settings;
  ok('custom topic added', st2.custom.includes('Bordeaux') && st2.topics.length + st2.custom.length <= 6);
  [...t.$$('.btn.wide')].find(b => b.textContent.includes('Try one now')).click(); await sleep(500);
  ok('preview card shows', !!t.$('.news') && t.calls.some(c => c.o && c.o.webSearch));
  ok('no page errors', t.errs.length === 0);
  done();
})();
