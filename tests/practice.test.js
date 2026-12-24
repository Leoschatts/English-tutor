// Recycling mistakes and words, and no provocation around personal questions.
const { sleep, ok, E, page, done } = require('./lib');
const PROF = (x = {}) => ({ dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 3, done: {}, onboarded: true, hyp: null, pauseUntil: 0, ...x });
function boot(canned, prof, settings = {}, facts = []) {
  const t = page(); const prompts = []; let n = 0;
  t.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', news: false, ...settings }, prof }));
  t.w.localStorage.setItem('ef:facts', JSON.stringify(facts));
  t.w.claude = { use: async name => name === 'sample' ? { json: async p => { prompts.push(p); return canned[Math.min(n++, canned.length - 1)]; } } : null };
  t.run('app.js');
  return { ...t, prompts };
}
const say = async (t, text) => { const i = t.$('textarea'); i.value = text; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(200); };
const start = async t => { t.$$('.card.slot').find(x => /check-in/i.test(x.textContent)).click(); await sleep(300); };
const main = t => JSON.parse(t.w.localStorage.getItem('ef:main'));

(async () => {
  // 1) a mistake is filed under its pattern, and new words are saved
  let t = boot([E({ reply: 'Hi.' }),
    E({ reply: 'Ok.', correction: { said: 'I go to the gym yesterday', better: 'I went to the gym yesterday', why: 'passado', pattern: 'tense' }, vocab: [{ w: 'work out', pt: 'malhar', ex: 'I work out daily.' }] })], PROF());
  await sleep(300); await start(t); await say(t, 'I go to the gym yesterday'); await sleep(600);
  let pp = main(t).prof.practice;
  ok('mistake filed by pattern', pp.patterns.tense && pp.patterns.tense.n === 1 && pp.patterns.tense.ex.better.includes('went'));
  ok('new word saved for later', pp.words.some(w => w.w === 'work out'));
  ok('same-session words are not recycled yet', !t.prompts[1].includes('"work out"'));
  ok('output format asks for the pattern', t.prompts[0].includes('"pattern": one of tense|'));

  t = boot([E({ reply: 'Hi.' }), E({ reply: 'Ok.', correction: { said: 'I am agree', better: 'I agree', why: 'x', pattern: 'other' }, practiced: ['article'] })], PROF());
  await sleep(300); await start(t); await say(t, 'I am agree with you'); await sleep(600);
  pp = main(t).prof.practice;
  ok('vague pattern "other" is not tracked', Object.keys(pp.patterns).length === 0);
  ok('claims about untargeted patterns are ignored', !pp.patterns.article);

  // 2) next session: targets in the prompt; correct use counts; word use retires it
  const prof2 = PROF({ practice: { patterns: { tense: { n: 3, ok: 1, ex: { said: 'I go yesterday', better: 'I went yesterday' }, last: 2 }, prep: { n: 1, ok: 0, ex: { said: 'in Monday', better: 'on Monday' }, last: 1 } }, words: [{ w: 'work out', pt: 'malhar', ts: 1, sid: 'old' }] } });
  t = boot([E({ reply: 'Hi.' }), E({ reply: 'Nice.', practiced: ['tense', 'prep'] }), E({ reply: 'Cool.', correction: { said: 'in Friday', better: 'on Friday', why: 'x', pattern: 'prep' } })], prof2);
  await sleep(300); await start(t);
  ok('practice block in prompt', t.prompts[0].includes('PRACTICE TARGETS (recycle') && t.prompts[0].includes('I went yesterday') && t.prompts[0].includes('"work out"'));
  ok('practice block says never announce', t.prompts[0].includes('never announce'));
  ok('targets ordered by frequency', t.prompts[0].indexOf('- tense') < t.prompts[0].indexOf('- prep'));
  await say(t, 'Yesterday I went out and worked out on Monday'); await sleep(600);
  pp = main(t).prof.practice;
  ok('second correct use retires the pattern', !pp.patterns.tense);
  ok('first correct use counts', pp.patterns.prep && pp.patterns.prep.ok === 1);
  ok('using the word (inflected) retires it', !pp.words.some(w => w.w === 'work out'));
  await say(t, 'I will go in Friday'); await sleep(600);
  pp = main(t).prof.practice;
  ok('a new mistake resets the count', pp.patterns.prep.ok === 0 && pp.patterns.prep.n === 2);
  t.$('.chat-h .ib').click(); await sleep(50);
  const fin = [...t.$$('#overlay button')].find(b => b.textContent.includes('Finish')); fin.click(); await sleep(150);
  ok('summary shows practiced items', t.$$('h2').some(x => x.textContent === 'Practiced well') && t.$('.page').textContent.includes('verb tenses'));
  t.$('.btn.primary.wide').click(); await sleep(50); t.$$('#tabs button')[2].click(); await sleep(80); t.$('[data-sec="practice"]').click(); await sleep(60);
  ok('You lists what is being practiced', t.$('h1').textContent === 'Practice list' && t.$$('.fact').some(f => f.textContent.includes('prepositions')));
  const del = t.$$('.fact').find(f => f.textContent.includes('prepositions')).querySelector('button'); del.click(); await sleep(600);
  ok('practice item can be removed', !main(t).prof.practice.patterns.prep);
  ok('no page errors', t.errs.length === 0);

  // 3) care mode: no practice, nothing recorded
  t = boot([E({ reply: 'Hi.' }), E({ reply: 'I am here.', safety: 'crisis', correction: { said: 'I feel very bad', better: 'x', why: 'y', pattern: 'tense' } }), E({ reply: 'Ok.' })], prof2);
  await sleep(300); await start(t); await say(t, 'I feel very bad'); await say(t, 'yes');
  ok('care: no practice targets afterwards', t.prompts[2].includes('Supportive') && !t.prompts[2].includes('PRACTICE TARGETS (recycle'));
  ok('care: mistake not recorded', main(t).prof.practice.patterns.tense.n === 3);

  // 4) intimacy rule: no provocation on personal-question turns, nor right after an intimate one
  const facts = []; ['you', 'routine', 'friends', 'fun', 'family', 'colleagues', 'stories', 'goals', 'partner', 'values', 'support'].forEach(d => [1, 2].forEach(i => facts.push({ id: d + i, dim: d, depth: 1, text: `fact ${d} ${i}`, ts: 1, sid: 'x' })));
  const mv = p => /MOVE FOR THIS TURN/.test(p), personal = p => /PERSONAL QUESTION FOR THIS TURN|REFLECTION TURN: in one/.test(p);
  t = boot([E({ reply: 'Hi.' })], PROF({ trust: 70 }), {}, facts); t.w.Math.random = () => 0.5;
  await sleep(300); await start(t); for (let i = 0; i < 4; i++) await say(t, 'Some answer number ' + i);
  const pq = t.prompts.filter(personal);
  ok('personal-question turns carry no provocation', pq.length > 0 && pq.every(p => !mv(p)));
  ok('moves still happen on other turns', t.prompts.some((p, i) => i > 0 && !personal(p) && mv(p)));
  ok('light personal question does not block the next reply', (() => { const i = t.prompts.findIndex(personal); return i > 0 && /about you/.test(t.prompts[i]) && mv(t.prompts[i + 1] || ''); })());
  t = boot([E({ reply: 'Hi.' }), E({ reply: 'a' }), E({ reply: 'It sounds like X. Did I get that right?', reflection: { claim: 'X', dim: 'family' } }), E({ reply: 'b' }), E({ reply: 'c' })], PROF({ trust: 70 }), {}, facts);
  t.w.Math.random = () => 0.01;
  await sleep(300); await start(t); for (let i = 0; i < 4; i++) await say(t, 'Some answer number ' + i);
  const ri = t.prompts.findIndex(p => /REFLECTION TURN: in one/.test(p));
  ok('intimate turn found', ri > 0);
  ok('no provocation when answering an intimate one', ri > 0 && t.prompts[ri + 1] && !mv(t.prompts[ri + 1]));
  ok('intimacy rule in persona', t.prompts[0].includes('INTIMACY RULE'));
  done();
})();
