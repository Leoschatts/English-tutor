/* ---------- state ---------- */
const S = {
  settings: { ...DEF_SETTINGS }, prof: newProf(), facts: [], people: [], stories: [], sessions: [],
  tab: 'home', screen: 'tabs', cur: null, sum: null,
  ai: null, aiP: null, tts: null, dict: null,
  busy: false, listening: false, usedVoice: false, speakKey: null
};
let ui = {};
let saveT;
const saveMain = () => { clearTimeout(saveT); saveT = setTimeout(() => Store.setMain({ settings: S.settings, prof: S.prof }), 400); };
const dimState = k => (S.prof.dims[k] ||= { depth: 0, lastAsked: 0, declinedUntil: 0, asked: 0 });
const trustLevel = () => { const t = S.prof.trust; return t >= 60 ? 3 : t >= 30 ? 2 : t >= 10 ? 1 : 0; };
const streakNow = () => (S.prof.lastDay === today() || S.prof.lastDay === yesterday()) ? S.prof.streak : 0;

