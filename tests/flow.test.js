// Full daily session: welcome, 8 replies, summary, streak and the You tab.
const { sleep, ok, done, page } = require('./lib');
const canned = [
  { reply: 'Hey Leo. How did you sleep?', correction: null, facts: [], declined: false, vocab: [] },
  { reply: 'Glad. What is on today?', correction: { said: 'I sleep good', better: 'I slept well', why: 'Passado e advérbio.' }, facts: [{ dim: 'you', depth: 1, text: 'Sleeps well lately', thread: null }], declined: false, vocab: [{ w: 'sleep in', pt: 'dormir até tarde', ex: 'I sleep in on Sundays.' }] },
  { reply: 'Do you have a sister?', correction: { said: 'Yesterday I had a dinner with some friend', better: 'x', why: 'old message' }, facts: [{ dim: 'family', depth: 1, text: 'Has a sister named Ana', thread: 'Ask how Ana is doing' }], declined: false, vocab: [] },
  { reply: 'Who do you talk to most?', correction: null, facts: [], declined: true, vocab: [] },
  { reply: 'Cool.' }, { reply: 'Okay.' }, { reply: 'Sure.' }, { reply: 'Nice.' },
  { reply: 'Good work today, Leo.', correction: null, facts: [], declined: false, vocab: [] }
];
(async () => {
  const t = page(); const prompts = []; let n = 0;
  t.w.claude = { use: async name => {
    if (name === 'sample') return { json: async p => { prompts.push(p); return canned[Math.min(n++, canned.length - 1)]; } };
    if (name === 'tts') return { speak: async () => {}, stop() {}, onState() {} };
    if (name === 'dictation') return { start: async () => {}, stop: async () => {}, onPartial() {}, onFinal() {}, onState() {} };
    return null;
  } };
  t.run('app.js'); await sleep(300);
  ok('welcome shown', !!t.$('.welcome'));
  t.$('.welcome input').value = 'Leo'; t.$('.welcome .btn.primary').click(); await sleep(50);
  ok('home greets by name', t.$('h1').textContent.includes('Leo'));
  t.$('.card.slot').click(); await sleep(400);
  for (let i = 0; i < 8; i++) {
    const inp = t.$('textarea'); if (!inp) break;
    inp.value = 'I sleep good and I have a lot of work today ' + i; inp.dispatchEvent(new t.w.Event('input'));
    t.$('.rb.send').click(); await sleep(300);
  }
  ok('only the valid correction shown', t.$$('.tip').length === 1);
  ok('turn numbers 0..8 in order', prompts.map(p => (p.match(/Turn (\d+) of/) || [])[1]).join(',') === '0,1,2,3,4,5,6,7,8');
  ok('one personal question in the daily session', prompts.filter(p => p.includes('PERSONAL QUESTION FOR THIS TURN')).length === 1);
  const fin = t.$('.finish .btn'); ok('finish button', !!fin); fin.click(); await sleep(100);
  ok('summary with stats', t.$$('.stat').length >= 3);
  t.$('.btn.primary.wide').click(); await sleep(50);
  ok('streak is 1 and today done', t.$('.chip').textContent.includes('1 day') && t.$$('.badge').length === 1);
  t.$$('#tabs button')[2].click(); await sleep(50);
  t.$('[data-sec="memory"]').click(); await sleep(50);
  const rows = t.$$('.fact').map(f => f.textContent);
  t.$('[aria-label="Back to You"]').click(); await sleep(50); t.$('[data-sec="practice"]').click(); await sleep(50);
  rows.push(...t.$$('.fact').map(f => f.textContent));
  ok('You tab lists learned facts', rows.some(r => r.includes('Sleeps well lately')) && rows.some(r => r.includes('Has a sister named Ana')));
  ok('new word goes to the practice list', rows.some(r => r.includes('sleep in') && r.includes('dormir')));
  t.$$('#tabs button')[2].click(); await sleep(50);
  ok('You is a menu of sections', t.$$('.mrow').length === 7 && !t.$('.fact'));
  t.$('[data-sec="memory"]').click(); await sleep(50);
  const nFacts = t.$$('.fact').length;
  [...t.$$('button')].find(b => b.textContent === 'Forget everything').click(); await sleep(30);
  [...t.$$('#overlay button')].find(b => b.textContent === 'Continue').click(); await sleep(30);
  const fa = [...t.$$('#overlay button')].find(b => b.textContent === 'Forget all');
  ok('forget all is locked until FORGET is typed', fa && fa.disabled);
  fa.click(); await sleep(30);
  ok('nothing erased without typing', t.$$('.fact').length === nFacts && nFacts > 0);
  [...t.$$('#overlay button')].find(b => b.textContent === 'Cancel').click(); await sleep(30);
  ok('no page errors', t.errs.length === 0);
  done();
})();
