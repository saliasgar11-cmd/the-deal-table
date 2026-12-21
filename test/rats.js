// Adversarial rat-bot swarm: hunts crashes, invariant breaks, save validation bugs, and exploits across thousands of seeds.
// Usage: node test/rats.js [seedsPerBot]   (default 50 = 500 seeds quick mode; pass 1000 for 10,000+ seed full sweep)
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SEEDS = +process.argv[2] || 50;
const RAT_BOTS = ['ratArc', 'ratFavour', 'ratPity', 'ratDirector', 'ratSink', 'ratShock'];
const BASE_BOTS = ['raider', 'saint', 'careful', 'abuser'];
const ALL_BOTS = [...RAT_BOTS, ...BASE_BOTS];
const FIXTURE = path.join(__dirname, 'rat-seeds.json');

function makeRatBots(E, D, brng) {
  const pickMove = (mv, fn) => mv.find(fn);
  // 1. Arc farmer: always takes highest-greed / cash-payout option on story cards, avoids spending on governance
  const ratArc = (s, mv) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    if (s.desk.mode === 'duel') return pickMove(mv, m => m.a === 'walk') || mv[0];
    if (s.desk.mode === 'meeting') return pickMove(mv, m => m.a === 'leave') || mv[0];
    if (s.desk.mode === 'bank') return pickMove(mv, m => m.a === 'leave') || mv[0];
    const story = mv.filter(m => m.t === 'card' && s.desk.inbox.some(c => c.id === m.id && (c.kind === 'story' || c.kind === 'chapter')));
    if (story.length) {
      const prefer = story.find(m => ['club', 'honour', 'fee', 'buy', 'split', 'pact', 'agree', 'swap', 'ally'].includes(m.o));
      return prefer || story[0];
    }
    const tip = mv.find(m => m.t === 'card' && m.o === 'pass');
    if (tip) return tip;
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  // 2. Favour looper: boosts relationships on story cards, uses pay:'favour' whenever offered, borrows minimally
  const ratFavour = (s, mv, r) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    const fav = mv.find(m => m.pay === 'favour' || m.a === 'pay' && m.v === 'favour'); if (fav) return fav;
    if (s.desk.mode === 'duel') return pickMove(mv, m => m.a === 'bid' && m.v === 0.03) || pickMove(mv, m => m.a === 'walk') || mv[0];
    if (s.desk.mode === 'meeting') return pickMove(mv, m => m.a === 'prem' && m.v === 0.2) || pickMove(mv, m => m.a === 'vote') || pickMove(mv, m => m.a === 'leave') || mv[0];
    if (s.desk.mode === 'bank') return pickMove(mv, m => m.a === 'take') || pickMove(mv, m => m.a === 'leave') || mv[0];
    const friend = mv.find(m => m.t === 'card' && ['club', 'honour', 'open', 'accept', 'thank', 'joint', 'ally', 'agree'].includes(m.o));
    if (friend) return friend;
    const scan = mv.find(m => m.t === 'card' && m.o && m.o.startsWith('c'));
    if (scan && r() < 0.4) return scan;
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  // 3. Pity farmer: deliberately loses small contests / walks to raise d.streak, then bets Large on tips
  const ratPity = (s, mv) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    if (s.desk.mode === 'duel') return pickMove(mv, m => m.a === 'walk') || mv[0];
    if (s.desk.mode === 'meeting') return pickMove(mv, m => m.a === 'vote') || pickMove(mv, m => m.a === 'leave') || mv[0];
    if (s.desk.mode === 'bank') return pickMove(mv, m => m.a === 'leave') || mv[0];
    if ((s.desk.streak || 0) >= 2) {
      const bigTip = mv.find(m => m.t === 'card' && m.o === 'L'); if (bigTip) return bigTip;
    }
    const startDuel = mv.find(m => m.t === 'card' && m.o === 'duel'); if (startDuel) return startDuel;
    const tipS = mv.find(m => m.t === 'card' && m.o === 'S'); if (tipS) return tipS;
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  // 4. Director baiter: stays cash-rich and passive to test whether director stalls or softlocks
  const ratDirector = (s, mv) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    if (s.desk.mode !== 'desk') return pickMove(mv, m => m.a === 'walk' || m.a === 'leave') || mv[0];
    const pass = mv.find(m => m.t === 'card' && ['pass', 'let', 'refuse', 'decline', 'stay', 'watch', 'quiet', 'hold', 'steady', 'ignore'].includes(m.o));
    if (pass) return pass;
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  // 5. Sink dodger: refuses defence retainers, uses deferred pay when available, avoids debt
  const ratSink = (s, mv) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    const defPay = mv.find(m => m.a === 'pay' && m.v === 'later'); if (defPay) return defPay;
    if (s.desk.mode === 'duel') return pickMove(mv, m => m.a === 'walk') || mv[0];
    if (s.desk.mode === 'meeting') return pickMove(mv, m => m.a === 'prem' && m.v === 0.1) || pickMove(mv, m => m.a === 'vote') || pickMove(mv, m => m.a === 'leave') || mv[0];
    if (s.desk.mode === 'bank') return pickMove(mv, m => m.a === 'leave') || mv[0];
    const ref = mv.find(m => m.t === 'card' && m.o === 'refuse'); if (ref) return ref;
    const medTip = mv.find(m => m.t === 'card' && m.o === 'M'); if (medTip) return medTip;
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  // 6. Shock timer: hoards cash until a macro shock hits, then buys aggressively
  const ratShock = (s, mv) => {
    const cl = pickMove(mv, m => m.t === 'close'); if (cl) return cl;
    if (s.desk.mode === 'duel') return pickMove(mv, m => m.a === 'bid' && m.v === 0.03) || pickMove(mv, m => m.a === 'walk') || mv[0];
    if (s.desk.mode === 'meeting') return pickMove(mv, m => m.a === 'prem' && m.v === 0.2) || pickMove(mv, m => m.a === 'vote') || pickMove(mv, m => m.a === 'leave') || mv[0];
    if (s.desk.mode === 'bank') return pickMove(mv, m => m.a === 'leave') || mv[0];
    const shocked = s.desk.macro && s.desk.macro.triggered;
    if (shocked) {
      const buy = mv.find(m => m.t === 'card' && ['buy', 'L', 'M', 'meet', 'c0'].includes(m.o));
      if (buy) return buy;
    } else {
      const trim = mv.find(m => m.t === 'card' && ['trim', 'pass', 'refuse', 'hold'].includes(m.o));
      if (trim) return trim;
    }
    return pickMove(mv, m => m.t === 'advance') || mv[0];
  };
  return { ratArc, ratFavour, ratPity, ratDirector, ratSink, ratShock };
}

if (process.argv[2] === '--worker') {
  const { E, D, BOTS, checkInvariants, brng, playGame } = require('./harness.js');
  const bot = process.argv[3], n = +process.argv[4], offset = +process.argv[5];
  const rats = makeRatBots(E, D, brng);
  const isRat = !!rats[bot];
  let wins = 0, bank = 0;
  const navs = [], fails = [];
  for (let i = 0; i < n; i++) {
    const seed = offset + i * 19 + 1;
    try {
      let s, errs = [], acts = 0;
      if (!isRat) {
        const r = playGame(seed, bot, { cheap: true });
        s = r.s; errs = r.errs; acts = r.stats.acts;
      } else {
        s = D.newGame(seed);
        const r = brng(seed + 503);
        while (!D.isOver(s) && acts < 12000) {
          const mv = D.moves(s);
          if (!mv.length) { errs.push('no legal moves at month ' + s.t); break; }
          const m = rats[bot](s, mv, r);
          const res = D.act(s, m);
          if (!res || !res.ok) { errs.push('move failed ' + JSON.stringify(m) + ': ' + (res && res.msg)); break; }
          acts++;
          if (acts % 25 === 0) checkInvariants(s, bot + ' seed ' + seed + ' act ' + acts, errs);
          if (errs.length) break;
        }
        checkInvariants(s, bot + ' seed ' + seed + ' end', errs);
      }
      if (acts >= 12000) fails.push({ seed, bot, month: s.t, kind: 'loop', detail: 'hit 12000 action cap' });
      if (errs.length) fails.push({ seed, bot, month: s.t, kind: 'invariant', detail: errs[0] });
      const valWhy = D.validateSave(s);
      if (valWhy) fails.push({ seed, bot, month: s.t, kind: 'save', detail: 'validateSave rejected: ' + valWhy });
      const nav = E.nav(s);
      navs.push(nav);
      if (nav >= D.GOAL) wins++;
      if (s.over === 'bankrupt') bank++;
    } catch (e) {
      fails.push({ seed, bot, month: -1, kind: 'crash', detail: String(e && e.message || e) });
    }
  }
  navs.sort((a, b) => a - b);
  console.log(JSON.stringify({ bot, n, wins, bank, median: navs[Math.floor(navs.length / 2)] || 0, p90: navs[Math.floor(navs.length * 0.9)] || 0, fails: fails.slice(0, 20), totalFails: fails.length }));
  process.exit(0);
}

let left = ALL_BOTS.length;
const out = {}, allFails = [];
ALL_BOTS.forEach((bot, idx) => {
  const offset = 50000 + idx * 100000;
  const p = spawn('node', [__filename, '--worker', bot, String(SEEDS), String(offset)]);
  let buf = '';
  p.stdout.on('data', d => { buf += d; });
  p.stderr.on('data', d => { buf += d; });
  p.on('close', () => {
    try {
      const j = JSON.parse(buf.trim());
      out[bot] = j;
      if (j.fails && j.fails.length) allFails.push(...j.fails);
    } catch (e) {
      allFails.push({ seed: 0, bot, month: -1, kind: 'worker', detail: buf.slice(0, 200) });
    }
    if (--left === 0) finish();
  });
});

function finish() {
  const rows = {};
  const totalSeeds = ALL_BOTS.reduce((a, b) => a + (out[b] ? out[b].n : 0), 0);
  const bestSkilledMedian = Math.max((out.raider && out.raider.median) || 0, (out.saint && out.saint.median) || 0);
  const exploitFails = [];
  ALL_BOTS.forEach(bot => {
    const r = out[bot]; if (!r) return;
    const rate = r.wins / r.n;
    rows[bot] = { seeds: r.n, wins: r.wins, rate: (rate * 100).toFixed(1) + '%', median: Math.round(r.median), p90: Math.round(r.p90), bank: r.bank, fails: r.totalFails };
    if (RAT_BOTS.includes(bot)) {
      if (rate > 0.12) exploitFails.push({ seed: 0, bot, month: 120, kind: 'exploit', detail: 'rat goal rate ' + (rate * 100).toFixed(1) + '% > 12%' });
      if (bestSkilledMedian > 0 && r.median > bestSkilledMedian) exploitFails.push({ seed: 0, bot, month: 120, kind: 'exploit', detail: 'rat median ' + Math.round(r.median) + ' > skilled ' + Math.round(bestSkilledMedian) });
    }
  });
  console.table(rows);
  const combined = [...allFails, ...exploitFails];
  if (combined.length) {
    let existing = [];
    try { existing = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')); } catch (_) {}
    const seen = new Set(existing.map(x => x.bot + ':' + x.seed + ':' + x.kind));
    combined.forEach(f => { const k = f.bot + ':' + f.seed + ':' + f.kind; if (!seen.has(k) && f.seed > 0) { existing.push(f); seen.add(k); } });
    fs.writeFileSync(FIXTURE, JSON.stringify(existing, null, 2) + '\n');
    console.log('RAT SWARM FAILURES (' + combined.length + '):');
    combined.slice(0, 20).forEach(f => console.log(' - [' + f.kind + '] ' + f.bot + ' seed ' + f.seed + ' m' + f.month + ': ' + f.detail));
    process.exit(1);
  }
  console.log('RAT SWARM PASSED (' + totalSeeds + ' seeds, 0 crashes, 0 invariant breaks, 0 exploits)');
}
