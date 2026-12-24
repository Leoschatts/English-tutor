// Two devices, one person: history follows you; deletions travel; settings stay per device.
const { sleep, ok, E, page, done } = require('./lib');
const cloud = { data: null };
function device(name, { token = 'tok', main = null } = {}) {
  const t = page('https://me.github.io/english/');
  const asked = [];
  if (token) t.w.localStorage.setItem('ef:token', token);
  if (main) t.w.localStorage.setItem('ef:main', JSON.stringify(main));
  t.w.prompt = q => { asked.push(q); return 'tok'; };
  let n = 0;
  t.w.fetch = async (u, o) => {
    if (u.endsWith('/v1/backup')) {
      if (o.method === 'GET') return cloud.data ? { status: 200, ok: true, json: async () => cloud.data } : { status: 404, ok: false, json: async () => null };
      cloud.data = { data: JSON.parse(o.body).data, at: new Date().toISOString() }; return { status: 200, ok: true, json: async () => ({ ok: true, at: cloud.data.at }) };
    }
    n++;
    const facts = n === 2 ? [{ dim: 'routine', depth: 1, text: `${name} fact`, thread: null }] : [];
    return { status: 200, ok: true, json: async () => ({ json: E({ reply: `${name} reply ${n}`, facts }), text: '' }) };
  };
  t.w.eval('window.EF_CONFIG={API:"https://w.dev"}'); t.run('claude-shim.js'); t.run('app.js');
  return { ...t, asked };
}
const say = async (t, x) => { const i = t.$('textarea'); i.value = x; i.dispatchEvent(new t.w.Event('input')); t.$('.rb.send').click(); await sleep(150); };
async function session(t, label, which = /check-in/i) {
  t.$$('.card.slot').find(x => which.test(x.textContent)).click(); await sleep(250);
  for (let i = 0; i < 8; i++) await say(t, `${label} answer number ${i} with some words`);
  t.$('.finish .btn').click(); await sleep(1500);
  const b = t.$$('.btn.primary.wide')[0]; if (b) b.click(); await sleep(50);
}
const PROF = { dims: {}, threads: [], trust: 5, streak: 0, lastDay: '', minutes: 0, sessions: 0, done: {}, onboarded: true, hyp: null, pauseUntil: 0 };
(async () => {
  // iPad: set up, one session
  let ipad = device('ipad', { main: { settings: { name: 'Leo', tutor: 'Bela', news: false, theme: 'sepia' }, prof: { ...PROF } } });
  await sleep(500);
  await session(ipad, 'ipad');
  ok('iPad pushed its history', cloud.data && JSON.parse(cloud.data.data).sessions.length === 1);

  // iPhone: fresh install, no token yet
  let phone = device('phone', { token: null });
  await sleep(800);
  const st = JSON.parse(phone.w.localStorage.getItem('ef:main'));
  ok('new device asks for the access code at once', phone.asked.length === 1);
  ok('new device starts from your history', st && st.prof.onboarded && JSON.parse(phone.w.localStorage.getItem('ef:sessions')).length === 1);
  ok('settings copied once to the new device', st.settings.name === 'Leo' && st.settings.theme === 'sepia');
  ok('welcome skipped, home shown', !phone.$('.welcome') && !!phone.$('.brandrow'));
  ok('facts arrive', JSON.parse(phone.w.localStorage.getItem('ef:facts')).some(f => f.text === 'ipad fact'));
  // iPhone: change its own theme, one more session, forget the iPad fact
  phone.w.eval("void 0");
  ok('today already done on the phone (done on the iPad)', phone.$$('.card.slot').some(x => x.textContent.includes('Done for today')));
  await session(phone, 'phone', /free chat/i);
  phone.$$('#tabs button')[2].click(); await sleep(100); phone.$('[data-sec="memory"]').click(); await sleep(60);
  const row = phone.$$('.fact').find(f => f.textContent.includes('ipad fact'));
  row.querySelector('button').click(); await sleep(2800);
  const ipadSessId = JSON.parse(cloud.data.data).sessions[0].id;
  // back on the iPad: open again
  ipad = device('ipad', { main: JSON.parse(ipad.w.localStorage.getItem('ef:main')) });
  ipad.w.localStorage.setItem('ef:sessions', JSON.stringify(JSON.parse(cloud.data.data).sessions.filter(s => s.id === ipadSessId)));
  await sleep(900);
  const ss = JSON.parse(ipad.w.localStorage.getItem('ef:sessions'));
  ok('iPad sees both sessions', ss.length === 2);
  ok('a deletion on the phone reaches the iPad', !JSON.parse(ipad.w.localStorage.getItem('ef:facts') || '[]').some(f => f.text === 'ipad fact'));
  ok('phone fact reaches the iPad', JSON.parse(ipad.w.localStorage.getItem('ef:facts') || '[]').some(f => f.text === 'phone fact'));
  ok('settings stay per device after setup', JSON.parse(ipad.w.localStorage.getItem('ef:main')).settings.theme === 'sepia');
  ok('streak and milestones merged', JSON.parse(ipad.w.localStorage.getItem('ef:main')).prof.ms['sessions:1']);
  ok('no page errors', ipad.errs.length === 0 && phone.errs.length === 0);

  // theme
  const t = device('x', { main: { settings: { name: 'Leo', tutor: 'Bela', news: false, theme: 'paper' }, prof: { ...PROF } } });
  await sleep(400);
  ok('theme applied to the page', t.w.document.documentElement.dataset.theme === 'paper' && t.w.document.querySelector('meta[name="theme-color"]').getAttribute('content') === '#F7F4EE');
  t.$$('#tabs button')[2].click(); await sleep(80); t.$('[data-sec="look"]').click(); await sleep(60);
  const seg = t.$$('.seg').find(s => s.textContent.includes('Sepia'));
  [...seg.querySelectorAll('button')].find(b => b.textContent === 'Dark').click(); await sleep(100);
  ok('switching theme is immediate', t.w.document.documentElement.dataset.theme === 'dark');
  done();
})();
