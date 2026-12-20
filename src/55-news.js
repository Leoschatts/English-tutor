/* ---------- news hooks ---------- */
const NEWS_TOPICS = [['markets', 'Markets and investing'], ['econ', 'Brazilian economy'], ['tech', 'Tech and AI'], ['biz', 'Business and startups'],
  ['arch', 'Architecture and cities'], ['tennis', 'Tennis'], ['sport', 'Football and sports'], ['wine', 'Wine and food'], ['travel', 'Travel'],
  ['sci', 'Science'], ['hist', 'History'], ['cult', 'Film, TV and music'], ['pol', 'Politics, balanced']];
const MAX_TOPICS = 6;
function topicList() {
  const s = S.settings;
  return [...(s.topics || []).map(id => (NEWS_TOPICS.find(t => t[0] === id) || [])[1]).filter(Boolean), ...(s.custom || [])];
}
const httpsUrl = u => typeof u === 'string' && /^https:\/\/[^\s<>"']+$/.test(u) && u.length < 600;
async function fetchHook() {
  const s = S.settings, all = topicList();
  if (!s.news || !all.length || !S.ai) return null;
  try { const lim = await S.ai.limits(); if (!lim || !lim.webSearch) return null; } catch { return null; }
  const seen = S.prof.news || { urls: [], topic: '' };
  let pool = all.filter(t => t !== seen.topic); if (!pool.length) pool = all;
  const topic = pool[Math.floor(Math.random() * pool.length)];
  const day = new Date().toISOString().slice(0, 10);
  // Only the topic name and the date leave the app: no name, facts or conversation text.
  const prompt = `Today is ${day}. Use web search to find ONE real news story about this topic: "${topic}". It must be published in the last 7 days by a reputable outlet, and it should make a good conversation starter for a smart adult. Skip stories about deaths, violence, disasters, crime or tragedy. Include only what a source actually says; never guess. Do not copy sentences from the article: put everything in your own words.
Return JSON only: {"found": true or false, "headline": "short headline in English, your own words", "source": "outlet name", "url": "https://link to the article", "date": "YYYY-MM-DD or empty", "summary": "two plain sentences in English, your own words", "angle": "one question that sets up a real debate"}. If you cannot find a story you can verify, return {"found": false}.${seen.urls.length ? '\nDo not use these links: ' + seen.urls.slice(-8).join(' ') : ''}`;
  const r = await Promise.race([S.ai.json(prompt, { cache: false, webSearch: true }), sleep(30000).then(() => null)]);
  if (!r || r.found !== true || !httpsUrl(r.url) || !r.headline || !r.summary || seen.urls.includes(r.url)) return null;
  const hook = { topic, headline: String(r.headline).slice(0, 160), source: String(r.source || '').slice(0, 60), url: r.url,
    date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : '', summary: String(r.summary).slice(0, 420), angle: String(r.angle || '').slice(0, 200) };
  return hook;
}
function rememberHook(hook) {
  const n = S.prof.news || { urls: [], topic: '' };
  S.prof.news = { urls: [...n.urls, hook.url].slice(-30), topic: hook.topic }; saveMain();
}
function newsCard(hook) {
  return h('a', { class: 'news', href: hook.url, target: '_blank', rel: 'noopener noreferrer' },
    h('div', { class: 'small muted' }, 'Today\'s hook' + (hook.source ? ' / ' + hook.source : '') + (hook.date ? ' / ' + hook.date : '')),
    h('div', { class: 'serif' }, hook.headline),
    h('div', { class: 'small muted' }, 'Summarized by AI from a web search. Open the source to check it.'));
}

