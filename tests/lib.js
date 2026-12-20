// Tiny test helpers: every check prints PASS/FAIL and any FAIL makes the process exit with 1.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (name, cond) => { if (!cond) { fails++; process.exitCode = 1; } console.log((cond ? 'PASS ' : 'FAIL ') + name); };
const E = (x = {}) => ({ reply: 'ok', correction: null, facts: [], people: [], stories: [], values: [], reflection: null, confirm: null, declined: false, safety: 'none', vocab: [], ...x });
// A page with the app's HTML; scripts are run by the test, never by the HTML.
function page(url = 'https://example.test/') {
  const dom = new JSDOM(read('index.html'), { runScripts: 'outside-only', pretendToBeVisual: true, url });
  const w = dom.window; w.matchMedia = () => ({ matches: false });
  const errs = []; w.addEventListener('error', e => errs.push(e.message));
  return { w, errs, $: s => w.document.querySelector(s), $$: s => [...w.document.querySelectorAll(s)], run: f => w.eval(read(f)) };
}
const done = () => { if (fails) console.log(`\n${fails} check(s) failed`); };
module.exports = { ROOT, read, sleep, ok, E, page, done };
// Safety net: a file that forgets to call done() or exits early still reports its failures.
process.on('exit', code => { if (fails && code === 0) process.exitCode = 1; });
