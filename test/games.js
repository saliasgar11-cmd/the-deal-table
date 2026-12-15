// Plays many full games with many styles and checks invariants on every step.
// Usage: node test/games.js [gamesPerStyle]   (default 18 per style; 16 styles => 288 games)
const { playGame, STYLES, D, E } = require('./harness.js');
const per = +process.argv[2] || 18;
const CAT = { tip: 'tip', scan: 'deal', knight: 'deal', distress: 'deal', rival: 'rival', bankCall: 'bank', margin: 'bank', review: 'own', staff: 'own', launch: 'own', lenders: 'own', buyer: 'own', tape: 'market', story: 'story', chapter: 'story' };
const endAll = {}, endBy = {}, mix = {};
const rows = {}; let games = 0, checks = 0, clones = 0; const failures = [];
const t0 = Date.now();
for (const style of STYLES) {
  const navs = [], ends = { done: 0, bankrupt: 0 }, tot = { duels: 0, meetings: 0, banks: 0, cards: 0, acts: 0 };
  endBy[style] = {}; mix[style] = {}; let mixN = 0;
  let titles = {}, wonDuels = 0, lostDuels = 0, months = [], over = [];
  for (let i = 0; i < per; i++) {
    const seed = 1000 + i * 7919 + STYLES.indexOf(style) * 13;
    const r = playGame(seed, style);
    games++; checks += r.checks; clones += r.cloneChecks;
    if (r.errs.length) failures.push(...r.errs.slice(0, 2));
    navs.push(E.nav(r.s)); ends[r.s.over] = (ends[r.s.over] || 0) + 1;
    tot.duels += r.stats.duels; tot.meetings += r.stats.meetings; tot.banks += r.stats.banks; tot.cards += r.stats.cards; tot.acts += r.acts;
    over.push(...r.stats.overpay);
    const en = r.stats.ending; endAll[en] = (endAll[en] || 0) + 1; endBy[style][en] = (endBy[style][en] || 0) + 1;
    for (const k in r.stats.kinds) { mix[style][CAT[k]] = (mix[style][CAT[k]] || 0) + r.stats.kinds[k]; mixN += r.stats.kinds[k]; }
    wonDuels += r.s.desk.stats.duelsWon; lostDuels += r.s.desk.stats.duelsLost;
    const g = D.grade(r.s).title; titles[g] = (titles[g] || 0) + 1;
  }
  navs.sort((a, b) => a - b);
  const q = p => navs[Math.min(navs.length - 1, Math.floor(p * navs.length))];
  for (const k in mix[style]) mix[style][k] = Math.round(100 * mix[style][k] / mixN) + '%';
  rows[style] = { games: per, p10: +q(0.1).toFixed(0), median: +q(0.5).toFixed(0), p90: +q(0.9).toFixed(0), max: +navs[navs.length - 1].toFixed(0), bankrupt: ends.bankrupt || 0, duels: tot.duels, duelWin: wonDuels + '/' + (wonDuels + lostDuels), overpay: over.length ? Math.round(100 * over.reduce((a, b) => a + b, 0) / over.length) + '%' : '-', meet: tot.meetings, bank: tot.banks, acts: Math.round(tot.acts / per) };
}
console.table(rows);
console.log('endings reached per style:'); for (const st of STYLES) console.log('  ' + st.padEnd(12) + JSON.stringify(endBy[st]));
console.log('endings across the run:', JSON.stringify(endAll));
console.log('card mix per style (share of cards that arrive):'); for (const st of ['careful', 'raider', 'saint', 'abuser']) console.log('  ' + st.padEnd(8) + JSON.stringify(mix[st]));
console.log('games played: ' + games + ', steps checked (invariants): ' + checks + ', save/load replays: ' + clones + ', seconds: ' + ((Date.now() - t0) / 1000).toFixed(0));
// determinism: same seed, same style => identical final state
let detFail = 0;
for (const style of ['careful', 'raider', 'abuseMax', 'fuzz', 'abuser', 'saint']) {
  const a = playGame(4242, style, { cheap: true }), b = playGame(4242, style, { cheap: true });
  if (JSON.stringify(a.s) !== JSON.stringify(b.s)) { detFail++; failures.push('same seed gave different games: ' + style); }
}
console.log('determinism checks: 6, failed: ' + detFail);
if (Object.keys(endAll).length < 6) failures.push('fewer than six different endings were reached: ' + Object.keys(endAll).join(','));
for (const st of ['careful', 'raider', 'saint']) { for (const k in mix[st]) { if (parseInt(mix[st][k]) > 30) failures.push('card type ' + k + ' is ' + mix[st][k] + ' of arrivals for ' + st); } if (parseInt(mix[st].story || 0) < 12) failures.push('story cards are under 12% for ' + st); }
if (failures.length) { console.log('FAILURES (' + failures.length + '):'); failures.slice(0, 25).forEach(f => console.log(' - ' + f)); process.exit(1); }
console.log('ALL INVARIANTS HELD');
