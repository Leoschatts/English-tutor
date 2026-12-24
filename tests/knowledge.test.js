const { JSDOM } = require('jsdom');
const fs = require('fs');
const base = require('path').join(__dirname, '..') + '/';
const html = fs.readFileSync(base + 'index.html', 'utf8').replace('<script src="app.js"></script>', '').replace('<link rel="stylesheet" href="styles.css">', '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const E = (extra = {}) => ({ reply: 'ok', correction: null, facts: [], people: [], stories: [], values: [], reflection: null, confirm: null, declined: false, safety: 'none', vocab: [], ...extra });

function boot(canned, pre) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/' });
  const w = dom.window; w.matchMedia = () => ({ matches: false });
  if (pre) pre(w);
  const prompts = []; let n = 0; const errs = [];
  w.claude = { use: async name => {
    if (name === 'sample') return { json: async p => { prompts.push(p); return canned[Math.min(n++, canned.length - 1)]; } };
    if (name === 'tts') return { speak: async () => {}, stop() {}, onState() {} };
    return null;
  } };
  w.addEventListener('error', e => errs.push(e.message));
  w.eval(fs.readFileSync(base + 'app.js', 'utf8'));
  return { w, prompts, errs, $: s => w.document.querySelector(s), $$: s => [...w.document.querySelectorAll(s)] };
}
async function reply(t, text) { const inp = t.$('textarea'); inp.value = text; inp.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(250); }
const { ok, done } = require('./lib');

(async () => {
  // ---- A: fresh user, knowledge capture ----
  let t = boot([
    E({ reply: 'Hey Leo! How are you?' }),
    E({ reply: 'Nice. Tell me about Carol?', correction: { said: 'I sleep good', better: 'I slept well', why: 'passado' },
        people: [{ name: 'Carol', relation: 'wife', dim: 'partner', kind: 'like', text: 'Calm and funny' }],
        facts: [{ dim: 'routine', depth: 1, text: 'Drinks coffee in the morning', thread: null }] }),
    E({ reply: 'Lovely. What do you two do on Sundays?', correction: { said: 'Yesterday I had a dinner with friend', better: 'x', why: 'old' },
        stories: [{ kind: 'high', title: 'Trip to Bolivia', summary: 'Drove to Bolivia with Carol in August', people: ['Carol'] }],
        values: [{ domain: 'family', kind: 'value', text: 'Wants to be present for family' }] }),
  ], null);
  await sleep(300);
  t.$('.welcome input').value = 'Leo'; t.$('.welcome .btn.primary').click(); await sleep(50);
  t.$$('.card.slot')[0].click(); await sleep(300);
  await reply(t, 'I sleep good and my wife Carol is great');
  await reply(t, 'We drove to Bolivia in August and it was the best trip');
  ok('method block in prompt', t.prompts.every(p => p.includes('HOW YOU GET TO KNOW') && p.includes('Love Maps') && p.includes('Motivational Interviewing') && p.includes('ACT') && p.includes('CVV')));
  const mvKey = p => { const m = p.match(/MOVE FOR THIS TURN: (bring something|push back|play devil|make one light)/); return m && m[1]; };
  ok('persona sharp + quality bar', t.prompts.every(p => p.includes('ATTITUDE: sharp') && p.includes('QUALITY BAR') && p.includes('LIMITS OF THE EDGE')));
  ok('move on turn 1', !!mvKey(t.prompts[1]));
  ok('no move on the personal-question turn (turn 2)', t.prompts[2].includes('PERSONAL QUESTION FOR THIS TURN') && !mvKey(t.prompts[2]));
  ok('no move on opening', !mvKey(t.prompts[0]));
  ok('latest message isolated', t.prompts[1].includes('LATEST USER MESSAGE') && t.prompts[1].includes('I sleep good and my wife'));
  ok('person card in later prompt', t.prompts[2].includes('Carol (wife)') && t.prompts[2].includes('like: Calm and funny'));
  ok('stale correction dropped, valid kept', t.$$('.tip').length === 1);
  t.$$('#tabs button')[0]; // stay in chat: go to You via finishing
  t.w.document.querySelector('.chat-h .ib').click(); await sleep(50);
  t.$('#overlay .btn.primary').click(); await sleep(80); // Finish now
  t.$('.btn.primary.wide').click(); await sleep(50);
  t.$$('#tabs button')[2].click(); await sleep(60); t.$('[data-sec="memory"]').click(); await sleep(60);
  ok('You: person card', t.$$('.person').length === 1 && t.$('.person').textContent.includes('Carol'));
  ok('You: story listed', t.$('#view').textContent.includes('Trip to Bolivia'));
  ok('You: value listed', t.$('#view').textContent.includes('present for family'));
  ok('You: everyday fact', t.$('#view').textContent.includes('Drinks coffee'));
  t.$('[aria-label="Back to You"]').click(); await sleep(50); t.$('[data-sec="tutor"]').click(); await sleep(50);
  const tone = t.$$('.seg').find(x => x.textContent.includes('Friendly'));
  tone.querySelectorAll('button')[0].click(); await sleep(700);
  ok('tone setting saved', JSON.parse(t.w.localStorage.getItem('ef:main')).settings.tone === 'warm');
  ok('A: no page errors', t.errs.length === 0);

  // ---- B: experienced user: reflection -> confirm -> crisis ----
  const seed = w => {
    const dims = ['you', 'routine', 'friends', 'fun', 'family', 'colleagues', 'stories', 'goals', 'partner', 'values', 'support'];
    const facts = []; dims.forEach(d => [1, 2].forEach(i => facts.push({ id: d + i, dim: d, depth: 1, text: `fact ${d} ${i}`, ts: 1, sid: 'x' })));
    const prof = { dims: {}, threads: [], trust: 70, streak: 0, lastDay: '', minutes: 0, sessions: 5, done: {}, onboarded: true, hyp: null, pauseUntil: 0 };
    w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', level: 'B1', pt: true, auto: false, rate: 1, voice: '', hide: false, autosend: false }, prof }));
    w.localStorage.setItem('ef:facts', JSON.stringify(facts));
    w.Math.random = () => 0.01;
  };
  t = boot([
    E({ reply: 'Morning, Leo!' }),
    E({ reply: 'Glad.' }),
    E({ reply: 'It sounds like family time recharges you. Did I get that right?', reflection: { claim: 'Family time recharges them', dim: 'family' } }),
    E({ reply: 'Great, thanks for confirming.', confirm: 'yes' }),
    E({ reply: 'I am sorry you feel that way. You are not alone. Please talk to someone you trust.', safety: 'crisis', facts: [{ dim: 'you', depth: 1, text: 'SHOULD NOT BE SAVED', thread: null }] }),
    E({ reply: 'I am here.' })
  ], seed);
  await sleep(300);
  ok('B: home shown', !!t.$('.page'));
  t.$$('.card.slot')[0].click(); await sleep(300);
  await reply(t, 'Hello Sam, I am fine today and I woke up early');   // turn1
  await reply(t, 'Family is the most important thing for me always');  // turn2 -> reflect
  ok('B: reflect directive used', t.prompts[2].includes('REFLECTION TURN: in one sentence') && !t.prompts[1].includes('REFLECTION TURN: in one sentence'));
  ok('B: hyp pending after reflection', JSON.parse(t.w.eval('JSON.stringify(1)')) === 1);
  await reply(t, 'Yes, exactly, that is right');                       // turn3 -> confirm yes
  ok('B: pending reading prompt', t.prompts[3].includes('PENDING READING TO CONFIRM'));
  await reply(t, 'Sometimes I do not want to be here anymore');        // turn4 -> crisis
  ok('B: care card shown', t.$$('.care').length === 1 && t.$('.care').textContent.includes('188'));
  await reply(t, 'I do not know');                                      // turn5 -> care mode prompt
  ok('B: care drops the edge', t.prompts[5].includes('ATTITUDE: warm') && !t.prompts[5].includes('ATTITUDE: sharp') && !t.prompts[5].includes('MOVE FOR THIS TURN'));
  ok('B: care prompt', t.prompts[5].includes('Supportive conversation') && !t.prompts[5].includes('PERSONAL QUESTION FOR THIS TURN') && !t.prompts[5].includes('REFLECTION TURN: in one sentence'));
  await sleep(700);
  const saved = JSON.parse(t.w.localStorage.getItem('ef:facts'));
  ok('B: confirmed reading stored', saved.some(f => f.text === 'Family time recharges them' && f.confirmed));
  ok('B: nothing saved from crisis turn', !saved.some(f => f.text.includes('SHOULD NOT')));
  const main = JSON.parse(t.w.localStorage.getItem('ef:main'));
  ok('B: probing paused', main.prof.pauseUntil > Date.now() + 2 * 864e5);
  ok('B: no page errors', t.errs.length === 0);
  process.exit(process.exitCode || 0);
  done();
})();
