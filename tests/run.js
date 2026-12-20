// Runs every *.test.js in its own process; exits 1 if any fails.
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
let bad = 0;
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort()) {
  console.log(`\n# ${f}`);
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit', timeout: 120000 });
  if (r.status !== 0) bad++;
}
console.log(bad ? `\n${bad} test file(s) failed` : '\nAll test files passed');
process.exit(bad ? 1 : 0);
