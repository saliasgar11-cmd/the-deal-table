// Repetition test for the writing: plays 50 full games and fails if any single scene line shows more than twice in one game.
// "Scene line" = every line of a card's text, every line a set piece (duel, board, bank talks) puts on screen, and every answer text
// the game gives to a choice, as the player would read them. Numbers are masked so "You bid 12.40" and "You bid 13.10" count as one line.
// Also reports how many distinct lines were seen. Usage: node test/lines.js [games] [--top]
const { playGame, D, E } = require('./harness.js');
const N = +process.argv[2] || 50, TOP = process.argv.includes('--top');
const STY = (process.env.STY || 'raider,saint,careful,flipper,recapper').split(',');       // play styles; the random bots click thousands of times       // the play styles a person would actually use; the random bots click thousands of times
const mask = t => t.replace(/\$?\d[\d,]*(\.\d+)?[MKB%]?/g, '#').replace(/\s+/g, ' ').trim();
const SKIP_MOVES = { advance: 1, buy: 1, sell: 1, repay: 1, noop: 1, close: 1, approach: 1 };   // status messages like "3 months pass", not scene text
function game(seed, style) {
  // the real bot runner plays the game; this wraps the move function and reads what the player would see after every move
  let seen = {}, cardSeen = {}, lineCount = {}, sceneRef = null, sceneN = 0, decisions = 0, state = null;
  const say = t => { if (!t) return; String(t).split('\n').forEach(l => { l = mask(l); if (l.length < 4) return; lineCount[l] = (lineCount[l] || 0) + 1; seen[l] = 1; }); };
  const harvest = s => {
    s.desk.inbox.forEach(c => { if (!cardSeen[c.id]) { cardSeen[c.id] = 1; say(c.text); if (c.coach) say(c.coach); } });
    const sc = s.desk.scene; if (sc) { if (sc !== sceneRef) { sceneRef = sc; sceneN = 0; } while (sceneN < sc.lines.length) say(sc.lines[sceneN++]); if (sc.why && !sc.__said) { sc.__said = 1; sc.why.forEach(say); } if (sc.coach && !sc.__c) { sc.__c = 1; say(sc.coach); } if (sc.done && sc.result && !sc.__r) { sc.__r = 1; say(sc.result.msg); } }
  };
  const orig = D.act;
  D.act = (s, m) => { state = s; const r = orig(s, m); if (m.t === 'card' || m.t === 'duel' || m.t === 'meet' || m.t === 'bank') decisions++;
    if (r && r.ok && r.msg && !SKIP_MOVES[m.t] && !(m.t === 'duel' || m.t === 'meet' || m.t === 'bank')) say(r.msg); harvest(s); return r; };
  let g; try { g = playGame(seed, style, { cheap: true }); } finally { D.act = orig; }
  const s = g.s;
  if (s.desk.ending) { say(s.desk.ending.blurb); say(s.desk.ending.epilogue); s.desk.ending.people.forEach(p => say(p.line)); }
  return { lineCount, seen, acts: g.acts, decisions, s, said: s.desk.said, errs: g.errs };
}
const all = {}, worst = [], poolMax = {}; let fails = 0, totActs = 0, totDec = 0;
for (let i = 0; i < N; i++) {
  const style = STY[i % STY.length], seed = 31000 + i * 101;
  const g = game(seed, style); totActs += g.acts; totDec += g.decisions;
  for (const l in g.seen) all[l] = (all[l] || 0) + 1;
  for (const k in g.said) { const a = g.said[k]; if (Array.isArray(a) && typeof a[0] === 'number') { const mx = Math.max.apply(null, a); const tot = a.reduce((x, y) => x + y, 0); poolMax[k] = poolMax[k] || { size: a.length, uses: 0 }; poolMax[k].uses = Math.max(poolMax[k].uses, tot); } }
  for (const l in g.lineCount) if (g.lineCount[l] > 2) { fails++; worst.push([g.lineCount[l], style, seed, l]); }
}
worst.sort((a, b) => b[0] - a[0]);
const byLine = {}; worst.forEach(w => { byLine[w[3]] = byLine[w[3]] || { n: 0, max: 0 }; byLine[w[3]].n++; byLine[w[3]].max = Math.max(byLine[w[3]].max, w[0]); });
console.log('games: ' + N + ' (' + STY.join(', ') + '), distinct scene lines seen: ' + Object.keys(all).length + ', decisions per game (cards, duel/board/bank moves): ' + (totDec / N).toFixed(0) + ', moves per game: ' + (totActs / N).toFixed(0));
if (TOP) { const need = Object.keys(poolMax).filter(k => poolMax[k].uses > 2 * poolMax[k].size).map(k => k + ' size ' + poolMax[k].size + ' max uses ' + poolMax[k].uses); console.log('pools used more than twice per line: ' + need.join('; ')); }
if (TOP) Object.keys(byLine).sort((a, b) => byLine[b].n - byLine[a].n).slice(0, 60).forEach(l => console.log(String(byLine[l].n).padStart(3) + 'x max ' + byLine[l].max + '  ' + l.slice(0, 150)));
if (fails) { console.log('REPEATED LINES: ' + Object.keys(byLine).length + ' different lines appeared more than twice in a game (' + fails + ' game-lines)'); if (!TOP) Object.keys(byLine).sort((a, b) => byLine[b].n - byLine[a].n).slice(0, 15).forEach(l => console.log('  ' + byLine[l].max + 'x ' + l.slice(0, 120))); process.exit(1); }
console.log('NO LINE APPEARED MORE THAN TWICE IN ANY GAME');
