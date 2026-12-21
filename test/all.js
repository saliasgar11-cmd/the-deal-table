// Runs every check in order. Usage: node test/all.js   (the browser test is separate: node test/play.cjs)
const { spawnSync } = require('child_process');
const steps = [['engine sim', 'test/sim.js'], ['engine raid', 'test/raid.js'], ['regressions', 'test/regress.js'], ['holdings, scorecard, attribution, old saves', 'test/scorecard.js'], ['rival offers for a holding (sell, wait, contest)', 'test/offers.js'], ['games (invariants)', 'test/games.js', '18'], ['balance', 'test/balance.js', '40'], ['win rates (200 games per bot)', 'test/winrate.js', '200'], ['writing: no line more than twice', 'test/lines.js', '50'], ['endings', 'test/endings.js', '24'], ['rat swarm (500 seeds)', 'test/rats.js', '50']];
let bad = 0;
for (const [name, file, arg] of steps) {
  console.log('\n===== ' + name + ' =====');
  const r = spawnSync('node', [require('path').join(__dirname, '..', file)].concat(arg ? [arg] : []), { stdio: 'inherit' });
  if (r.status !== 0) { bad++; console.log('>>> ' + name + ' FAILED'); }
}
console.log(bad ? '\n' + bad + ' step(s) failed' : '\nALL NODE TESTS PASSED');
process.exit(bad ? 1 : 0);
