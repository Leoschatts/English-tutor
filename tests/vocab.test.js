// Portuguese words become vocabulary cards and come back in later sessions.
const { sleep, ok, E, page, done } = require('./lib');
const PROF = (x = {}) => ({ dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 2, done: {}, onboarded: true, hyp: null, pauseUntil: 0, ...x });
function boot(canned, prof, sessions) {
  const t = page(); const prompts = []; let n = 0;
  t.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', news: false }, prof }));
  if (sessions) t.w.localStorage.setItem('ef:sessions', JSON.stringify(sessions));
  t.w.claude = { use: async nm => nm === 'sample' ? { json: async p => { prompts.push(p); return canned[Math.min(n++, canned.length - 1)]; } } : null };
  t.run('app.js'); return { ...t, prompts };
}
const say = async (t, x) => { const i = t.$('textarea'); i.value = x; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(250); };
const main = t => JSON.parse(t.w.localStorage.getItem('ef:main'));
(async () => {
  let t = boot([E({ reply: 'Hi.' }), E({ reply: 'Happy Christmas Eve! Sicilian wine, bold.', correction: { said: 'by ourself', better: 'by ourselves', why: 'plural', pattern: 'pronoun' },
    pt_words: [{ pt: 'véspera', en: 'Christmas Eve', ex: 'We had dinner on Christmas Eve.', note: '"Eve" é a noite antes.' }, { pt: 'saudade', en: 'longing', ex: 'x' }] })], PROF());
  await sleep(300); t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  await say(t, 'Today is "vespera" of Christmas. We made dinner by ourself.');
  const cards = t.$$('.newword');
  ok('new-word card shown next to the grammar tip', cards.length === 1 && t.$$('.tip').length === 1 && cards[0].textContent.includes('Christmas Eve') && cards[0].textContent.includes('We had dinner'));
  ok('accent-insensitive match, invented word ignored', cards[0].textContent.includes('véspera') && !t.$('.thread, body').textContent.includes('longing'));
  ok('prompt asks for pt_words and to reuse the word', t.prompts[1].includes('"pt_words"') && t.prompts[1].includes('use the English word naturally once'));
  // resume: card is rebuilt
  t.$('.chat-h .ib').click(); await sleep(50); [...t.$$('#overlay button')].find(b => b.textContent === 'Pause').click(); await sleep(100);
  t.$$('.card.slot').find(x => x.textContent.includes('Continue')).click(); await sleep(150);
  ok('card survives pause and resume', t.$$('.newword').length === 1);
  t.$('.chat-h .ib').click(); await sleep(50); [...t.$$('#overlay button')].find(b => b.textContent.includes('Finish')).click(); await sleep(1300);
  ok('summary lists the word', t.$('.page').textContent.includes('Christmas Eve'));
  const words = main(t).prof.practice.words;
  ok('saved to practice, marked as from Portuguese', words.some(w => w.w === 'Christmas Eve' && w.fromPt));

  // next session: comes first, retires when used
  const prof2 = PROF({ practice: { patterns: {}, words: [{ w: 'Christmas Eve', pt: 'véspera', ts: 1, sid: 'old', fromPt: true }, { w: 'a', pt: '', ts: 2, sid: 'old' }, { w: 'b', pt: '', ts: 3, sid: 'old' }, { w: 'c', pt: '', ts: 4, sid: 'old' }] } });
  t = boot([E({ reply: 'Hi.' }), E({ reply: 'Nice.' })], prof2);
  await sleep(300); t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  ok('Portuguese-origin word is recycled first', t.prompts[0].includes('"Christmas Eve"') && !t.prompts[0].includes('- "a"'));
  await say(t, 'On Christmas Eve we cooked.');
  await sleep(600);
  ok('using it retires it', !main(t).prof.practice.words.some(w => w.w === 'Christmas Eve'));
  ok('no page errors', t.errs.length === 0);
  done();
})();
