/* ---------- reading theme ---------- */
// auto: Paper by day, Dark when the device is in dark mode.
const THEME_BG = { paper: '#F7F4EE', sepia: '#F3EAD7', white: '#FFFFFF', dark: '#0A0A0A' };
function applyTheme() {
  const t = (S.settings && S.settings.theme) || 'auto';
  document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  const bg = dark ? THEME_BG.dark : THEME_BG[t] || THEME_BG.paper;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', bg));
}
/* ---------- sync between devices (through the proxy's cloud backup) ---------- */
// One person, one device at a time: on open, the app pulls the cloud copy and merges it item by item;
// at the end of a session it pushes the merged result. Deletions travel as tombstones.
const SYNC_COLLS = ['facts', 'people', 'stories', 'sessions'];
const lc = t => String(t || '').trim().toLowerCase();
function unionBy(a, b, key, pick) {
  const m = new Map();
  for (const x of [...(a || []), ...(b || [])]) { if (!x) continue; const k = key(x); const y = m.get(k); m.set(k, y ? pick(y, x) : x); }
  return [...m.values()];
}
const newer = (f) => (x, y) => (f(y) > f(x) ? y : x);
function mergeColl(c, a, b) {
  if (c === 'facts') return unionBy(a, b, x => lc(x.text), newer(x => x.ts || 0));
  if (c === 'stories') return unionBy(a, b, x => lc(x.title), (x, y) => ({ ...(y.ts > x.ts ? y : x), told: Math.max(x.told || 0, y.told || 0) }));
  if (c === 'people') return unionBy(a, b, x => lc(x.name), (x, y) => ({ ...x, notes: unionBy(x.notes, y.notes, n => lc(n.text), newer(n => n.ts || 0)) }));
  // sessions: a finished one beats an open one, then the longer one
  return unionBy(a, b, x => x.id, (x, y) => (!!y.done !== !!x.done ? (y.done ? y : x) : ((y.messages || []).length > (x.messages || []).length ? y : x)));
}
function mergeProf(a, b) {
  const p = { ...a };
  const dims = { ...(a.dims || {}) };
  for (const [k, v] of Object.entries(b.dims || {})) { const u = dims[k]; dims[k] = !u ? v : ((v.lastAsked || 0) > (u.lastAsked || 0) ? { ...u, ...v } : u); }
  p.dims = dims;
  p.threads = unionBy(a.threads, b.threads, t => t.id, (x, y) => ({ ...x, done: !!(x.done || y.done) }));
  p.trust = Math.max(a.trust || 0, b.trust || 0);
  if ((b.lastDay || '') > (a.lastDay || '') || (b.lastDay === a.lastDay && (b.streak || 0) > (a.streak || 0))) { p.lastDay = b.lastDay; p.streak = b.streak; }
  p.bestStreak = Math.max(a.bestStreak || 0, b.bestStreak || 0, p.streak || 0);
  for (const k of ['minutes', 'sessions', 'pauseUntil']) p[k] = Math.max(a[k] || 0, b[k] || 0);
  p.done = { ...(b.done || {}), ...(a.done || {}) };
  p.onboarded = !!(a.onboarded || b.onboarded);
  p.hyp = a.hyp || b.hyp || null;
  const ms = { ...(b.ms || {}) };
  for (const [k, t] of Object.entries(a.ms || {})) ms[k] = ms[k] ? Math.min(ms[k], t) : t;
  p.ms = ms;
  p.deleted = { ...(b.deleted || {}), ...(a.deleted || {}) };
  const pa = a.practice || {}, pb = b.practice || {};
  const gone = { ...(pb.gone || {}), ...(pa.gone || {}) };
  const patterns = { ...(pb.patterns || {}) };
  for (const [k, v] of Object.entries(pa.patterns || {})) patterns[k] = !patterns[k] || (v.last || 0) >= (patterns[k].last || 0) ? v : patterns[k];
  for (const k of Object.keys(patterns)) if (gone['p:' + k] && gone['p:' + k] >= (patterns[k].last || 0)) delete patterns[k];
  const words = unionBy(pa.words, pb.words, w => lc(w.w), newer(w => w.ts || 0)).filter(w => !(gone['w:' + lc(w.w)] >= (w.ts || 0))).sort((x, y) => (x.ts || 0) - (y.ts || 0)).slice(-40);
  p.practice = { patterns, words, gone };
  p.news = { urls: [...new Set([...((b.news || {}).urls || []), ...((a.news || {}).urls || [])])].slice(-30), topic: (a.news || {}).topic || (b.news || {}).topic || '' };
  return p;
}
// local wins on settings (they are per device), except on a device that was never set up
function mergeAll(local, remote) {
  const fresh = !local.main.prof.onboarded;
  const out = { main: { settings: fresh ? { ...remote.main.settings, voiceId: '' } : local.main.settings, prof: mergeProf(local.main.prof, remote.main.prof || {}) } };
  const dead = out.main.prof.deleted || {};
  for (const c of SYNC_COLLS) out[c] = mergeColl(c, local[c], remote[c] || []).filter(x => !(dead[c + ':' + x.id]));
  return out;
}
function snapshot() { return { main: { settings: S.settings, prof: S.prof }, facts: S.facts, people: S.people, stories: S.stories, sessions: S.sessions }; }
async function applySnapshot(d) {
  S.settings = { ...DEF_SETTINGS, ...d.main.settings }; S.prof = { ...newProf(), ...d.main.prof };
  for (const c of SYNC_COLLS) S[c] = d[c];
  Store.setMain({ settings: S.settings, prof: S.prof });
  for (const c of SYNC_COLLS) { if (Store.mode === 'local') Store.lsSet(c, d[c]); else for (const o of d[c]) Store.put(c, o); }
  await Store.q;
  recalcDims(); applyTheme();
}
async function syncNow({ ask = false, quiet = true } = {}) {
  if (!S.bk || S.syncing || S.cur) return false;   // never under an open session
  S.syncing = true;
  try {
    let b = null;
    try { b = await S.bk.pull(ask); } catch (e) { if (e && e.code === 'backup_off') S.bk = null; return false; }
    if (b && b.data) {
      let remote; try { remote = JSON.parse(b.data); } catch { remote = null; }
      if (remote && remote.app === 'english-sessions' && remote.main) {
        const before = JSON.stringify(snapshot());
        const merged = mergeAll(snapshot(), remote);
        if (JSON.stringify(merged) !== before) {
          await applySnapshot(merged);
          if (S.screen === 'tabs' || S.screen === 'welcome') render();
          if (!quiet) toast('Synced with your other device.');
        }
      }
    }
    await cloudPush(true);
    try { localStorage.setItem('ef:pulledAt', String(Date.now())); } catch { /* ignore */ }
    return true;
  } finally { S.syncing = false; }
}
