// Joins src/*.js (in file-name order) into app.js, inside one closure, exactly as the app runs.
// `node build.js --check` fails if app.js is out of date (used by CI).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'src');
const parts = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8'));
const out = "(() => {\n'use strict';\n" + parts.map(p => p.replace(/\n$/, '')).join('\n') + '\n})();\n';
const target = path.join(__dirname, 'app.js');
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (cur !== out) { console.error('app.js is out of date: run `npm run build`.'); process.exit(1); }
  console.log('app.js is up to date.');
} else { fs.writeFileSync(target, out); console.log('Built app.js from ' + parts.length + ' files.'); }
