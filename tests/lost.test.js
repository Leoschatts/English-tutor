// A reply lost to an error: the tutor is told, so it does not pretend it answered.
const { sleep, ok, E, page, done } = require('./lib');
(async () => {
  const t = page(); const prompts = []; let n = 0;
  t.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', news: false }, prof: { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 1, done: {}, onboarded: true, hyp: null, pauseUntil: 0 } }));
  t.w.claude = { use: async nm => nm === 'sample' ? { json: async p => { prompts.push(p); n++; if (n === 2 || n === 3) throw Object.assign(new Error('x'), { code: 'server', message: 'The tutor is unavailable (502).' }); return E({ reply: 'reply ' + n }); } } : null };
  t.run('app.js'); await sleep(300);
  t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  const say = async x => { const i = t.$('textarea'); i.value = x; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(200); };
  await say('First message about Carol');   // fails (n=2)
  await say('Can you repeat?');             // fails (n=3)
  await say('Hello again');                 // works (n=4)
  const p = prompts[3];
  const notes = (p.match(/Your reply to this message was lost/g) || []).length;
  ok('lost replies are flagged in the prompt', notes === 2 && p.includes('USER: First message about Carol\n(Your reply'));
  ok('normal turns carry no such note', !prompts[0].includes('was lost'));
  done();
})();
