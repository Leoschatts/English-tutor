// Active time, progress tab, milestones and the celebration.
const { sleep, ok, E, page, done } = require('./lib');
const PROF = (x = {}) => ({ dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 0, done: {}, onboarded: true, hyp: null, pauseUntil: 0, ...x });
function boot(prof, sessions = [], reduce = false) {
  const t = page();
  t.w.matchMedia = q => ({ matches: reduce && /reduce/.test(q) });
  t.w.localStorage.setItem('ef:main', JSON.stringify({ settings: { name: 'Leo', tutor: 'Sam', news: false }, prof }));
  t.w.localStorage.setItem('ef:sessions', JSON.stringify(sessions));
  t.w.claude = { use: async n => n === 'sample' ? { json: async () => E({ reply: 'ok' }) } : null };
  // controllable clock
  let now = Date.UTC(2026, 11, 20, 22, 0, 0); const RD = t.w.Date;
  t.clock = ms => { now += ms; };
  t.w.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
  t.run('app.js');
  return t;
}
const say = async (t, x) => { const i = t.$('textarea'); i.value = x; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(150); };
const main = t => JSON.parse(t.w.localStorage.getItem('ef:main'));
const sess = t => JSON.parse(t.w.localStorage.getItem('ef:sessions'));

(async () => {
  let t = boot(PROF());
  await sleep(300);
  t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  t.clock(60e3); await say(t, 'one two three');            // 1 min typing
  t.clock(30 * 60e3); await say(t, 'back after a long break'); // 30 min gap -> capped at 4
  t.clock(2 * 60e3); await say(t, 'third answer');           // 2 min
  // pause and resume: the pause is not counted
  t.$('.chat-h .ib').click(); await sleep(50);
  [...t.$$('#overlay button')].find(b => b.textContent === 'Pause').click(); await sleep(100);
  t.clock(60 * 60e3);
  t.$$('.card.slot').find(x => x.textContent.includes('Continue')).click(); await sleep(150);
  t.clock(60e3); await say(t, 'fourth answer');              // 1 min
  t.$('.chat-h .ib').click(); await sleep(50);
  [...t.$$('#overlay button')].find(b => b.textContent.includes('Finish')).click(); await sleep(1300);
  const s0 = sess(t)[0];
  ok('active time caps long gaps and skips pauses (about 8 min)', s0.minutes === 8);
  ok('summary shows active minutes', t.$$('.stat').some(x => x.textContent.includes('8minutes')));
  ok('first milestone celebrated with fireworks', !!t.$('.celebrate') && t.$('.celebrate').textContent.includes('First session') && !!t.$('.celebrate canvas'));
  ok('milestone stored', !!main(t).prof.ms['sessions:1']);
  t.$$('.celebrate button').find(b => b.textContent === 'Nice').click(); await sleep(50);
  ok('celebration closes', !t.$('.celebrate'));
  t.$('.btn.primary.wide').click(); await sleep(50);
  t.$$('#tabs button')[1].click(); await sleep(80);
  ok('tab is called Progress', t.$$('#tabs button')[1].textContent.includes('Progress') && t.$('h1').textContent === 'Progress');
  ok('12 weekly bars, current week filled', t.$$('.wk-c').length === 12 && t.$('.wk-c.now i').style.height !== '0%');
  ok('30 day squares, one active', t.$$('.days i').length === 30 && t.$$('.days i.l1').length === 1);
  ok('total practice tile', t.$('.stats').textContent.includes('8 min'));
  ok('milestone ladders with next targets', t.$$('.ms').length === 5 && t.$('.ms').textContent.includes('/ 1 h'));
  ok('earned chip listed', t.$$('.earned .chip').some(c => c.textContent.includes('First session')));
  ok('session list shows time', t.$$('.card.hist').some(c => c.textContent.includes('8 min')));
  t.$$('.wk-c')[11].click(); await sleep(20);
  ok('tapping a bar shows its value', t.$('.chart-tip').textContent.includes('8 min'));
  ok('no page errors', t.errs.length === 0);

  // legacy sessions (minutes only) count; several milestones at once; no repeat
  const old = []; for (let i = 0; i < 10; i++) old.push({ id: 'o' + i, done: true, turns: 6, words: 600, voiceTurns: 3, minutes: 7, endedAt: Date.UTC(2026, 11, 1 + i, 12), title: 'Old' });
  t = boot(PROF({ streak: 6, lastDay: '2026-12-19', bestStreak: 6 }), old);
  await sleep(300);
  t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  for (let i = 0; i < 8; i++) { t.clock(60e3); await say(t, 'answer number ' + i); }
  t.$('.finish .btn').click(); await sleep(1300);
  const ms = main(t).prof.ms;
  ok('legacy minutes count toward hours (70+8 min = 1 h)', !!ms['hours:1']);
  ok('streak milestone from 7-day streak', !!ms['streak:7'] && main(t).prof.bestStreak === 7);
  ok('sessions:10 and words:5000 reached', !!ms['sessions:10'] && !!ms['words:5000']);
  ok('one celebration lists several', t.$('.celebrate').textContent.includes('milestones reached'));
  const before = Object.keys(ms).length;
  t.$$('.celebrate button')[0].click(); await sleep(30);
  t.w.eval('void 0');
  ok('milestones are not celebrated twice', Object.keys(main(t).prof.ms).length === before);

  // reduced motion: card without canvas
  t = boot(PROF());
  await sleep(300);
  t.$$('.card.slot').find(x => x.textContent.includes('Check-in')).click(); await sleep(250);
  t.w.matchMedia = q => ({ matches: /reduce/.test(q) });
  for (let i = 0; i < 2; i++) { t.clock(60e3); await say(t, 'hi ' + i); }
  t.$('.chat-h .ib').click(); await sleep(50);
  [...t.$$('#overlay button')].find(b => b.textContent.includes('Finish')).click(); await sleep(1300);
  ok('reduced motion: card, no fireworks', !!t.$('.celebrate') && !t.$('.celebrate canvas'));
  done();
})();
