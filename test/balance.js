// Dominant-strategy check: no lazy or abusive style may win the game, and real play must beat them. Run: node test/balance.js
const { playGame, E, D } = require('./harness.js');
const N = +process.argv[2] || 30;
const ALL = ['idle', 'raider', 'careful', 'firstOption', 'abuseMax', 'abuseBluff', 'spamBuy', 'spamLast', 'spamBank', 'tipAll', 'tipBest', 'flipper', 'recapper', 'fuzz', 'abuser', 'saint'];
const styles = process.argv[3] ? process.argv[3].split(',') : ALL;
const res = {}; const fails = []; let games = 0;
for (const st of styles) {
  const navs = [], wins = []; 
  for (let i = 0; i < N; i++) { const r = playGame(2100 + i * 17, st, { cheap: true }); games++; if (r.errs.length) fails.push(r.errs[0]); navs.push(E.nav(r.s)); }
  navs.sort((a, b) => a - b);
  res[st] = { median: +navs[Math.floor(N / 2)].toFixed(0), p90: +navs[Math.floor(N * 0.9)].toFixed(0), max: +navs[N - 1].toFixed(0), reachGoal: navs.filter(n => n >= D.GOAL).length + '/' + N };
}
console.table(res);
const med = k => res[k].median;
if (process.argv[3]) { console.log('subset run: checks skipped'); process.exit(0); }
const lazy = styles.filter(k => !['raider', 'saint'].includes(k));
const chk = (name, c, d) => { if (!c) fails.push(name + (d ? ' :: ' + d : '')); };
chk('idle does not grow money', med('idle') <= 20.5);
lazy.forEach(k => { chk(k + ' median below the goal', med(k) < D.GOAL, med(k) + ''); chk(k + ' p90 below 1.5x goal', res[k].p90 < 1.5 * D.GOAL, res[k].p90 + ''); });
const best = Math.max(med('raider'), med('saint'));
['abuseMax', 'abuseBluff', 'spamBuy', 'spamLast', 'spamBank', 'tipAll', 'tipBest', 'flipper', 'recapper', 'fuzz', 'idle', 'firstOption', 'abuser'].forEach(k => chk('informed play (raider or saint) beats ' + k, best > med(k) && med('raider') > 0.9 * med(k), med('raider') + '/' + med('saint') + ' vs ' + med(k)));
chk('saint (keeps every promise) beats the story abuser', med('saint') > med('abuser'), med('saint') + ' vs ' + med('abuser'));
chk('raider (informed) beats the story abuser', med('raider') > med('abuser'));
chk('informed play beats passive buying', best >= 1.1 * med('spamBuy'), best + ' vs ' + med('spamBuy'));
chk('abusive max-bidding is worse than informed play', med('abuseMax') < 0.8 * best);
lazy.forEach(k => chk(k + ' reaches the goal in at most 12% of games', +res[k].reachGoal.split('/')[0] <= 0.12 * N, res[k].reachGoal));
console.log('balance games played: ' + games);
if (fails.length) { console.log('BALANCE FAILURES:'); fails.forEach(f => console.log(' - ' + f)); process.exit(1); }
console.log('NO DOMINANT STRATEGY FOUND (every lazy or abusive style stays below the goal and below informed play)');
