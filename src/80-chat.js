/* ---------- chat ---------- */
function autosize() { if (!ui.inp) return; ui.inp.style.height = 'auto'; ui.inp.style.height = Math.min(ui.inp.scrollHeight, 120) + 'px'; }
function syncSend() { if (ui.send) ui.send.disabled = S.busy || !ui.inp.value.trim(); }
function scrollEnd() { if (ui.thread) ui.thread.scrollTop = ui.thread.scrollHeight; }
function setBusy(b) { S.busy = b; syncSend(); }

function viewChat() {
  const c = S.cur, s = S.settings;
  ui.els = new Map();
  ui.prog = h('div', { class: 'pbars', 'aria-hidden': 'true' });
  ui.thread = h('div', { class: 'thread' });
  ui.live = h('div', { class: 'live' });
  ui.inp = h('textarea', { rows: '1', placeholder: 'Type or tap the mic', 'aria-label': 'Your answer' });
  ui.mic = h('button', { class: 'rb', 'aria-label': 'Speak', onclick: toggleMic }, ico('mic'));
  ui.send = h('button', { class: 'rb send', 'aria-label': 'Send', disabled: true, onclick: () => sendMessage() }, ico('send'));
  ui.hint = h('div', { class: 'hint' });
  ui.foot = h('div', { class: 'composer' }, ui.live, h('div', { class: 'box' }, ui.inp, ui.mic, ui.send), ui.hint);
  ui.inp.addEventListener('input', () => { autosize(); syncSend(); });
  ui.inp.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); if (!ui.send.disabled) sendMessage(); }
  });
  const eye = h('button', { class: 'ib' + (s.hide ? ' on' : ''), 'aria-label': 'Listening practice', onclick: () => {
    S.settings.hide = !S.settings.hide; saveMain(); eye.classList.toggle('on', S.settings.hide);
    ui.thread.querySelectorAll('.body .t').forEach(el => el.classList.toggle('veil', S.settings.hide));
  } }, ico('eye'));
  const root = h('section', { class: 'chat' },
    h('div', { class: 'chat-h' },
      h('button', { class: 'ib', 'aria-label': 'Leave session', onclick: leaveSession }, ico('back')),
      h('div', { class: 'ttl' }, h('b', null, c.title), ui.prog), h('span', { class: 'pcount' }),
      eye),
    ui.thread, ui.foot);
  if (c.hook) ui.thread.appendChild(newsCard(c.hook));
  c.messages.forEach(m => m.role === 'user' ? addUser(m) : addTutor(m, false));
  syncMic(); syncSend(); updateProg();
  if (c.turns >= c.target && c.messages.length) enterClosing();
  else if (!c.messages.length) respond();
  setTimeout(scrollEnd, 0);
  return root;
}
// Session progress as a waveform: one bar per reply, its height the length of the answer.
function updateProg() {
  if (!ui.prog || !S.cur) return;
  const c = S.cur, said = c.messages.filter(m => m.role === 'user');
  ui.prog.replaceChildren(...Array.from({ length: c.target }, (_, i) => {
    const w = said[i] ? words(said[i].text) : 0;
    return h('i', { class: said[i] ? 'on' : '', style: `height:${said[i] ? Math.round(5 + Math.min(1, w / 30) * 9) : 8}px` });
  }));
  const pc = ui.prog.closest('.chat-h')?.querySelector('.pcount'); if (pc) pc.textContent = `${Math.min(c.turns, c.target)}/${c.target}`;
}

function addTutor(m, speak) {
  const t = h('p', { class: 't' + (S.settings.hide ? ' veil' : ''), onclick: e => e.currentTarget.classList.remove('veil') }, m.text);
  const el = h('div', { class: 'msg tutor' }, h('div', { class: 'av' }, (S.settings.tutor[0] || 'S').toUpperCase()),
    h('div', { class: 'body' }, t, S.tts ? h('button', { class: 'spk', onclick: () => speakToggle(m.id, m.text, m.speech) }, ico('speaker'), 'Listen') : null));
  ui.thread.append(el); scrollEnd();
  if (speak && S.settings.auto) { S.speakBtn = el.querySelector('.spk'); S.speakKey = m.id; say(m.text, m.speech); }
}
function addUser(m) {
  const el = h('div', { class: 'msg user' }, h('div', { class: 'bub' }, m.text, m.voice ? ico('mic') : null));
  ui.thread.append(el); ui.els.set(m.id, el);
  if (m.correction) addTip(m);
  (m.newWords || []).forEach(w => addWordCard(m, w));
  scrollEnd();
}
function addTip(m) {
  const el = ui.els.get(m.id); if (!el) return;
  const c = m.correction;
  el.after(h('div', { class: 'tip' }, h('div', { class: 'lab' }, 'Say it better'),
    h('div', null, h('s', null, c.said), ' \u2192 ', h('b', null, c.better)),
    c.why ? h('div', { class: 'why' }, c.why) : null,
    S.tts ? h('button', { class: 'spk', onclick: () => speakToggle('tip' + m.id, c.better) }, ico('speaker'), 'Hear it') : null));
}
// A Portuguese word they used: the English word gets its own card, apart from grammar tips.
function addWordCard(m, w) {
  const el = ui.els.get(m.id); if (!el) return;
  let after = el; while (after.nextElementSibling && after.nextElementSibling.matches('.tip, .newword')) after = after.nextElementSibling;
  after.after(h('div', { class: 'newword' }, h('div', { class: 'lab' }, ico('speaker'), 'New word'),
    h('div', { class: 'nw-w' }, h('span', { class: 'muted' }, w.pt), ' \u2192 ', h('b', null, w.w)),
    w.ex ? h('div', { class: 'why' }, w.ex) : null,
    w.note ? h('div', { class: 'why' }, w.note) : null,
    S.tts ? h('button', { class: 'spk', onclick: () => speakToggle('nw' + m.id + w.w, w.ex || w.w) }, ico('speaker'), 'Hear it') : null));
}
function addTyping() { const el = h('div', { class: 'msg tutor' }, h('div', { class: 'av' }, (S.settings.tutor[0] || 'S').toUpperCase()), h('div', { class: 'typing', role: 'status', 'aria-label': 'Thinking' }, h('i'), h('i'), h('i'))); ui.thread.append(el); scrollEnd(); return el; }
function addError(e) {
  const noAi = e && e.message === 'no-ai';
  const known = e && ['network', 'rate_limited', 'not_granted', 'server', 'not_configured'].includes(e.code);
  const el = h('div', { class: 'err' }, noAi ? 'The AI is not available in this view.' : known ? e.message + ' Your message is safe.' : `Something went wrong while thinking${e && (e.code || e.message) ? ' (' + String(e.code || e.message).slice(0, 80) + ')' : ''}. Your message is safe.`,
    noAi ? null : h('div', null, h('button', { class: 'btn', onclick: () => { el.remove(); respond(); } }, 'Try again')));
  ui.thread.append(el); scrollEnd();
}

function newSession(o) {
  return { id: uid(), slot: o.slot, type: o.type, title: o.title, scenario: o.scenario || '', target: o.target, startedAt: Date.now(),
    messages: [], turns: 0, voiceTurns: 0, words: 0, vocab: [], corrections: [], newFacts: [], profiled: [], done: false };
}
async function startSession(o) {
  if (!S.ai) { S.ai = await Promise.race([S.aiP, sleep(6000).then(() => null)]); }
  if (!S.ai) { toast('The AI is not available in this view.'); return; }
  S.prof.hyp = null; // a reading from an earlier session is never carried over
  S.cur = newSession(o); S.screen = 'chat'; render();
}
function resumeSession(sess) { sess.lastTick = Date.now(); S.cur = sess; S.screen = 'chat'; render(); } // pause time is not counted
function leaveSession() {
  const c = S.cur;
  if (c.turns === 0) { S.sessions = S.sessions.filter(x => x.id !== c.id); Store.del('sessions', c.id); S.cur = null; S.screen = 'tabs'; try { S.tts?.stop(); } catch { /* ignore */ } render(); return; }
  dialog('Leave this session?', 'Finish now and see your summary, or pause and continue later today.', 'Finish now', finishSession, false, 'Pause',
    () => { try { S.tts?.stop(); } catch { /* ignore */ } S.cur = null; S.screen = 'tabs'; render(); });
}

async function sendMessage() {
  if (S.busy || !S.cur) return;
  const text = ui.inp.value.trim(); if (!text) return;
  const c = S.cur, voice = S.usedVoice;
  ui.inp.value = ''; autosize(); S.usedVoice = false;
  const m = { id: uid(), role: 'user', text, voice, ts: Date.now() };
  tick(c); c.messages.push(m); c.turns++; c.words += words(text); if (voice) c.voiceTurns++;
  S.prof.trust += 1 + (words(text) >= 25 ? 2 : 0);
  addUser(m); updateProg(); syncSend();
  await respond();
}

async function respond() {
  if (S.busy) return;
  const c = S.cur; setBusy(true);
  const typing = addTyping();
  try {
    if (c.messages.length === 0 && c.type === 'daily' && !c.hookTried && !c.care) {
      c.hookTried = true;
      try { c.hook = await fetchHook(); } catch { c.hook = null; }
      if (c.hook) { rememberHook(c.hook); if (ui.thread && S.cur === c) ui.thread.prepend(newsCard(c.hook)); }
      else delete c.hook;
    }
    const target = planTurn();
    const move = pickMove(target);
    const res = await ask(buildPrompt(target, move));
    typing.remove(); tick(c);
    applyResult(res, target);
    if (move) c.lastMove = move;
    if (isIntimate(target)) c.intimateTurn = c.turns;
  } catch (e) { typing.remove(); addError(e); }
  finally { setBusy(false); }
  if (S.cur === c) persistSession();
}

const fold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/["'“”‘’]/g, '').trim();
const relDim = r => {
  r = String(r || '').toLowerCase();
  if (/wife|husband|spouse|partner|girlfriend|boyfriend|fianc/.test(r)) return 'partner';
  if (/mother|father|mom|dad|parent|sister|brother|sibling|son\b|daughter|child|grand|aunt|uncle|cousin|family|in-law/.test(r)) return 'family';
  if (/boss|manager|colleague|coworker|co-worker|team|client|work/.test(r)) return 'colleagues';
  return 'friends';
};
function addFact(c, o) {
  const text = String(o.text || '').slice(0, 140);
  if (!text || S.facts.some(x => x.text.toLowerCase() === text.toLowerCase())) return null;
  const fact = { id: uid(), dim: o.dim, depth: clamp(+o.depth || 1, 1, 3), text, ts: Date.now(), sid: c.id };
  if (o.kind) fact.kind = o.kind;
  if (o.domain) fact.domain = o.domain;
  if (o.confirmed) fact.confirmed = true;
  S.facts.push(fact); Store.put('facts', fact); c.newFacts.push({ dim: fact.dim, text });
  if (fact.depth === 3) S.prof.trust += 2;
  return fact;
}
function addPersonNote(c, o) {
  const name = String(o.name || '').trim().slice(0, 40);
  if (!name) return;
  const dim = PEOPLE_DIMS.includes(o.dim) ? o.dim : relDim(o.relation);
  let p = S.people.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!p) {
    if (S.people.length >= 20) return;
    p = { id: uid(), name, relation: String(o.relation || '').trim().slice(0, 30) || REL_FALLBACK[dim], dim, notes: [], ts: Date.now() };
    S.people.push(p);
  }
  const text = String(o.text || '').trim().slice(0, 140);
  if (KINDS.includes(o.kind) && text && !p.notes.some(n => n.text.toLowerCase() === text.toLowerCase())) {
    p.notes.push({ k: o.kind, text, ts: Date.now() });
    c.newFacts.push({ dim: p.dim, text: `${p.name}: ${text}` });
    if (KIND_DEPTH[o.kind] === 3) S.prof.trust += 2;
  }
  Store.put('people', p);
}
const REL_FALLBACK = { partner: 'partner', family: 'family', friends: 'friend', colleagues: 'colleague' };
function addStory(c, o) {
  const title = String(o.title || '').trim().slice(0, 60), summary = String(o.summary || '').trim().slice(0, 220);
  if (!title || !summary || !STORY_KINDS.includes(o.kind) || S.stories.length >= 40) return;
  if (S.stories.some(x => x.title.toLowerCase() === title.toLowerCase())) return;
  const st = { id: uid(), kind: o.kind, title, summary, people: (Array.isArray(o.people) ? o.people : []).slice(0, 4).map(x => String(x).slice(0, 40)), ts: Date.now(), told: 0 };
  S.stories.push(st); Store.put('stories', st); c.newFacts.push({ dim: 'stories', text: `Story: ${title}` });
  if (STORY_DEPTH[o.kind] === 3) S.prof.trust += 2;
}
function addCare() {
  if (!ui.thread) return;
  ui.thread.append(h('div', { class: 'care' }, h('b', null, 'You do not have to carry this alone.'),
    h('div', null, 'If something heavy is going on, talk to someone you trust. In Brazil you can call CVV at 188 (free, 24 hours). In an emergency, call SAMU at 192.')));
  scrollEnd();
}

function applyResult(res, target) {
  const c = S.cur, now = Date.now();
  const reply = String(res.reply || '').trim(); if (!reply) throw Object.assign(new Error('The reply came back empty'), { code: 'empty' });
  const safety = res.safety === 'crisis' || res.safety === 'concern' ? res.safety : 'none';
  const careBefore = !!c.care;
  if (safety !== 'none') { c.care = true; S.prof.pauseUntil = now + 3 * DAY; }
  const learn = !c.care;                       // nothing is learned from or after a heavy moment
  const um = [...c.messages].reverse().find(m => m.role === 'user');
  const cr = res.correction;
  let mistakeKey = null;
  if (learn && um && cr && cr.said && cr.better && quotesMessage(cr.said, um.text)
    && String(cr.said).trim().toLowerCase() !== String(cr.better).trim().toLowerCase()) {
    um.correction = { said: String(cr.said).slice(0, 300), better: String(cr.better).slice(0, 300), why: String(cr.why || '').slice(0, 300) };
    c.corrections.push(um.correction); addTip(um);
    mistakeKey = noteMistake({ ...um.correction, pattern: cr.pattern });
  }
  if (um) for (const v of (Array.isArray(res.pt_words) ? res.pt_words : []).slice(0, 3)) {
    if (!v || !v.pt || !v.en || !fold(um.text).includes(fold(v.pt))) continue; // must really be in their message
    const item = { w: String(v.en).slice(0, 60), pt: String(v.pt).slice(0, 60), ex: String(v.ex || '').slice(0, 160), note: String(v.note || '').slice(0, 160), fromPt: true };
    if ((um.newWords ||= []).some(x => x.w.toLowerCase() === item.w.toLowerCase())) continue;
    um.newWords.push(item); addWordCard(um, item);
    if (!c.vocab.some(x => x.w.toLowerCase() === item.w.toLowerCase())) c.vocab.unshift(item);
  }
  if (learn) applyPractice(c, res, um, mistakeKey);
  if (learn) {
    // 1) a pending reading is stored only if the user confirmed it
    const hyp = S.prof.hyp;
    if (hyp && hyp.sid === c.id && c.turns > hyp.turn) {
      if (res.confirm === 'yes') { addFact(c, { dim: hyp.dim, depth: 3, text: hyp.text, kind: VK[hyp.dim], confirmed: true }); S.prof.hyp = null; }
      else if (res.confirm === 'no' || c.turns - hyp.turn >= 2) S.prof.hyp = null;
    }
    // 2) everything the user explicitly said
    for (const f of (Array.isArray(res.facts) ? res.facts : [])) {
      if (!f || !f.text || !DIMS[f.dim] || VK[f.dim]) continue;
      const fact = addFact(c, f);
      if (fact && f.thread && S.prof.threads.filter(t => !t.done).length < 12)
        S.prof.threads.push({ id: uid(), dim: f.dim, text: String(f.thread).slice(0, 140), created: now, done: false });
    }
    for (const p of (Array.isArray(res.people) ? res.people : []).slice(0, 4)) if (p) addPersonNote(c, p);
    for (const x of (Array.isArray(res.stories) ? res.stories : []).slice(0, 2)) if (x) addStory(c, x);
    for (const v of (Array.isArray(res.values) ? res.values : []).slice(0, 3)) {
      if (!v || !VK_DIM[v.kind] || !ACT[v.domain]) continue;
      addFact(c, { dim: VK_DIM[v.kind], depth: VK_DEPTH[v.kind], text: v.text, kind: v.kind, domain: v.domain });
    }
    // 3) a new reading is only a hypothesis until the user says yes
    if (target && target.kind === 'reflect' && !S.prof.hyp && res.reflection && res.reflection.claim) {
      const hd = DIMS[res.reflection.dim] ? res.reflection.dim : target.dim;
      S.prof.hyp = { id: uid(), text: String(res.reflection.claim).slice(0, 200), dim: hd, sid: c.id, turn: c.turns };
    }
    if (target) {
      const d = dimState(target.dim || 'you');
      if (target.kind === 'retell') { target.story.told = (target.story.told || 0) + 1; Store.put('stories', target.story); }
      else { d.lastAsked = now; d.asked++; if (res.declined) d.declinedUntil = now + 14 * DAY; else if (target.thread) target.thread.done = true; }
      c.profiled.push(c.turns);
    }
    recalcDims();
  }
  for (const v of (Array.isArray(res.vocab) ? res.vocab : []).slice(0, 2)) {
    if (v && v.w && !c.vocab.some(x => x.w.toLowerCase() === String(v.w).toLowerCase()))
      c.vocab.push({ w: String(v.w).slice(0, 60), pt: String(v.pt || '').slice(0, 80), ex: String(v.ex || '').slice(0, 160) });
  }
  if (learn) noteWords(c.vocab, c.id);
  const recentTagged = c.messages.filter(m => m.role === 'tutor').slice(-2).some(m => m.speech);
  const clean = stripTags(reply).slice(0, 600);
  const tm = { id: uid(), role: 'tutor', text: clean, ts: now };
  // a laugh only when the natural voice is on, not after a heavy moment, at most once every few replies
  if (cloudOn() && !c.care && !recentTagged && clean !== reply.trim()) tm.speech = reply.slice(0, 700);
  c.messages.push(tm); addTutor(tm, true);
  if (safety === 'crisis' && !careBefore) addCare();
  saveMain();
  if (c.turns >= c.target) enterClosing();
}
function persistSession() { if (S.cur) { const i = S.sessions.findIndex(x => x.id === S.cur.id); if (i < 0) S.sessions.push(S.cur); Store.put('sessions', S.cur); } }
function enterClosing() {
  ui.foot.replaceChildren(h('div', { class: 'finish' }, h('button', { class: 'btn primary wide', onclick: finishSession }, 'See my summary')));
}
function finishSession() {
  const c = S.cur; if (!c) return;
  try { S.tts?.stop(); } catch { /* ignore */ }
  tick(c); c.done = true; c.endedAt = Date.now(); c.minutes = Math.max(1, Math.round(c.activeMs / 6e4));
  if (c.turns >= 2) { S.prof.minutes += c.minutes; S.prof.sessions = (S.prof.sessions || 0) + 1; }
  // The daily session counts (streak, "done") only once at least half of it was completed.
  if (SLOTS.some(x => x.id === c.slot) && c.turns >= Math.ceil(c.target / 2)) {
    const p = S.prof, t = today();
    if (p.lastDay !== t) { p.streak = p.lastDay === yesterday() ? p.streak + 1 : 1; p.lastDay = t; }
    p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
    p.done[t + ':' + c.slot] = true;
  }
  persistSession(); saveMain();
  S.sum = c; S.cur = null; S.screen = 'summary'; render();
  setTimeout(checkMilestones, 400);
  setTimeout(() => syncNow(), 800); // after the debounced save: pull, merge, push
}

function viewSummary(c) {
  const s = S.settings;
  const voc = c.vocab || [], cor = c.corrections || [], nf = c.newFacts || [];
  return h('div', { class: 'page' },
    h('div', { class: 'top' }, h('h1', { class: 'serif' }, c.turns >= 2 ? 'Nice work.' : 'Session ended.'), h('div', { class: 'muted' }, c.title)),
    h('div', { class: 'stats' },
      [[c.turns, 'replies'], [c.voiceTurns, 'by voice'], [c.words, 'words'], [c.minutes || 1, 'minutes']].map(([n, l]) => h('div', { class: 'stat' }, h('b', null, n), h('span', null, l)))),
    voc[0] ? h('div', { class: 'phrase' }, h('div', { class: 'small muted' }, 'Phrase of the day'), h('div', { class: 'serif', style: 'font-size:22px;margin:4px 0' }, voc[0].w),
      voc[0].ex ? h('div', null, voc[0].ex) : null,
      S.tts ? h('button', { class: 'spk', onclick: () => speakToggle('ph', voc[0].w + '. ' + (voc[0].ex || '')) }, ico('speaker'), 'Listen') : null) : null,
    (c.practiced || []).length ? [h('h2', null, 'Practiced well'), h('div', { class: 'card' },
      h('div', null, [...new Set(c.practiced)].join(', ')),
      h('div', { class: 'small muted', style: 'margin-top:6px' }, 'Used correctly today, from your practice list.'))] : null,
    cor.length ? [h('h2', null, 'Worth remembering'), h('div', { class: 'card' }, cor.map(x => h('div', { class: 'corr' },
      h('div', null, h('s', null, x.said), ' \u2192 ', h('b', null, x.better)), x.why ? h('div', { class: 'small muted' }, x.why) : null,
      S.tts ? h('button', { class: 'spk', onclick: () => speakToggle('c' + x.better, x.better) }, ico('speaker'), 'Hear it') : null)))] : null,
    voc.length > 1 ? [h('h2', null, 'New words'), h('div', { class: 'card' }, voc.slice(1).map(v => h('div', { class: 'corr voc' }, h('b', null, v.w), v.pt ? h('span', { class: 'muted' }, ' \u00b7 ' + v.pt) : null, v.ex ? h('div', { class: 'small' }, v.ex) : null)))] : null,
    nf.length ? [h('h2', null, `${s.tutor} learned`), h('div', { class: 'card' }, nf.map(f => h('div', { class: 'fact' }, h('span', null, f.text))),
      h('div', { class: 'small muted', style: 'margin-top:8px' }, 'You can review or remove these in the You tab.'))] : null,
    h('div', { style: 'height:18px' }),
    h('button', { class: 'btn primary wide', onclick: () => { S.sum = null; go('home'); } }, 'Back to today'));
}

