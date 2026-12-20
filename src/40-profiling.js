/* ---------- progressive profiling ---------- */
// Chooses WHICH personal topic to bring up, how deep, and in which form. The model only phrases it.
// - topics unlock by sensitivity as trust grows (trust rises with each reply and with longer, personal answers)
// - depth climbs one step at a time (facts -> details -> feelings), never skipping (graded disclosure)
// - people dims target one person card and its next missing Love-Map field
// - stories dim targets the next missing story kind; values/goals/support target the least-covered life domain
// - open follow-up threads come first; declined topics rest 14 days; after a heavy moment all probing pauses 3 days
// - sometimes the turn is a REFLECTION: the tutor offers one tentative reading, stored only if the user confirms
const dimCount = k => S.facts.filter(f => f.dim === k).length
  + S.people.filter(p => p.dim === k).reduce((a, p) => a + p.notes.length, 0) + (k === 'stories' ? S.stories.length : 0);

function refine(k) {
  const p = S.prof, d = dimState(k), depth = d.depth + 1;
  const deep = x => x >= 3 && p.trust < 20;
  if (!p.hyp && p.trust >= 20 && dimCount(k) >= 2 && Math.random() < 0.4) return { kind: 'reflect', dim: k, depth: Math.max(1, d.depth) };
  if (PEOPLE_DIMS.includes(k)) {
    let best = null;
    for (const x of S.people.filter(q => q.dim === k)) {
      const have = new Set(x.notes.map(n => n.k));
      const next = KINDS.find(q => !have.has(q) && KIND_DEPTH[q] <= depth && !deep(KIND_DEPTH[q]));
      if (next && (!best || have.size < best.n)) best = { person: x, pkind: next, n: have.size };
    }
    if (best) return { kind: 'person', dim: k, depth: KIND_DEPTH[best.pkind], person: best.person, pkind: best.pkind };
    return { kind: 'dim', dim: k, depth };
  }
  if (k === 'stories') {
    const told = new Set(S.stories.map(x => x.kind));
    const ok = q => STORY_DEPTH[q] <= depth && !deep(STORY_DEPTH[q]);
    const sk = STORY_KINDS.find(q => !told.has(q) && ok(q)) || STORY_KINDS.find(q => ok(q)) || 'high';
    return { kind: 'story', dim: k, depth: STORY_DEPTH[sk], skind: sk };
  }
  if (VK[k]) {
    const counts = Object.keys(ACT).map(dm => [dm, S.facts.filter(f => f.dim === k && f.domain === dm).length + Math.random() * 0.5]);
    counts.sort((a, b) => a[1] - b[1]);
    return { kind: 'value', dim: k, depth, vkind: VK[k], domain: counts[0][0] };
  }
  return { kind: 'dim', dim: k, depth };
}

function pickTarget() {
  const now = Date.now(), p = S.prof, allowed = trustLevel();
  if (p.pauseUntil > now) return null;
  const threads = p.threads.filter(t => !t.done && DIMS[t.dim] && now - t.created > 6 * 36e5
    && DIMS[t.dim].sens <= allowed && dimState(t.dim).declinedUntil < now);
  if (threads.length && Math.random() < 0.7) {
    const t = threads[0];
    return { kind: 'dim', dim: t.dim, depth: clamp(dimState(t.dim).depth + 1, 1, 3), thread: t };
  }
  let best = null, bestScore = -Infinity;
  for (const k of Object.keys(DIMS)) {
    const d = dimState(k);
    if (DIMS[k].sens > allowed || d.declinedUntil > now || d.depth >= 3) continue;
    if (d.depth + 1 === 3 && p.trust < 20) continue;
    const days = d.lastAsked ? (now - d.lastAsked) / DAY : 99;
    const rest = d.lastAsked ? Math.min(days, 7) / 7 * 2 - (days < 1 ? 4 : 0) : 2;
    const basics = d.depth === 0 && DIMS[k].sens === 0 ? 1.5 : 0;
    const score = (3 - d.depth) * 1.2 + rest + basics - DIMS[k].sens * 0.4 + Math.random() * 0.6;
    if (score > bestScore) { bestScore = score; best = k; }
  }
  return best ? refine(best) : null;
}
function recentWords() {
  const u = (S.cur?.messages || []).filter(m => m.role === 'user').slice(-3);
  return u.length ? u.reduce((a, m) => a + words(m.text), 0) / u.length : 0;
}
function planTurn() {
  const c = S.cur;
  if (!c || c.care || c.type === 'roleplay' || S.prof.pauseUntil > Date.now()) return null;
  const n = c.turns;
  if (n >= c.target || c.profiled.includes(n)) return null;
  // Narrative practice: sometimes ask to retell a story told before (past tense, fluency)
  if (c.type === 'daily' && n === 1) {
    const pool = S.stories.filter(x => (x.told || 0) < 3);
    if (pool.length && Math.random() < 0.35) return { kind: 'retell', story: pool[Math.floor(Math.random() * pool.length)] };
    return null;
  }
  // daily: one personal question, during the check-in only. Other types: up to two.
  const want = c.type === 'daily' ? n === 2 : (n === 2 || (n === Math.max(4, c.target - 2) && recentWords() >= 8));
  return want ? pickTarget() : null;
}
// A correction must quote the LATEST user message, not an earlier one.
const norm = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);
function quotesMessage(said, text) {
  const a = norm(said), b = new Set(norm(text));
  return a.length > 0 && a.filter(w => b.has(w)).length / a.length >= 0.7;
}
function recalcDims() {
  const depth = {};
  const up = (k, d) => { if (DIMS[k]) depth[k] = Math.max(depth[k] || 0, d); };
  S.facts.forEach(f => up(f.dim, f.depth || 1));
  S.people.forEach(p => p.notes.forEach(n => up(p.dim, KIND_DEPTH[n.k] || 1)));
  S.stories.forEach(x => up('stories', STORY_DEPTH[x.kind] || 1));
  for (const k of Object.keys(DIMS)) dimState(k).depth = depth[k] || 0;
}

