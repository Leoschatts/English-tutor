/* ---------- practice: recycle mistakes and new words ---------- */
// Mistakes are grouped by pattern; a pattern leaves the list after two correct uses in a row.
// Words learned in earlier sessions come back until the user uses one on their own.
const PATTERNS = {
  tense: 'verb tenses', form: 'verb forms', article: 'articles (a, an, the)', prep: 'prepositions',
  plural: 'plurals and countables', order: 'word order', choice: 'word choice', colloc: 'collocations',
  pronoun: 'pronouns', question: 'question forms', friend: 'false friends', other: 'other'
};
const PRACTICE_DONE = 2, MAX_PATTERNS = 3, MAX_WORDS = 3;
const pr = () => {
  const p = (S.prof.practice ||= { patterns: {}, words: [] });
  p.patterns ||= {}; p.words ||= [];
  return p;
};
function noteMistake(cr) {
  const k = PATTERNS[cr.pattern] && cr.pattern !== 'other' ? cr.pattern : null;
  if (!k) return null;
  const p = (pr().patterns[k] ||= { n: 0, ok: 0 });
  p.n++; p.ok = 0; p.ex = { said: cr.said, better: cr.better }; p.last = Date.now();
  if (pr().gone) delete pr().gone['p:' + k];
  return k;
}
function noteWords(list, sid) {
  const ws = pr().words;
  for (const v of list) {
    if (!v || !v.w || ws.some(x => x.w.toLowerCase() === v.w.toLowerCase())) continue;
    ws.push({ w: v.w, pt: v.pt || '', ts: Date.now(), sid, ...(v.fromPt ? { fromPt: true } : {}) });
    if (pr().gone) delete pr().gone['w:' + v.w.trim().toLowerCase()];
  }
  if (ws.length > 40) ws.splice(0, ws.length - 40);
}
function practiceTargets() {
  const c = S.cur; if (!c || c.care) return null;
  const pats = Object.entries(pr().patterns).filter(([, v]) => v.ok < PRACTICE_DONE)
    .sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, MAX_PATTERNS).map(([k, v]) => ({ k, ...v }));
  const older = pr().words.filter(x => x.sid !== c.id);
  // words they needed in Portuguese come back first
  const words = [...older.filter(x => x.fromPt).reverse(), ...older.filter(x => !x.fromPt).reverse()].slice(0, MAX_WORDS);
  return pats.length || words.length ? { pats, words } : null;
}
function practiceBlock(tg) {
  if (!tg) return '';
  const p = tg.pats.map(x => `- ${x.k} (${PATTERNS[x.k]}): they once said "${x.ex.said}", better "${x.ex.better}"`).join('\n');
  const w = tg.words.map(x => `- "${x.w}"${x.pt ? ' (' + x.pt + ')' : ''}`).join('\n');
  return `\nPRACTICE TARGETS (recycle quietly: never announce them, never quiz, never say "let's practice"; use at most one per reply)\n`
    + (p ? `Mistake patterns: steer toward a sentence where they would naturally need this structure.\n${p}\n` : '')
    + (w ? `Words from earlier sessions: create a natural chance for them to use one, or use it yourself once so they pick it up.\n${w}\n` : '')
    + (p ? `In "practiced", list only the pattern keys above that the LATEST USER MESSAGE used correctly.\n` : '');
}
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "sleep in" also matches "slept in"? No: only regular endings (s, es, ed, ing), on purpose simple and predictable.
const usedWord = (w, text) => new RegExp('(^|[^\\p{L}])' + w.trim().split(/\s+/).map(t => esc(t) + "(?:s|es|ed|d|ing)?").join('\\s+') + '(?=$|[^\\p{L}])', 'iu').test(text);
function applyPractice(c, res, um, mistakeKey) {
  const tg = c.tg; if (!tg || !um) return;
  const p = pr(); c.practiced ||= [];
  const said = Array.isArray(res.practiced) ? res.practiced : [];
  for (const x of tg.pats) {
    if (!said.includes(x.k) || x.k === mistakeKey) continue;
    const cur = p.patterns[x.k]; if (!cur) continue;
    cur.ok++; c.practiced.push(PATTERNS[x.k]);
    if (cur.ok >= PRACTICE_DONE) { delete p.patterns[x.k]; (p.gone ||= {})['p:' + x.k] = Date.now(); }
  }
  for (const x of tg.words) {
    if (!usedWord(x.w, um.text)) continue;
    p.words = p.words.filter(y => y.w !== x.w); (p.gone ||= {})['w:' + x.w.trim().toLowerCase()] = Date.now(); c.practiced.push('"' + x.w + '"');
  }
}
