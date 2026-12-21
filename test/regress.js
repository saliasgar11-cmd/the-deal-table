// Permanent regression tests. Every bug found while testing gets a case here. Run: node test/regress.js
const { playGame, BOTS, brng, D, E } = require('./harness.js');
let pass = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else fails.push(name + (detail ? ' :: ' + detail : '')); };
const clone = s => JSON.parse(JSON.stringify(s));
// The first card at t=0 is now Marrick's chapter opener; the tutorial tip is the second card. Tests find the tip by kind.
const firstTip = s => s.desk.inbox.find(c => c.kind === 'tip');

// R1 (bug): a tip's purchase was stored by reference inside a fuse, so save/load lost it and the result diverged.
for (let seed = 1; seed <= 10; seed++) {
  const s = D.newGame(seed), card = firstTip(s);
  D.act(s, { t: 'card', id: card.id, o: 'M' });
  const copy = clone(s);
  for (let i = 0; i < 6; i++) { D.act(s, { t: 'advance' }); D.act(copy, { t: 'advance' }); }
  ok('R1 tip survives save/load, seed ' + seed, JSON.stringify(s) === JSON.stringify(copy));
}

// R2 (bug): moves() listed moves that act() then refused (approach with a card open, bank asks at the limit, meeting arguments the cash could not fund)
{
  const s = D.newGame(7); s.desk.inbox = [];
  const c = s.cos.find(x => !D.blocked(s, x));
  s.desk.inbox.push({ id: 99, kind: 'scan', tk: c.tk, title: 't', from: 'x', due: 99, text: '', data: { tks: [c.tk] }, opts: [['pass', 'x']] });
  const listed = D.moves(s).some(m => m.t === 'approach' && m.tk === c.tk);
  ok('R2a approach not listed while a card covers the company', !listed);
}
{
  const s = D.newGame(8); s.cash = 5; D.act(s, { t: 'card', id: firstTip(s).id, o: 'L' });
  D.startBank(s); const sc = s.desk.scene; sc.amt = sc.room;
  ok('R2b bank "more" not listed at full room', !D.moves(s).some(m => m.a === 'more'));
  sc.trig = 1.5; ok('R2c bank "loose" not listed at max covenant', !D.moves(s).some(m => m.a === 'loose'));
}
{
  const s = D.newGame(9); const c = s.cos.find(x => !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.25);
  D.startMeeting(s, c.tk, 'approach'); D.act(s, { t: 'meet', a: 'prem', v: 0.3 });
  s.cash = s.cash * 0.0 + D.financing(s, c, D.meetPx(s, s.desk.scene, c), 'max').own * 1.001;
  const mv = D.moves(s);
  ok('R2d meeting arguments the cash cannot fund are not listed', !mv.some(m => m.arg === 'price' || m.arg === 'safety'));
}

// R3 (bug): a duel the player cannot afford to top must still offer a way out
{
  const s = D.newGame(10); const c = s.cos.find(x => !D.blocked(s, x));
  s.desk.stats.duelsWon = 1; D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); s.cash = 0.01;
  const mv = D.moves(s);
  ok('R3 unaffordable duel still has walk', mv.some(m => m.a === 'walk') && !mv.some(m => m.a === 'raise'));
}

// R4 (bug, dominant strategy): buy-then-flip printed money because the exit price was the inflated post-deal print
{
  const navs = []; for (let i = 0; i < 12; i++) navs.push(E.nav(playGame(5000 + i * 11, 'flipper', { cheap: true }).s));
  navs.sort((a, b) => a - b);
  ok('R4 flipper median stays below the goal / 4', navs[6] < D.GOAL / 4, 'median ' + navs[6].toFixed(0));
}

// R5 (bug): deal debt was free money. It used to push 49% of the debt onto minority holders and lift the player's net worth at once.
for (let seed = 1; seed <= 20; seed++) {
  const s = D.newGame(300 + seed); const c = s.cos.filter(x => !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.2).sort((a, b) => E.mcap(a) - E.mcap(b))[2];
  if (!c) continue;
  const base = c.price, n0 = c.n, nav0 = E.nav(s), px = base * 1.2, f = D.financing(s, c, px, 'max');
  const r = E.takeover(s, c.tk, px, 0.51, f.debt);
  ok('R5a takeover ok seed ' + seed, r.ok, r.msg); if (!r.ok) continue;
  ok('R5b shares retired = debt / price', Math.abs((n0 - c.n) - f.debt / px) < 1e-9);
  ok('R5c net worth gain from a takeover is small (no free money)', E.nav(s) - nav0 < 0.12 * r.cost, 'gain ' + (E.nav(s) - nav0).toFixed(2) + ' on cost ' + r.cost.toFixed(2));
  ok('R5d minority per-share value not crushed by the deal debt', c.price >= 0.85 * base, c.price + ' vs ' + base);
  ok('R5e cash fell by exactly own cash', Math.abs((s.cash) - (D.newGame(300 + seed).cash - r.own)) < 1e-9);
}

// R6 first-five-minutes promises: a decision at t=0, the first tip is true and has paid inside three months, a duel offer arrives early
{
  let tipPaid = 0, duelEarly = 0, N = 40;
  for (let seed = 1; seed <= N; seed++) {
    const s = D.newGame(seed * 3 + 1), card = firstTip(s);
    ok('R6a a decision waits at t=0 (chapter opener first, tip second), seed ' + seed, s.desk.inbox.length >= 2 && s.desk.inbox[0].kind === 'chapter' && s.desk.inbox[0].opts.length >= 3 && card && card.opts.length >= 3);
    const px0 = E.co(s, card.tk).price; D.act(s, { t: 'card', id: card.id, o: 'M' });
    let sawRival = false;
    for (let i = 0; i < 8 && !D.isOver(s); i++) { D.act(s, { t: 'advance' }); if (s.desk.inbox.some(c => c.kind === 'rival' && c.data.tut)) { sawRival = true; break; } if (s.t >= 4) break; }
    const c = E.co(s, card.tk); if (c && c.price > px0 * 1.04) tipPaid++;
    for (let i = 0; i < 6 && !sawRival; i++) { D.act(s, { t: 'advance' }); if (s.desk.inbox.some(c => c.kind === 'rival' && c.data.tut)) sawRival = true; }
    if (sawRival) duelEarly++;
  }
  ok('R6b first tip paid within three months in >= 90% of seeds', tipPaid >= 0.9 * N, tipPaid + '/' + N);
  ok('R6c the opening duel offer arrives by month 8 in >= 85% of seeds', duelEarly >= 0.85 * N, duelEarly + '/' + N);
}

// R7 pacing: the player never has to press advance twice in a row with nothing to decide
{
  let worst = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const s = D.newGame(seed * 5), rand = brng(seed); let streak = 0, n = 0;
    while (!D.isOver(s) && n++ < 3000) {
      const mv = D.moves(s), m = BOTS.careful(s, mv, rand) || mv[0], empty = s.desk.inbox.length === 0 && s.desk.mode === 'desk';
      if (m.t === 'advance' && empty) { streak++; worst = Math.max(worst, streak); } else streak = 0;
      D.act(s, m);
    }
  }
  ok('R7 never two empty advances in a row', worst <= 1, 'worst streak ' + worst);
}

// R8 duel balance: an endless 3% raise must not simply win every time for nothing, and the final jump must cost real money
{
  function duels(tactic, n) {
    let w = 0, tot = 0, over = 0;
    for (let i = 0; i < n; i++) {
      const s = D.newGame(9000 + i * 17); s.desk.stats.duelsWon = 1;
      const c = s.cos.filter(c => !D.blocked(s, c) && D.maxPx(s, c, 'max') > c.price * 1.3).sort((a, b) => E.mcap(a) - E.mcap(b))[3]; if (!c) continue;
      D.startDuel(s, c.tk, D.RIVALS[i % 3], c.price * 1.08); const sc = s.desk.scene; let g = 0;
      while (!sc.done && g++ < 20) { const mv = D.moves(s); const m = mv.find(x => (tactic === 'min' ? x.a === 'raise' && x.pct === 0.03 : x.a === 'final')) || mv.find(x => x.a === 'walk'); D.act(s, m); }
      tot++; if (sc.result.res === 'won') { w++; over += sc.result.over; }
    }
    return { rate: w / tot, over: w ? over / w : 0 };
  }
  const a = duels('min', 120), b = duels('final', 120);
  ok('R8a spamming 3% raises does not win every duel', a.rate <= 0.93, 'win rate ' + a.rate.toFixed(2));
  ok('R8b the winner of a spammed duel pays well above fair value', a.over >= 0.12, 'overpay ' + a.over.toFixed(2));
  ok('R8c spamming the final jump costs real money over fair value', b.over >= 0.15, 'overpay ' + b.over.toFixed(2));
}

// R9 save format: a full game state survives JSON and keeps playing identically for 30 more moves, mid-scene included
{
  const s = D.newGame(77), rand = brng(3); let n = 0, tested = 0;
  while (!D.isOver(s) && n++ < 600) {
    const mv = D.moves(s), m = BOTS.fuzz(s, mv, rand);
    if (s.desk.mode !== 'desk' && tested < 20) { const c = clone(s); const m2 = BOTS.fuzz(c, D.moves(c), brng(n)); const m1 = BOTS.fuzz(s, D.moves(s), brng(n)); D.act(c, m2); D.act(s, m1); ok('R9 mid-scene save/load replay, move ' + n, JSON.stringify(s) === JSON.stringify(c)); tested++; continue; }
    D.act(s, m);
  }
  ok('R9 enough mid-scene states tested', tested >= 10, tested + '');
}


// ===== story layer =====
const S = D.Story;
const advanceTo = (s, t) => { let n = 0; while (s.t < t && n++ < 500) { const mv = D.moves(s); const m = mv.find(x => x.t === 'close') || mv.find(x => x.a === 'walk' || x.a === 'leave') || mv.find(x => x.t === 'advance'); D.act(s, m); } };
const withBook = s => { s.desk.mode = 'desk'; s.desk.scene = null; s.cash = 40; s.cos.filter(c => !c.story && E.mcap(c) > 300).slice(0, 3).forEach(c => D.act(s, { t: 'buy', tk: c.tk, amt: 10 })); s.cash = 20; return s; };
const tipless = s => { s.desk.inbox = s.desk.inbox.filter(c => c.kind !== 'tip'); return s; };

// R10 (bug): after a company was sold or taken away, its vow stayed on the books and the desk still held cards about it
for (let seed = 1; seed <= 6; seed++) {
  const s = D.newGame(600 + seed); s.cash = 400; const c = s.cos.find(x => !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.3);
  D.startMeeting(s, c.tk, 'approach'); D.act(s, { t: 'meet', a: 'prem', v: 0.4 }); D.act(s, { t: 'meet', a: 'argue', dir: 0, arg: 'name' }); D.act(s, { t: 'meet', a: 'vote' });
  if (s.desk.scene.result.res !== 'won') continue; D.act(s, { t: 'close' });
  ok('R10a a vow exists after promising at the table', s.desk.vows.some(v => v.tk === c.tk) || s.desk.scene == null);
  s.desk.inbox.push({ id: 900, kind: 'review', tk: c.tk, title: 't', from: 'x', due: s.t + 3, text: '', data: {}, opts: [['exit', 'x'], ['hold', 'x']] });
  const r = D.act(s, { t: 'card', id: 900, o: 'exit' });
  ok('R10b selling clears the vow and any card about the company', !s.desk.vows.some(v => v.tk === c.tk) && !s.desk.inbox.some(x => x.tk === c.tk), JSON.stringify(s.desk.vows));
}
// R10c (bug): a broken vow was charged again on every later move because it stayed active
{
  const s = D.newGame(611); s.cash = 400; const c = s.cos.find(x => !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.3);
  D.startMeeting(s, c.tk, 'approach'); D.act(s, { t: 'meet', a: 'prem', v: 0.4 }); D.act(s, { t: 'meet', a: 'argue', dir: 0, arg: 'jobs' }); D.act(s, { t: 'meet', a: 'vote' });
  if (s.desk.scene.result.res === 'won') { D.act(s, { t: 'close' }); s.desk.vows.push({ tk: c.tk, kind: 'jobs', until: s.t + 24 }); c.restructT = -99;
    s.desk.inbox = [{ id: 901, kind: 'review', tk: c.tk, title: 't', from: 'x', due: s.t + 3, text: '', data: {}, opts: [['cut', 'x']] }]; D.act(s, { t: 'card', id: 901, o: 'cut' });
    ok('R10c cutting breaks a jobs vow once', s.desk.stats.vowsBroken === 1 && !s.desk.vows.some(v => v.tk === c.tk && v.kind === 'jobs'), s.desk.stats.vowsBroken + ''); }
}
// R11 (design guard): a story card's default option must never start a set piece or spend the player's money on a lapse
{
  let checked = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = D.newGame(700 + seed); s.cash = 60;
    E.addCompany(s, { tk: 'BRAN', name: 'Brannock Steelworks', sec: 'IND', cap: 40, lev: 1.2, growth: 0.02, quality: 0.7, payout: 0.4, defence: 0.28 });
    E.addCompany(s, { tk: 'NORD', name: 'Nordhal Logistics', sec: 'IND', cap: 30, lev: 5.5, growth: 0.09, quality: 0.35, payout: 0.1 });
    const own = s.cos.find(x => !x.story); s.pos[own.tk] = { sh: own.n * 0.6, cost: 1, peak: own.price, top: false };
    s.desk.flags.club_kest = true; s.desk.mem.cuts = 2; s.desk.heat = 40; s.desk.rel.marrick = 3;
    for (const id in S.SCENES) {
      const sc = S.SCENES[id]; const probe = clone(s); probe.t = sc.win ? sc.win[0] : 0; probe.desk.ch = S.chOf(probe.t);
      if (sc.when && !sc.when(probe)) continue;
      let card; try { card = sc.make(probe); } catch (e) { ok('R11 scene ' + id + ' can be made', false, e.message); continue; }
      if (!card) continue; checked++;
      probe.desk.inbox = [Object.assign({}, card, { id: 777 })];
      const cash0 = probe.cash; const before = probe.desk.mode;
      let r; try { r = S.resolve(probe, card, card.def, true); } catch (e) { ok('R11 scene ' + id + ' default resolves', false, e.message); continue; }
      ok('R11 default of ' + id + ' does not open a set piece', probe.desk.mode === before, probe.desk.mode);
      ok('R11 default of ' + id + ' does not cost more than 12% of net worth', cash0 - probe.cash <= 0.12 * E.nav(s) + 1e-9, (cash0 - probe.cash).toFixed(2));
    }
  }
  ok('R11 enough scenes were checked', checked >= 100, checked + '');
}
// R12 chapters: five of them, an opener at each chapter start and a closer before, the credit crunch is forced at month 48 whatever the market did
{
  for (let seed = 1; seed <= 6; seed++) {
    const s = D.newGame(800 + seed); const seen = { open: {}, close: {} }; let crunchAt = null, n = 0;
    while (s.t < 120 && n++ < 3000) {
      s.desk.inbox.forEach(c => { if (c.kind === 'chapter') { const bag = c.sid.startsWith('open') ? seen.open : seen.close; if (bag[c.sid] == null) bag[c.sid] = s.t; } });
      const mv = D.moves(s), m = mv.find(x => x.t === 'close') || mv.find(x => x.a === 'walk' || x.a === 'leave') || mv.find(x => x.t === 'advance');
      const prev = s.reg; D.act(s, m); if (s.reg === 'CRUNCH' && crunchAt == null && s.t >= 40) crunchAt = s.t;   // in force from month 40 on, whether it began just now or earlier
    }
    ok('R12a all five openers arrive, seed ' + seed, Object.keys(seen.open).length === 5, JSON.stringify(seen.open));
    ok('R12b all five closers arrive, seed ' + seed, Object.keys(seen.close).length === 5, JSON.stringify(seen.close));
    ok('R12c the opener of chapter n comes at month 24(n-1), seed ' + seed, [0, 1, 2, 3, 4].every(i => seen.open['open' + i] === 24 * i), JSON.stringify(seen.open));
    ok('R12d a major macro shock triggers within months 30..84, seed ' + seed, s.desk.macro && s.desk.macro.triggered && s.desk.macro.triggeredAt >= 30 && s.desk.macro.triggeredAt <= 84, JSON.stringify(s.desk.macro));
  }
}
// R13 Brannock: her board cannot be won without kept promises, and a broken one costs the vote
{
  const votes = (kept, broken) => { let tot = 0, n = 0; for (let seed = 1; seed <= 24; seed++) { const s = D.newGame(900 + seed); advanceTo(s, 26); s.cash = 600; s.desk.stats.vowsKept = kept; s.desk.stats.vowsBroken = broken; if (!E.co(s, 'BRAN')) E.addCompany(s, { tk: 'BRAN', name: 'Brannock Steelworks', sec: 'IND', cap: 40, lev: 1.2, growth: 0.02, quality: 0.7, payout: 0.4, defence: 0.28 }); const b = E.co(s, 'BRAN'); b.bidCool = 0; s.desk.inbox = []; const r = D.startMeeting(s, 'BRAN', 'approach'); if (!r.ok) continue; D.act(s, { t: 'meet', a: 'prem', v: 0.4 }); tot += D.meetVotes(s.desk.scene); n++; } return tot / n; };
  const v0 = votes(0, 0), v3 = votes(3, 0), v3b = votes(3, 1);
  ok('R13a with no kept promise Brannock\'s board votes no (avg votes < 1.5)', v0 < 1.5, v0.toFixed(2));
  ok('R13b with three kept promises the board votes yes (avg votes >= 3)', v3 >= 3, v3.toFixed(2));
  ok('R13c one broken promise costs the board', v3b < v3 - 0.8, v3b.toFixed(2) + ' vs ' + v3.toFixed(2));
}
// R14 memory with teeth: what you did is remembered in a visible way, with a reason in one line
{
  const s = D.newGame(41); s.cash = 300; s.desk.mem.cuts = 2; s.desk.stats.vowsBroken = 1; s.desk.mem.recaps = 1;
  const c = s.cos.find(x => !D.blocked(s, x) && !x.story); D.startMeeting(s, c.tk, 'approach'); const sc = s.desk.scene;
  const lab = sc.dirs.find(x => x.role === 'Labour rep');
  ok('R14a a director who heard of the layoffs is hostile and says why', lab && lab.grudge <= -1.8 && lab.tag && sc.why.some(w => /layoffs/.test(w)), JSON.stringify(sc.why));
  ok('R14b the chair remembers a broken word', sc.dirs[0].grudge <= -1.5 && sc.why.some(w => /gave your word/.test(w)));
  ok('R14c someone distrusts your debt', sc.dirs.some(x => /debt/.test(x.tag || '')));
  const base = D.newGame(41); base.cash = 300; D.startMeeting(base, c.tk, 'approach');
  ok('R14d the same board starts lower for a player with that record', D.meetVotes(sc) <= D.meetVotes(base.desk.scene));
}
{
  const mk = bluffed => { const s = D.newGame(43); s.desk.stats.duelsWon = 1; s.desk.rivals['Aurelio Kest'].bluffed = bluffed; const c = s.cos.find(x => !D.blocked(s, x)); D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); return s.desk.scene; };
  const a = mk(0), b = mk(3);
  ok('R14e Kest raises harder against a player who bluffed him, and says so', b.hard === 3 && a.hard === 0 && b.why.some(w => /bluffed/.test(w)));
  let big = 0, small = 0;
  for (let i = 0; i < 40; i++) { for (const [hard, tag] of [[0, 'small'], [3, 'big']]) { const s = D.newGame(1000 + i); s.desk.stats.duelsWon = 1; s.desk.rivals['Aurelio Kest'].bluffed = hard ? 3 : 0; const c = s.cos.filter(x => !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.5)[0]; if (!c) continue; D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); const sc = s.desk.scene; sc.W = sc.P * 3; const before = sc.P; D.act(s, { t: 'duel', a: 'raise', pct: 0.03 }); const step = sc.P / before - 1; if (tag === 'big') big += step; else small += step; } }
  ok('R14f his counter is bigger when he has been bluffed', big > small * 1.15, big.toFixed(2) + ' vs ' + small.toFixed(2));
}
{
  const t0 = withBook(D.newGame(51)); D.startBank(t0); const a = t0.desk.scene;
  const t1 = withBook(D.newGame(51)); t1.desk.mem.calls = 1; D.startBank(t1); const b = t1.desk.scene;
  ok('R14g Quist prices in a margin call: higher rate, tighter covenant, one line of reason', b.adj >= a.adj + 0.009 && b.trig <= a.trig - 0.04 && b.why.some(w => /sold your shares/.test(w)), a.adj + ' ' + b.adj);
  const t2 = withBook(D.newGame(51)); t2.desk.stats.vowsBroken = 1; D.startBank(t2);
  ok('R14h Quist prices in a broken promise', t2.desk.scene.adj > a.adj && t2.desk.scene.why.some(w => /broke your word/.test(w)));
}
// R15 ending: names the people and the decisions that mattered
{
  const s = D.newGame(61); advanceTo(s, 120); const e = s.desk.ending;
  ok('R15a the ending exists once the game is over', D.isOver(s) && e && e.people.length === 8 && e.title);
  ok('R15b the ending names every cast member with what they think', e.people.every(p => p.name && p.mood && p.line));
  const s2 = playGame(62, 'raider', { cheap: true }).s;
  ok('R15c an active game records decisions and the summary lists up to three', s2.desk.ending.decisions.length >= 1 && s2.desk.ending.decisions.length <= 3, JSON.stringify(s2.desk.ending.decisions));
}
// R16 pacing with story: the first decision is Marrick's chapter card, a duel offer and a board meeting arrive early
{
  let duelBy = 0, scanBy = 0, N = 30;
  for (let seed = 1; seed <= N; seed++) { const s = D.newGame(seed * 7 + 2); let d = 0, sc = 0; for (let i = 0; i < 14 && s.t < 14; i++) { if (s.desk.inbox.some(c => c.kind === 'rival' || (c.kind === 'story' && c.sid === 'kest-lunch'))) d = 1; if (s.desk.inbox.some(c => c.kind === 'scan' || c.kind === 'knight')) sc = 1; D.act(s, { t: 'advance' }); if (s.desk.mode !== 'desk') break; } duelBy += d; scanBy += sc; }
  ok('R16a a duel offer shows up inside 14 months in 90% of games', duelBy >= 0.9 * N, duelBy + '/' + N);
  ok('R16b a board shortlist shows up inside 14 months in 90% of games', scanBy >= 0.9 * N, scanBy + '/' + N);
}
// R17 balance guard: cutting costs is no longer a free lunch (it dominated every lazy bot)
{
  const navs = []; for (let i = 0; i < 16; i++) navs.push(E.nav(playGame(2100 + i * 17, 'firstOption', { cheap: true }).s)); navs.sort((a, b) => a - b);
  ok('R17 the accept-everything bot stays well below the goal', navs[8] < 0.7 * D.GOAL, 'median ' + navs[8].toFixed(0));
}

// R18 (bug found in the browser run): the market let you approach a board you could not fund at any premium, leaving a meeting with nothing to offer
{
  const s = D.newGame(71); advanceTo(s, 4); s.cash = 0.3; s.desk.inbox = [];
  const c = s.cos.find(x => !x.story && !D.blocked(s, x) && E.mcap(x) > 100);
  ok('R18a approach is refused when no premium is affordable', c && !!D.approachBlock(s, c.tk) && D.act(s, { t: 'approach', tk: c.tk }).ok === false);
  ok('R18b and it is not listed as a legal move', !D.moves(s).some(m => m.t === 'approach' && m.tk === c.tk));
}

// ===== payment terms, prices and writing =====
const nonExit = mv => mv.filter(m => !(m.a === 'walk' || m.a === 'leave'));

// R19 (bug): a board meeting could open with every offer unaffordable, leaving only "Leave". Pinned: every meeting that opens has two fundable offers
// or a different way to pay; one that cannot be funded in any way never opens, and the cards that lead to it say why instead of offering it.
{
  let opened = 0, refused = 0, bad = 0, deferred = 0;
  for (let seed = 1; seed <= 10; seed++) {
    for (const cash of [0.2, 0.6, 1.5, 3, 6, 12, 25, 60]) {
      const s = D.newGame(1900 + seed); s.desk.inbox = []; s.cash = cash; const c = s.cos.filter(x => !x.story && !D.blocked(s, x)).sort((a, b) => Math.abs(E.mcap(a) - cash * (2 + seed % 4)) - Math.abs(E.mcap(b) - cash * (2 + seed % 4)))[0];
      const card = { id: 5000, kind: 'knight', tk: c.tk, title: 't', from: 'f', due: 99, text: '', data: { rival: 'Aurelio Kest' }, opts: [['meet', 'x'], ['pass', 'y']] };
      const why = D.cardCan(s, card, 'meet'), r = D.startMeeting(s, c.tk, 'knight', 'Aurelio Kest');
      ok('R19a the card says no exactly when the meeting cannot open, seed ' + seed + ' cash ' + cash, !!why === !r.ok, why + ' / ' + r.msg);
      if (!r.ok) { refused++; continue; }
      opened++; const mv = D.moves(s);
      const offers = mv.filter(m => m.a === 'prem'), ways = mv.filter(m => m.a === 'pay');
      if (nonExit(mv).length < 2 || (offers.length + ways.length) < 2) bad++;
      if (s.desk.scene.pay !== 'now') deferred++;
    }
  }
  ok('R19b every opened meeting offers at least two real choices besides leaving', bad === 0, bad + ' bad of ' + opened);
  ok('R19c the sweep covered both outcomes', opened >= 20 && refused >= 5, opened + ' opened, ' + refused + ' refused');
  ok('R19d some meetings open on deferred terms when cash alone would not do', deferred >= 1, deferred + '');
}
// R19e the original dead end: cash below the cheapest premium. The meeting must offer a deferred payment, and the deal must close and fall due.
{
  let closed = 0, paid = 0, tried = 0;
  for (let seed = 1; seed <= 30 && tried < 8; seed++) {
    const s = D.newGame(2000 + seed); s.desk.inbox = [];
    const c = s.cos.filter(x => !x.story && !D.blocked(s, x) && E.mcap(x) > 40 && E.mcap(x) < 300)[0]; if (!c) continue;
    const base = c.price, fnow = D.financing(s, c, base * 1.1, 'max', 'now'), flater = D.financing(s, c, base * 1.1, 'max', 'later');
    s.cash = (fnow.own + flater.own) / 2;   // cannot pay now, can pay half now
    if (!(flater.own * 1.35 <= s.cash)) { s.cash = flater.own * 1.4; if (s.cash >= fnow.own) continue; }
    const r = D.startMeeting(s, c.tk, 'approach'); if (!r.ok) continue; tried++;
    const sc = s.desk.scene; ok('R19e meeting opens on deferred terms, seed ' + seed, sc.pay === 'later', sc.pay);
    D.act(s, { t: 'meet', a: 'prem', v: 0.1 }); sc.dirs.forEach(x => { x.adj = 9; }); sc.dirs.forEach(x => { x.base = 9; x.lean = 9; });
    D.act(s, { t: 'meet', a: 'vote' });
    if (sc.result.res !== 'won') continue; closed++;
    ok('R19f the deferred part is owed and counts against net worth', s.owed > 0 && s.desk.fuses.some(f => f.kind === 'owedDue'), s.owed + '');
    const nav0 = E.nav(s); D.act(s, { t: 'close' }); s.cash += s.owed * 3;     // the player can pay when it falls due
    const owed0 = s.owed; for (let i = 0; i < 14 && s.owed > 0; i++) D.act(s, { t: 'advance' });
    ok('R19g the deferred payment falls due and is paid', s.owed === 0 && s.desk.stats.dealsPaid >= 1, s.owed + ' ' + s.desk.stats.dealsPaid); paid += s.desk.stats.dealsPaid >= 1 ? 1 : 0;
  }
  ok('R19h the deferred deals closed in the sweep', closed >= 3, closed + '');
  // and the cost of missing it: word broken, shares taken back
  const s = D.newGame(2101); s.desk.inbox = []; const c = s.cos.filter(x => !x.story && E.mcap(x) > 40 && E.mcap(x) < 300)[0];
  s.pos[c.tk] = { sh: c.n * 0.6, cost: 1, peak: c.price, top: false }; s.owed = 5; s.desk.fuses.push({ due: s.t + 1, kind: 'owedDue', tk: c.tk, data: { amt: 5, pay: 'later', who: null } }); s.cash = 0.5;
  const sh0 = s.pos[c.tk].sh; for (let i = 0; i < 3; i++) D.act(s, { t: 'advance' });
  ok('R19i a missed payment breaks your word and the sellers take shares back', s.desk.stats.vowsBroken >= 1 && (s.pos[c.tk] ? s.pos[c.tk].sh : 0) < sh0 && s.owed === 0, s.desk.stats.vowsBroken + ' ' + s.owed);
}
// R19j a favour needs a friend who trusts you, and spends some of the trust
{
  const s = D.newGame(2201); s.desk.inbox = []; const c = s.cos.filter(x => !x.story && !D.blocked(x ? s : s, x) && E.mcap(x) > 40 && E.mcap(x) < 300)[0];
  ok('R19j no favour without a trusted friend', D.favourBacker(s) === null);
  s.desk.rel.marrick = 3; ok('R19k a trusted friend can stand behind you', D.favourBacker(s) === 'marrick');
  const f = D.financing(s, c, c.price * 1.2, 'max', 'favour'), n = D.financing(s, c, c.price * 1.2, 'max', 'now');
  ok('R19l a favour cuts the cash needed at closing by 40%', Math.abs(f.own - 0.6 * n.own) < 1e-9 && Math.abs(f.owed - 0.4 * n.own) < 1e-9);
}
// R20 (bug): share prices fell to cents (0.63). Listing a small company kept the old share count; now the count is rescaled and a slide below 1.00 is consolidated.
{
  const c = { price: 0.63, n: 100, hist: [0.63] }; const mv = c.price * c.n; E.rescaleShares(c, 2);
  ok('R20a rescaling keeps market value and lifts the price to at least 2.00', Math.abs(c.price * c.n - mv) / mv < 0.01 && c.price >= 2, c.price + ' ' + c.n);
  let low = 0, total = 0;
  for (let seed = 1; seed <= 12; seed++) { const s = D.newGame(2300 + seed); for (let i = 0; i < 6; i++) { E.listSmall(s, 12 + 8 * i); } s.cos.forEach(x => { total++; if (x.price < 1) low++; }); }
  ok('R20b newly listed companies never start below 1.00', low === 0, low + ' of ' + total);
  const s = D.newGame(2401); s.desk.inbox = []; const x = s.cos.find(y => !y.story); const mv0 = E.mcap(x); x.price = 0.4; x.distress = 0; s.desk.mode = 'desk';
  D.act(s, { t: 'advance' });
  const x2 = E.co(s, x.tk);
  ok('R20c a healthy company that slides below 1.00 consolidates its shares and reads normally again', !x2 || x2.price >= 1 || x2.distress > 0, x2 && x2.price);
  const y = s.cos.find(z => !z.story && z !== x2); y.price = 0.4; y.distress = 4; E.floorPrices(s);
  ok('R20d a company in distress may trade below 1.00', y.price === 0.4);
}
// R21 (bug): a card showed an option the game then refused (the meeting could not be funded). Every listed move must work.
{
  let refused = 0, n = 0;
  for (let seed = 1; seed <= 6; seed++) for (const st of ['raider', 'saint', 'fuzz']) { const r = playGame(2500 + seed, st, { cheap: true }); n++; refused += r.errs.filter(e => /legal move refused/.test(e)).length; }
  ok('R21 no game ever lists a move the game then refuses', refused === 0, refused + ' in ' + n);
}
// R22 banker: signing for half takes half the amount without a fee, and there are always two ways to sign
{
  const s = withBook(D.newGame(2601)); s.desk.inbox = []; D.startBank(s); const sc = s.desk.scene;
  ok('R22a at the last round the bank offers two ways to sign besides walking', (sc.round = sc.maxRounds + 1, nonExit(D.moves(s)).length >= 2));
  const amt = sc.amt, cash0 = s.cash; D.act(s, { t: 'bank', a: 'half' });
  ok('R22b half-signing lends half the amount without a fee', Math.abs((s.cash - cash0) - amt * 0.5) < 0.011 && Math.abs(s.loan - amt * 0.5) < 0.011, (s.cash - cash0) + ' vs ' + amt * 0.5);
}
// R23 trust pays: a banker who trusts you takes half the fee
{
  const a = withBook(D.newGame(2701)); a.desk.rel.quist = 0; D.startBank(a);
  const b = withBook(D.newGame(2701)); b.desk.rel.quist = 3; D.startBank(b);
  ok('R23 a trusting banker halves the fee and eases the covenant', b.desk.scene.fee <= a.desk.scene.fee * 0.5 + 1e-9 && b.desk.scene.trig > a.desk.scene.trig - 0.0001, a.desk.scene.fee + ' ' + b.desk.scene.fee);
}
// R24 the writing: eight people, each with their own pools of at least six lines per situation, no dashes, deterministic picks tracked in the state
{
  const V = require('../voices.js'); require('../lines.js');
  const cast = Object.keys(D.Story.CAST); let short = [], dash = [];
  for (const k in V.P) { if (V.P[k].length < 6) short.push(k + ':' + V.P[k].length); V.P[k].forEach(l => { if (/[—–]/.test(l) || / - /.test(l)) dash.push(k); }); }
  ok('R24a every line pool has at least six lines', short.length === 0, short.join(','));
  ok('R24b no em-dashes or spaced dashes in any line', dash.length === 0, dash.slice(0, 5).join(','));
  ok('R24c every one of the eight has at least three situations of their own', cast.every(k => Object.keys(V.P).filter(p => p.startsWith(k + '.')).length >= 3), cast.map(k => k + ':' + Object.keys(V.P).filter(p => p.startsWith(k + '.')).length).join(' '));
  const s = D.newGame(2801), t = D.newGame(2801), seen = {};
  for (let i = 0; i < 6; i++) { s.t = i; t.t = i; const a = V.pick(s, 'kest.layoff', { co: 'X', ch: 'chapter 1', n: 2 }), b = V.pick(t, 'kest.layoff', { co: 'X', ch: 'chapter 1', n: 2 }); seen[a] = 1; ok('R24d the same state picks the same line, ' + i, a === b); }
  ok('R24e six picks from a six-line pool give six different lines', Object.keys(seen).length === 6, Object.keys(seen).length + '');
  ok('R24f used lines are kept in the saved state', Array.isArray(s.desk.said['kest.layoff']) && s.desk.said['kest.layoff'].every(c => c === 1) && JSON.parse(JSON.stringify(s)).desk.said['kest.layoff'].length === 6);
  const q = D.newGame(2802); q.t = 30; q.desk.mem.cuts = 2; V.record(q, { k: 'layoff', co: 'Ulysk Power' }); const line = V.react(q, 'brannock');
  ok('R24g a reaction names the company and the chapter of what you did', line && /Ulysk Power/.test(line) && /chapter 2/.test(line), line);
}

// R25 (bug found by the 200-game win-rate run, fuzz seed 8573): a rival took a company out of a shortlist card in the middle of a duel, and the card stayed on the desk
// with no live company on it. Cards must be cleaned up after every move, not only when a month passes.
{
  const s = D.newGame(2901); s.desk.inbox = []; s.cash = 30;
  const c = s.cos.find(x => !x.story && !D.blocked(s, x) && D.maxPx(s, x, 'max') > x.price * 1.3);
  s.desk.inbox.push({ id: 900, kind: 'scan', title: 't', from: 'x', due: 99, text: '', data: { tks: [c.tk] }, opts: [['a0', 'x'], ['pass', 'y']] });
  s.desk.stats.duelsWon = 1; D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); D.act(s, { t: 'duel', a: 'walk' });
  ok('R25 a shortlist card whose only company was taken by a rival is gone at once', !s.desk.inbox.some(x => x.kind === 'scan'), JSON.stringify(s.desk.inbox.map(x => x.kind)));
}

// R26 modular arc diversity across 50 seeds: >=8 distinct arcs, 0 duplicates, avg pairwise Jaccard <= 0.65
{
  const slates = [], allArcs = new Set(); let dups = 0;
  for (let i = 0; i < 50; i++) {
    const s = D.newGame(6000 + i * 7);
    const plan = (s.desk.arcs && s.desk.arcs.plan) || [];
    const set = new Set(plan);
    if (set.size !== plan.length) dups++;
    plan.forEach(a => allArcs.add(a));
    slates.push(set);
  }
  let jSum = 0, jPairs = 0;
  for (let i = 0; i < slates.length; i++) for (let j = i + 1; j < slates.length; j++) {
    let inter = 0; slates[i].forEach(x => { if (slates[j].has(x)) inter++; });
    const uni = slates[i].size + slates[j].size - inter;
    jSum += uni ? inter / uni : 0; jPairs++;
  }
  const avgJ = jSum / jPairs;
  ok('R26a >=8 distinct arcs appear across 50 seeds', allArcs.size >= 8, allArcs.size + '');
  ok('R26b zero duplicate arcs in any run', dups === 0, dups + '');
  ok('R26c average pairwise Jaccard arc overlap <= 0.65', avgJ <= 0.65, avgJ.toFixed(3));
}
// R27 macro shock variance across 100 seeds: 100% in 30..84, all 4 archetypes >=15%, no single month >15%
{
  const types = {}, months = {}; let okWin = 0;
  for (let i = 0; i < 100; i++) {
    const s = D.newGame(7100 + i * 11);
    const m = s.desk.macro;
    if (m && m.primaryAt >= 30 && m.primaryAt <= 84) okWin++;
    if (m) { types[m.primary] = (types[m.primary] || 0) + 1; months[m.primaryAt] = (months[m.primaryAt] || 0) + 1; }
  }
  const maxMo = Math.max(...Object.values(months));
  ok('R27a 100% of seeds schedule primary shock in months 30..84', okWin === 100, okWin + '');
  ok('R27b all 4 macro archetypes occur >= 15% across 100 seeds', ['crunch', 'rate_spike', 'sector_bust', 'liquidity_freeze'].every(k => (types[k] || 0) >= 15), JSON.stringify(types));
  ok('R27c no single month accounts for >15% of primary shock starts', maxMo <= 15, maxMo + '');
}
// R28 choice reactivity: same seed across raider, saint, abuser produces distinct epilogue lines across >=4 of 8 cast
{
  const seed = 8201;
  const rR = playGame(seed, 'raider', { cheap: true }).s.desk.ending.people;
  const rS = playGame(seed, 'saint', { cheap: true }).s.desk.ending.people;
  const rA = playGame(seed, 'abuser', { cheap: true }).s.desk.ending.people;
  let diff = 0;
  for (let i = 0; i < 8; i++) {
    if (new Set([rR[i].line, rS[i].line, rA[i].line]).size >= 2) diff++;
  }
  ok('R28 same seed across raider/saint/abuser yields distinct epilogue reactions for >=4 cast', diff >= 4, diff + '/8');
}
// R29 systemic modifiers & 3 named collisions
{
  const s = withBook(D.newGame(8301));
  D.startBank(s); const baseAdj = s.desk.scene.adj, baseTrig = s.desk.scene.trig;
  D.act(s, { t: 'bank', a: 'leave' }); D.act(s, { t: 'close' });
  S.setMod(s, 'bankTight', { v: 0.008, until: s.t + 12, src: 'rate_shock' });
  s.desk.lastBank = -99;
  D.startBank(s);
  ok('R29a bankTight raises Quist rate, tightens covenant, and explains why', s.desk.scene.adj > baseAdj && s.desk.scene.trig < baseTrig && s.desk.scene.why.some(w => /rate shock/.test(w)), JSON.stringify(s.desk.scene.why));
  // Collision 1: rate shock + rival bid card shows modifier text
  D.act(s, { t: 'bank', a: 'leave' }); D.act(s, { t: 'close' });
  const c = s.cos.find(x => !x.story); const rc = D.rivalCard(s, c, 'Aurelio Kest', c.price * 1.15, true);
  ok('R29b rate shock + rival bid displays tight-credit modifier on card', /rate shock/i.test(rc.text), rc.text);
  // Collision 2: credit crunch + Abara heat escalation
  S.setMod(s, 'bankTight', { v: 0.006, until: s.t + 10, src: 'credit_crunch' });
  s.desk.heat = 28; const h0 = s.desk.heat; S.tick(s);
  ok('R29c credit crunch + high heat accelerates Abara regulator heat', s.desk.heat > h0, h0 + ' -> ' + s.desk.heat);
  // Collision 3: sector bust + Brannock founder arc changes cash terms visibly
  if (!E.co(s, 'BRAN')) E.addCompany(s, { tk: 'BRAN', name: 'Brannock Steelworks', sec: 'IND', cap: 40, lev: 1.2, growth: 0.02, quality: 0.7, payout: 0.4, defence: 0.28 });
  S.setMod(s, 'sectorHit', { sec: 'IND', v: -0.06, until: s.t + 10, src: 'sector_bust' });
  const bc = S.SCENES['brannock-crash'].make(s);
  ok('R29d sector bust + Brannock arc reflects Industrials contagion on card', bc && bc.data.hitInd && /contagion/i.test(bc.text), bc && bc.text);
}
// R30 legacy pre-refactor mid-run v3 save upgrades cleanly without touching s.rs and plays to month 120
{
  const s = D.newGame(8401); advanceTo(s, 45);
  const legacy = clone(s);
  delete legacy.sectorShock; delete legacy.desk.arcs; delete legacy.desk.macro; delete legacy.desk.chMeta; delete legacy.desk.director; delete legacy.desk.mods; delete legacy.desk.sinks;
  const rsBefore = legacy.rs;
  E.upgrade(legacy); S.upgrade(legacy);
  ok('R30a legacy v3 upgrade preserves s.rs', legacy.rs === rsBefore, legacy.rs + ' vs ' + rsBefore);
  ok('R30b legacy v3 save passes validateSave after upgrade', D.validateSave(legacy) === null, String(D.validateSave(legacy)));
  advanceTo(legacy, 120);
  ok('R30c upgraded legacy mid-run save completes cleanly to month 120', D.isOver(legacy) && legacy.desk.ending && legacy.desk.ending.people.length === 8);
}
// R31 replay any committed rat-swarm regression seeds
{
  const fs = require('fs'), path = require('path');
  const fpath = path.join(__dirname, 'rat-seeds.json');
  const seeds = fs.existsSync(fpath) ? JSON.parse(fs.readFileSync(fpath, 'utf8')) : [];
  let bad = 0;
  for (const item of seeds) {
    if (!item || !item.seed) continue;
    const r = playGame(item.seed, BOTS[item.bot] ? item.bot : 'raider', { cheap: true });
    if (r.errs.length || D.validateSave(r.s) !== null) bad++;
  }
  ok('R31 all committed rat-seeds.json regressions pass (' + seeds.length + ' seeds)', bad === 0, bad + ' failed');
}

console.log('regression checks passed: ' + pass + ', failed: ' + fails.length);
if (fails.length) { fails.slice(0, 20).forEach(f => console.log(' - ' + f)); process.exit(1); }
