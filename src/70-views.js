/* ---------- views ---------- */
function go(tab) { S.tab = tab; S.screen = 'tabs'; render(); }
function setScreen(sc) { S.screen = sc; $('#app').dataset.screen = sc; }

function render() {
  setScreen(S.screen);
  const v = $('#view'); v.replaceChildren(); ui = {};
  if (!S.prof.onboarded) { setScreen('welcome'); v.append(viewWelcome()); return; }
  if (S.screen === 'chat' && S.cur) { v.append(viewChat()); return; }
  if (S.screen === 'summary' && S.sum) { v.append(viewSummary(S.sum)); return; }
  S.screen = 'tabs'; setScreen('tabs');
  v.append({ home: viewHome, hist: viewHist, you: viewYou }[S.tab]());
  v.scrollTop = 0;
  const tabs = $('#tabs'); tabs.replaceChildren(
    ...[['home', 'Today', 'home'], ['hist', 'Sessions', 'clock'], ['you', 'You', 'user']].map(([id, label, ic]) =>
      h('button', { class: S.tab === id ? 'on' : '', onclick: () => go(id), 'aria-current': S.tab === id ? 'page' : null }, ico(ic), label)));
}

function seg(opts, val, on) {
  return h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: v === val ? 'on' : '', onclick: () => on(v) }, l)));
}
const LEVELS = [
  ['A2', 'Básico', 'Entendo frases simples e me viro no dia a dia, mas travo e erro bastante. Preciso que falem devagar.'],
  ['B1', 'Intermediário', 'Converso sobre assuntos conhecidos e conto uma história simples, com pausas e erros frequentes. Me perco em conversas rápidas.'],
  ['B2', 'Intermediário avançado', 'Converso com razoável fluência e entendo filmes e reuniões no geral, mas ainda busco palavras e erro em frases mais complexas.'],
  ['C1', 'Avançado', 'Falo com fluência e naturalidade, inclusive no trabalho. Os erros são sutis: preposições, naturalidade, vocabulário preciso.']
];
function levelPicker(val, on) {
  return h('div', { class: 'lvls' },
    LEVELS.map(([id, name, desc]) => h('button', { class: 'lv' + (id === val ? ' on' : ''), 'aria-pressed': String(id === val), onclick: () => on(id) },
      h('div', { class: 'lv-h' }, h('b', null, id), h('span', null, name)),
      h('div', { class: 'small muted' }, desc))),
    h('div', { class: 'small muted' }, 'Na dúvida, escolha o nível de baixo. Se as conversas ficarem fáceis demais, suba depois.'));
}
function toggleRow(label, sub, val, on) {
  return h('div', { class: 'row' },
    h('div', null, h('div', null, label), sub ? h('div', { class: 'small muted' }, sub) : null),
    h('button', { class: 'sw' + (val ? ' on' : ''), role: 'switch', 'aria-checked': String(!!val), 'aria-label': label, onclick: () => on(!val) }));
}

function viewWelcome() {
  const s = S.settings;
  const name = h('input', { class: 'in', placeholder: 'What should I call you?', value: s.name, autocomplete: 'off' });
  const tutor = h('input', { class: 'in', placeholder: 'Sam', value: s.tutor, autocomplete: 'off' });
  let level = s.level;
  const lv = h('div');
  const drawLv = () => lv.replaceChildren(levelPicker(level, v => { level = v; drawLv(); }));
  drawLv();
  return h('div', { class: 'welcome' },
    h('h1', { class: 'serif' }, 'Let\'s talk every day.'),
    h('div', { class: 'muted' }, 'Short English sessions that feel like chatting with a friend. Answer by typing or by voice.'),
    h('ul', null,
      h('li', null, 'One session a day: a quick check-in, then a real-life scenario.'),
      h('li', null, 'A tutor with opinions: dry humor, pushback and the occasional provocation. You can tone it down in Settings.'),
      h('li', null, 'One gentle correction per message, never a lecture.'),
      h('li', null, 'Your tutor is an AI, not a therapist: it never diagnoses or labels you. It remembers only what you tell it, and you can see, edit or delete all of it in the You tab.')),
    h('label', { class: 'f' }, 'Your name'), name,
    h('label', { class: 'f' }, 'Your tutor\'s name'), tutor,
    h('label', { class: 'f' }, 'Your level (you can change it later)'), lv,
    h('div', { style: 'height:24px' }),
    h('button', { class: 'btn primary wide', onclick: () => {
      S.settings.name = name.value.trim().slice(0, 30);
      S.settings.tutor = tutor.value.trim().slice(0, 20) || 'Sam';
      S.settings.level = level; S.prof.onboarded = true; saveMain(); S.tab = 'home'; render();
    } }, 'Get started'));
}

function viewHome() {
  const s = S.settings, p = S.prof, t = today(), hr = new Date().getHours();
  const hello = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const todayDone = !!p.done[t + ':daily'];
  const doneSess = S.sessions.find(x => x.done && x.slot === 'daily' && x.endedAt && fmtDay(new Date(x.endedAt)) === t);
  const sc = SCENARIOS[dayIndex() % SCENARIOS.length];
  const resume = S.sessions.filter(x => !x.done && x.turns > 0 && Date.now() - x.startedAt < 6 * 36e5)
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  const known = S.facts.length + S.stories.length + S.people.reduce((a, x) => a + x.notes.length, 0);
  return h('div', { class: 'page' },
    h('div', { class: 'top' },
      h('h1', { class: 'serif' }, hello + (s.name ? ', ' + s.name : '') + '.'),
      h('div', { class: 'chips' },
        h('span', { class: 'chip' }, ico('flame'), streakNow() + ' day streak'),
        h('span', { class: 'chip' }, todayDone ? 'Today: done' : 'Today: open'),
        h('span', { class: 'chip' }, 'Level ' + s.level))),
    resume ? h('button', { class: 'card slot', onclick: () => resumeSession(resume) },
      h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, 'Continue: ' + resume.title), h('span', { class: 'min' }, resume.turns + '/' + resume.target)),
      h('div', { class: 'muted' }, 'Pick up where you left off')) : null,
    h('h2', null, 'Today\'s session'),
    todayDone
      ? h(doneSess ? 'button' : 'div', { class: 'card slot done', onclick: doneSess ? () => { S.sum = doneSess; S.screen = 'summary'; render(); } : null },
        h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, 'Done for today'), h('span', { class: 'min' }, 'next one tomorrow')),
        h('div', { class: 'muted' }, doneSess ? 'Tap to review your summary' : 'See you tomorrow'),
        h('span', { class: 'badge' }, ico('check'), 'Completed'))
      : h('button', { class: 'card slot', onclick: () => startSession({ slot: 'daily', type: 'daily', title: 'Today\'s session', scenario: sc, target: SLOTS[0].turns }) },
        h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, 'Check-in + real-life scenario'), h('span', { class: 'min' }, '~' + SLOTS[0].min + ' min')),
        h('div', { class: 'muted' }, 'Starts with a quick check-in, then: ' + sc.charAt(0).toLowerCase() + sc.slice(1))),
    h('button', { class: 'card slot', style: 'opacity:.8', onclick: () => startSession({ slot: 'free', type: 'free', title: 'Free chat', scenario: '', target: 8 }) },
      h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, 'Extra: free chat'), h('span', { class: 'min' }, 'optional')),
      h('div', { class: 'muted' }, 'Talk about anything. Does not count toward your streak.')),
    (s.news && !topicList().length) ? h('button', { class: 'card slot', onclick: () => go('you') },
      h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, 'Choose your news topics'), h('span', { class: 'min' }, '1 min')),
      h('div', { class: 'muted' }, s.tutor + ' can open sessions with a recent story you care about.')) : null,
    h('h2', null, s.tutor + ' and you'),
    h('button', { class: 'card knows', onclick: () => go('you') },
      h('div', null, h('div', null, known ? `${s.tutor} knows ${known} thing${known === 1 ? '' : 's'} about you` : `${s.tutor} is just getting to know you`),
        h('div', { class: 'small muted' }, 'Personal topics open up slowly, and only as you share. Tap to review.')),
      h('div', { class: 'bars' }, [0, 1, 2].map(i => h('i', { class: i < trustLevel() ? 'on' : '' })))));
}

function viewHist() {
  const list = S.sessions.filter(x => x.done).sort((a, b) => b.endedAt - a.endedAt).slice(0, 40);
  return h('div', { class: 'page' }, h('div', { class: 'top' }, h('h1', { class: 'serif' }, 'Sessions')),
    list.length ? list.map(x => h('button', { class: 'card hist', onclick: () => { S.sum = x; S.screen = 'summary'; render(); } },
      h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, x.title), h('span', { class: 'min' }, new Date(x.endedAt).toLocaleDateString())),
      h('div', { class: 'meta' }, h('span', null, `${x.turns} replies, ${x.voiceTurns} by voice`), h('span', null, `${(x.corrections || []).length} tips`))))
      : h('div', { class: 'muted' }, 'Your finished sessions will show up here.'));
}



