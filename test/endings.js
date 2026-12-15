// Endings: bots must reach every ending the game promises, and each ending must name all eight people. Run: node test/endings.js [gamesPerStyle]
// The ending seekers are ordinary bots too: "heir" is the saint who takes Marrick's firm, "allin" borrows everything and rides every warning.
// "wiped" is rare by design (the game is forgiving: no bot style goes bankrupt in a normal run), so it is checked by forcing the state a reckless
// bot ends in (a loan far above everything it owns) and playing on with the real moves.
const { playGame, D } = require('./harness.js');
const N = +process.argv[2] || 24;
const STY = ['raider', 'saint', 'careful', 'abuser', 'abuseMax', 'abuseBluff', 'firstOption', 'spamBuy', 'tipAll', 'flipper', 'recapper', 'heir', 'allin', 'fuzz'];
const REQUIRED = ['builder', 'steward', 'operator', 'survivor', 'outplayed', 'disgraced', 'shark', 'heir'];
const tally = {}, by = {}; let fails = [], games = 0;
const note = (id, st) => { tally[id] = (tally[id] || 0) + 1; (by[id] = by[id] || {})[st] = (by[id][st] || 0) + 1; };
for (const st of STY) for (let i = 0; i < N; i++) {
  const r = playGame(9000 + i * 17, st, { cheap: true }); games++; if (r.errs.length) fails.push(r.errs[0]);
  const e = r.s.desk.ending; if (!e) { fails.push(st + ' seed ' + (9000 + i * 17) + ': no ending'); continue; }
  note(e.id, st);
  if (e.people.length !== 8 || !e.people.every(p => p.name && p.line && p.line.length > 20)) fails.push('ending ' + e.id + ' does not name all eight people with a line each');
  if (!e.epilogue) fails.push('ending ' + e.id + ' has no closing paragraph');
}
{
  const s = D.newGame(4242); s.loan = 400; s.cash = 0; let n = 0;
  while (!D.isOver(s) && n++ < 400) { const mv = D.moves(s); D.act(s, mv.find(m => m.t === 'close') || mv.find(m => m.a === 'walk' || m.a === 'leave') || mv.find(m => m.t === 'advance')); }
  const e = s.desk.ending; if (!e || e.id !== 'wiped' || e.people.length !== 8 || !e.epilogue) fails.push('a bankrupt fund does not end as "wiped" with all eight people named'); else note('wiped', 'forced state');
}
console.log('endings reached over ' + games + ' bot games:'); [...REQUIRED, 'wiped'].forEach(id => console.log('  ' + id.padEnd(10) + String(tally[id] || 0).padStart(4) + '  ' + JSON.stringify(by[id] || {})));
[...REQUIRED, 'wiped'].forEach(id => { if (!tally[id]) fails.push('no bot reached the ending "' + id + '"'); });
const distinct = Object.keys(tally).length; console.log('distinct endings: ' + distinct);
if (distinct < 4) fails.push('fewer than four distinct endings');
if (fails.length) { console.log('ENDING FAILURES:'); fails.slice(0, 15).forEach(f => console.log(' - ' + f)); process.exit(1); }
console.log('EVERY ENDING IS REACHED BY A BOT AND NAMES ALL EIGHT PEOPLE');
