// Win-rate bands: how often each bot style ends the ten years at or above the goal. Run: node test/winrate.js [gamesPerStyle] [style,style]
// Parent spawns one worker per style so 200+ games per bot stay fast. Fails if a rate leaves its band.
const { spawn } = require('child_process');
const path = require('path');
const N = +process.argv[2] || 200;
const ALL = ['raider', 'saint', 'careful', 'idle', 'firstOption', 'fuzz', 'spamBuy', 'spamLast', 'spamBank', 'tipAll', 'tipBest', 'abuseMax', 'abuseBluff', 'abuser', 'flipper', 'recapper'];
const styles = process.argv[3] ? process.argv[3].split(',') : ALL;

if (process.argv[2] === '--worker') {
  const { playGame, E, D } = require('./harness.js');
  const st = process.argv[3], n = +process.argv[4]; let wins = 0, bank = 0; const navs = [], endings = {};
  for (let i = 0; i < n; i++) {
    const r = playGame(7000 + i * 13, st, { cheap: true });
    const nav = E.nav(r.s); navs.push(nav); if (nav >= D.GOAL) wins++; if (r.s.over === 'bankrupt') bank++;
    const e = r.stats.ending; endings[e] = (endings[e] || 0) + 1;
    if (r.errs.length) { console.log(JSON.stringify({ st, err: r.errs[0] })); }
  }
  navs.sort((a, b) => a - b);
  console.log(JSON.stringify({ st, n, wins, bank, median: navs[Math.floor(n / 2)], p90: navs[Math.floor(n * 0.9)], endings }));
  process.exit(0);
}

// bands are fractions of games that reach the goal
const BANDS = { raider: [0.30, 0.45], saint: [0.20, 0.35] };
['idle', 'firstOption', 'fuzz', 'spamBuy', 'spamLast', 'spamBank', 'tipAll', 'tipBest', 'abuseMax', 'abuseBluff'].forEach(k => { BANDS[k] = [0, 0.05]; });   // careless or random
['careful', 'abuser', 'flipper', 'recapper'].forEach(k => { BANDS[k] = [0, 0.12]; });                                                               // one-note strategies: never a dominant path
let left = styles.length; const out = {}; const fails = [];
styles.forEach(st => {
  const p = spawn('node', [__filename, '--worker', st, String(N)]); let buf = '';
  p.stdout.on('data', d => { buf += d; }); p.stderr.on('data', d => { buf += d; });
  p.on('close', () => {
    buf.trim().split('\n').forEach(l => { try { const j = JSON.parse(l); if (j.err) fails.push(j.err); else out[st] = j; } catch (e) { fails.push(st + ' worker output: ' + l); } });
    if (--left === 0) done();
  });
});
function done() {
  const rows = {};
  styles.forEach(st => { const r = out[st]; if (!r) { fails.push(st + ': no result'); return; } const rate = r.wins / r.n; rows[st] = { games: r.n, wins: r.wins, rate: (rate * 100).toFixed(1) + '%', median: +r.median.toFixed(0), p90: +r.p90.toFixed(0), bankrupt: r.bank, band: BANDS[st] ? (BANDS[st][0] * 100) + '-' + (BANDS[st][1] * 100) + '%' : '-' };
    const b = BANDS[st]; if (b && !process.argv[3] && (rate < b[0] || rate > b[1])) fails.push(st + ' win rate ' + (rate * 100).toFixed(1) + '% is outside ' + (b[0] * 100) + '-' + (b[1] * 100) + '%'); });
  console.table(rows);
  if (!process.argv[3] && N < 200) fails.push('fewer than 200 games per bot');
  if (fails.length) { console.log('WIN-RATE FAILURES:'); fails.slice(0, 20).forEach(f => console.log(' - ' + f)); process.exit(1); }
  console.log('WIN RATES WITHIN BANDS (' + styles.length * N + ' games)');
}
