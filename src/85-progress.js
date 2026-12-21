/* ---------- progress: active time, milestones, celebration ---------- */
// Active time: gaps between interactions count up to 4 minutes, so a paused or forgotten
// session does not inflate the hours.
const GAP_CAP = 4 * 6e4;
function tick(c) {
  const now = Date.now();
  c.activeMs = (c.activeMs || 0) + clamp(now - (c.lastTick || c.startedAt || now), 0, GAP_CAP);
  c.lastTick = now;
}
const sessMin = x => x.activeMs ? x.activeMs / 6e4 : (x.minutes || 0);
function stats() {
  const done = S.sessions.filter(x => x.done && x.turns >= 2);
  const byDay = {}; let min = 0, wordsN = 0, voice = 0;
  for (const x of done) {
    const d = fmtDay(new Date(x.endedAt)), m = sessMin(x);
    byDay[d] = (byDay[d] || 0) + m; min += m; wordsN += x.words || 0; voice += x.voiceTurns || 0;
  }
  const cur = streakNow();
  return { sessions: done.length, min, words: wordsN, voice, byDay, streak: cur, best: Math.max(S.prof.bestStreak || 0, cur) };
}
const fmtTime = m => m < 60 ? Math.round(m) + ' min' : (m / 60).toFixed(m < 600 ? 1 : 0) + ' h';

// Milestones: five ladders. Each rung is checked against the stats above.
const LADDERS = [
  { key: 'hours', label: 'Practice time', val: s => s.min / 60, steps: [1, 5, 10, 25, 50, 100], name: n => `${n} hour${n > 1 ? 's' : ''} of practice`, unit: 'h' },
  { key: 'streak', label: 'Streak', val: s => s.best, steps: [3, 7, 14, 30, 60, 100], name: n => `${n}-day streak`, unit: 'days' },
  { key: 'sessions', label: 'Sessions', val: s => s.sessions, steps: [1, 10, 25, 50, 100, 250], name: n => n === 1 ? 'First session' : `${n} sessions`, unit: '' },
  { key: 'words', label: 'Words you wrote or said', val: s => s.words, steps: [1000, 5000, 10000, 25000, 50000], name: n => `${n.toLocaleString('en-US')} words`, unit: '' },
  { key: 'voice', label: 'Replies by voice', val: s => s.voice, steps: [25, 100, 250, 500], name: n => `${n} replies by voice`, unit: '' }
];
const MILESTONES = LADDERS.flatMap(l => l.steps.map(n => ({ id: l.key + ':' + n, ladder: l, n, name: l.name(n) })));
function checkMilestones() {
  const s = stats(), got = (S.prof.ms ||= {}), fresh = [];
  for (const m of MILESTONES) if (!got[m.id] && m.ladder.val(s) >= m.n) { got[m.id] = Date.now(); fresh.push(m); }
  if (fresh.length) { saveMain(); celebrate(fresh); }
  return fresh;
}

/* fireworks */
function celebrate(list) {
  const reduce = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const top = list[list.length - 1];
  const wrap = h('div', { class: 'celebrate', role: 'dialog', 'aria-label': 'Milestone reached' });
  const canvas = reduce ? null : h('canvas', { 'aria-hidden': 'true' });
  let stop = false;
  const close = () => { stop = true; wrap.remove(); };
  const card = h('div', { class: 'cele-card' },
    h('div', { class: 'small muted' }, list.length > 1 ? `${list.length} milestones reached` : 'Milestone reached'),
    h('div', { class: 'serif cele-t' }, top.name),
    list.length > 1 ? h('div', { class: 'small' }, list.slice(0, -1).map(m => m.name).join(' · ')) : null,
    h('button', { class: 'btn primary wide', style: 'margin-top:14px', onclick: close }, 'Nice'));
  if (canvas) wrap.append(canvas);
  wrap.append(card);
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target === canvas) close(); });
  document.body.append(wrap);
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.width = innerWidth * dpr, H = canvas.height = innerHeight * dpr;
  const COLORS = ['#D97757', '#E8B04B', '#F6E4DB', '#8DB591', '#C6613F', '#FFFFFF'];
  const parts = [], rockets = [];
  let t0 = performance.now(), launched = 0;
  const launch = () => {
    rockets.push({ x: W * (0.2 + Math.random() * 0.6), y: H, vx: (Math.random() - 0.5) * 2 * dpr, vy: -(15 + Math.random() * 4) * dpr,
      ty: H * (0.12 + Math.random() * 0.3), c: COLORS[launched % COLORS.length] });
    launched++;
  };
  const burst = r => {
    const n = 70;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sp = (2.5 + Math.random() * 5) * dpr;
      parts.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: Math.random() < 0.7 ? r.c : COLORS[(Math.random() * COLORS.length) | 0] });
    }
  };
  // Physics is scaled by elapsed time (k = 1 at 60 fps), so 120 Hz screens look the same.
  let last = t0;
  const frame = now => {
    if (stop) return;
    const el = now - t0, k = Math.min(3, Math.max(0.2, (now - last) / 16.67)); last = now;
    if (el < 2600 && launched < Math.floor(el / 320) + 1) launch();
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = `rgba(0,0,0,${Math.min(1, 0.22 * k)})`; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; r.x += r.vx * k; r.y += r.vy * k; r.vy += 0.12 * dpr * k;
      ctx.fillStyle = r.c; ctx.beginPath(); ctx.arc(r.x, r.y, 2.2 * dpr, 0, 7); ctx.fill();
      if (r.y <= r.ty || r.vy >= 0) { burst(r); rockets.splice(i, 1); }
    }
    const drag = Math.pow(0.985, k);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.x += p.vx * k; p.y += p.vy * k; p.vx *= drag; p.vy = p.vy * drag + 0.06 * dpr * k; p.life -= 0.012 * k;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = p.life; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 * dpr, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (el < 6000 || parts.length) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* progress tab */
function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function viewProgress() {
  const s = stats(), got = S.prof.ms || {};
  const thisWeek = weekStart(new Date());
  // minutes per week, last 12 weeks
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const a = new Date(thisWeek); a.setDate(a.getDate() - 7 * i);
    let m = 0; for (let k = 0; k < 7; k++) { const d = new Date(a); d.setDate(d.getDate() + k); m += s.byDay[fmtDay(d)] || 0; }
    weeks.push({ a, m });
  }
  const maxW = Math.max(30, ...weeks.map(w => w.m));
  const tip = h('div', { class: 'small muted chart-tip' }, 'Tap a bar for details.');
  const chart = h('div', { class: 'wk', role: 'img', 'aria-label': 'Minutes per week, last 12 weeks: ' + weeks.map(w => `${w.a.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${Math.round(w.m)} min`).join(', ') },
    weeks.map((w, i) => {
      const lab = `Week of ${w.a.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${fmtTime(w.m)}`;
      return h('button', { class: 'wk-c' + (i === 11 ? ' now' : ''), title: lab, 'aria-label': lab, onclick: () => { tip.textContent = lab; } },
        h('i', { style: `height:${w.m ? Math.max(4, w.m / maxW * 100) : 0}%` }));
    }));
  // last 30 days
  const days = [];
  for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const m = s.byDay[fmtDay(d)] || 0; days.push({ d, m }); }
  const lvl = m => m <= 0 ? 0 : m < 10 ? 1 : m < 20 ? 2 : 3;
  const active30 = days.filter(x => x.m > 0).length;
  // milestones: next rung per ladder + earned list
  const ladders = LADDERS.map(l => {
    const v = l.val(s), next = l.steps.find(n => v < n), prev = [...l.steps].reverse().find(n => v >= n) || 0;
    const shown = l.key === 'hours' ? (Math.round(v * 10) / 10).toString() : Math.floor(v).toLocaleString('en-US');
    return h('div', { class: 'ms' },
      h('div', { class: 'ms-t' }, h('span', null, l.label), h('span', { class: 'small muted' }, next ? `${shown} / ${next.toLocaleString('en-US')}${l.unit ? ' ' + l.unit : ''}` : 'All done')),
      h('div', { class: 'ms-bar' }, h('i', { style: `width:${next ? Math.min(100, (v - prev) / (next - prev) * 100) : 100}%` })));
  });
  const earned = MILESTONES.filter(m => got[m.id]).sort((a, b) => got[b.id] - got[a.id]);
  const list = S.sessions.filter(x => x.done).sort((a, b) => b.endedAt - a.endedAt).slice(0, 40);
  return h('div', { class: 'page' }, h('div', { class: 'top' }, h('h1', { class: 'serif' }, 'Progress')),
    h('div', { class: 'stats' },
      [[fmtTime(s.min), 'total practice'], [fmtTime(weeks[11].m), 'this week'], [s.streak, `day streak (best ${s.best})`], [s.sessions, 'sessions']]
        .map(([n, l]) => h('div', { class: 'stat' }, h('b', null, n), h('span', null, l)))),
    h('h2', null, 'Minutes per week'),
    h('div', { class: 'card' }, chart, h('div', { class: 'wk-ax small muted' }, h('span', null, '12 weeks ago'), h('span', null, 'this week')), tip),
    h('h2', null, 'Last 30 days'),
    h('div', { class: 'card' },
      h('div', { class: 'days', role: 'img', 'aria-label': `${active30} of the last 30 days with practice` }, days.map(x => h('i', { class: 'l' + lvl(x.m), title: `${x.d.toLocaleDateString()}: ${fmtTime(x.m)}` }))),
      h('div', { class: 'small muted', style: 'margin-top:8px' }, `${active30} of 30 days practiced. Stronger color means more time (under 10, 10 to 20, 20+ minutes).`)),
    h('h2', null, 'Milestones'),
    h('div', { class: 'card' }, ladders,
      earned.length ? h('div', { class: 'earned' }, earned.map(m => h('span', { class: 'chip' }, ico('check'), m.name))) : h('div', { class: 'small muted', style: 'margin-top:10px' }, 'Your first milestone comes with your first finished session.')),
    h('div', { class: 'small muted', style: 'margin:8px 2px 0' }, 'Time counts while you are actively in a session; pauses longer than 4 minutes are not counted.'),
    h('h2', null, 'Sessions'),
    list.length ? list.map(x => h('button', { class: 'card hist', onclick: () => { S.sum = x; S.screen = 'summary'; render(); } },
      h('div', { class: 'slot-t' }, h('span', { class: 'serif' }, x.title), h('span', { class: 'min' }, new Date(x.endedAt).toLocaleDateString())),
      h('div', { class: 'meta' }, h('span', null, `${fmtTime(sessMin(x))}, ${x.turns} replies, ${x.voiceTurns} by voice`), h('span', null, `${(x.corrections || []).length} tips`))))
      : h('div', { class: 'muted' }, 'Your finished sessions will show up here.'));
}
