// Bots, invariants and the game runner shared by the bot tests. Pure node, no DOM.
const D = require('../desk.js');
const E = require('../engine.js');

// seeded rng for the bot's own choices (separate from the game's rng)
function brng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- invariants ----------
function scanNums(o, path, bad, depth) {
  if (depth > 6) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) bad.push(path + '=' + o); return; }
  if (o === undefined) { bad.push(path + '=undefined'); return; }
  if (o === null || typeof o !== 'object') return;
  if (Array.isArray(o)) {
    if (o.length > 40 && typeof o[0] === 'number') { const last = o[o.length - 1]; if (!Number.isFinite(last) || !Number.isFinite(o[0])) bad.push(path + '[end]=' + last); return; }
    if (o.length > 120) return;
    o.forEach((v, i) => scanNums(v, path + '[' + i + ']', bad, depth + 1)); return;
  }
  for (const k in o) { if (k === 'news' || k === 'hist') continue; scanNums(o[k], path + '.' + k, bad, depth + 1); }
}
const EPS = 1e-6;
function checkInvariants(s, ctx, nBefore) {
  const errs = [];
  const bad = []; scanNums(s, 's', bad, 0); if (bad.length) errs.push('bad numbers: ' + bad.slice(0, 4).join(', '));
  if (s.cash < -EPS) errs.push('negative cash ' + s.cash);
  if (s.loan < -EPS) errs.push('negative loan ' + s.loan);
  for (const c of s.cos) {
    if (c.debt < -EPS || c.cash < -EPS || c.price <= 0 || c.n <= 0 || c.rev < 0) errs.push('bad company ' + c.tk + ' debt ' + c.debt + ' cash ' + c.cash + ' price ' + c.price);
    if (nBefore && nBefore[c.tk] != null && !(c.splitAt > nBefore._t) && Math.abs(nBefore[c.tk] - c.n) > 1e-9) errs.push('share count of ' + c.tk + ' changed ' + nBefore[c.tk] + ' -> ' + c.n);
  }
  for (const tk in s.pos) {
    const c = E.co(s, tk), p = s.pos[tk];
    if (!c) { errs.push('orphan position ' + tk); continue; }
    if (p.sh < -EPS) errs.push('negative holding ' + tk);
    if (p.sh > c.n * (1 + 1e-9)) errs.push('holding exceeds shares outstanding ' + tk);
    if (!(p.sh > 0)) errs.push('empty position kept ' + tk);
  }
  let owned = 0; for (const tk in s.pos) owned += s.pos[tk].sh;
  if (s.over === null && D.moves(s).length < 1) errs.push('softlock: no legal move in mode ' + s.desk.mode);
  const tkSeen = {}; for (const c of s.cos) { if (tkSeen[c.tk]) errs.push('duplicate ticker ' + c.tk); tkSeen[c.tk] = 1; }
  if (!['desk', 'duel', 'meeting', 'bank', 'sceneEnd'].includes(s.desk.mode)) errs.push('bad mode ' + s.desk.mode);
  if (s.desk.mode === 'desk' && s.desk.scene) errs.push('scene left open in desk mode');
  if (s.desk.inbox.length > 8) errs.push('inbox overflow ' + s.desk.inbox.length);
  // story layer: every card and scene points at things that still exist
  const d = s.desk, S = D.Story;
  for (const c of d.inbox) {
    if (c.tk && !E.co(s, c.tk)) errs.push('card ' + c.kind + ' points at a gone company ' + c.tk);
    if (c.kind === 'scan' && !c.data.tks.some(tk => E.co(s, tk))) errs.push('scan card with no live company');
    if (!c.opts.length) errs.push('card without options ' + c.kind);
    if (c.kind === 'story' || c.kind === 'chapter') {
      if (!S.SCENES[c.sid]) errs.push('story card with unknown scene ' + c.sid);
      if (!S.CAST[c.who]) errs.push('story card with unknown character ' + c.who);
      if (!c.opts.some(o => o[0] === c.def)) errs.push('story card default not among options ' + c.sid);
      if (c.opts.some(o => c.greed[o[0]] == null)) errs.push('story card option without greed ' + c.sid);
    }
  }
  if (d.scene && !d.scene.done && d.scene.tk && !E.co(s, d.scene.tk)) errs.push('scene points at a gone company ' + d.scene.tk);
  d.vows.forEach(v => { const c = E.co(s, v.tk); if (!c || !E.controlled(s, c)) errs.push('vow on a company you do not control ' + v.tk); });
  for (const k in d.rel) if (!(d.rel[k] >= -6 && d.rel[k] <= 6)) errs.push('relationship out of range ' + k + ' ' + d.rel[k]);
  if (!(d.heat >= 0 && d.heat <= 130)) errs.push('heat out of range ' + d.heat);
  if (d.ch !== S.chOf(s.t)) errs.push('chapter out of step: ' + d.ch + ' at month ' + s.t);
  // set pieces never leave the player with fewer than two real choices besides leaving (toggles for debt and payment count; exits do not)
  if (!D.isOver(s) && d.scene && !d.scene.done && ['duel', 'meeting', 'bank'].includes(d.mode)) {
    const real = D.moves(s).filter(m => !(m.a === 'walk' || m.a === 'leave'));
    if (real.length < 2) errs.push('set piece with fewer than two real choices: ' + d.mode + (d.scene.stage ? '/' + d.scene.stage : '') + ' ' + JSON.stringify(real));
    if (d.mode === 'meeting' && d.scene.stage === 'setPrice' && real.filter(m => m.a === 'prem').length < 1 && !real.some(m => m.a === 'pay')) errs.push('board meeting with no offer the player can fund');
  }
  // share prices read like real ones: at least 1.00, except a company in distress (which the screen labels)
  for (const c of s.cos) if (c.price < E.MIN_PRICE - 1e-9 && !(c.distress > 0)) errs.push('price below 1.00 on a healthy company ' + c.tk + ' ' + c.price);
  if (!((s.owed || 0) >= -EPS)) errs.push('negative owed ' + s.owed);
  { const fz = d.fuses.filter(f => f.kind === 'owedDue').reduce((a, f) => a + f.data.amt, 0); if (Math.abs(fz - (s.owed || 0)) > 1e-6) errs.push('owed ' + s.owed + ' does not match the payments due ' + fz); }
  if (D.isOver(s)) { if (!d.ending || !S.ENDINGS[d.ending.id] || d.ending.people.length !== 8 || !Array.isArray(d.ending.decisions)) errs.push('game over without a proper ending'); }
  return errs.map(e => ctx + ': ' + e);
}
function shareMap(s) { const m = { _t: s.t }; s.cos.forEach(c => { m[c.tk] = c.n; }); return m; }

// ---------- bots ----------
// A bot gets (s, moves, rand) and returns one move from `moves`. It may look at s freely.
const find = (mv, f) => mv.find(f);
const cardMove = (mv, kind, s, o) => { const d = s.desk; for (const c of d.inbox) if (c.kind === kind) { const m = find(mv, x => x.t === 'card' && x.id === c.id && x.o === o); if (m) return m; } return null; };
const adv = mv => mv.find(m => m.t === 'advance') || mv[0];

function smartDuel(s, mv, limitMult, useProbe) {
  const sc = s.desk.scene, lim = sc.est * limitMult;
  if (useProbe && sc.probes > 0 && sc.hint == null) { const m = find(mv, x => x.a === 'probe'); if (m) return m; }
  const ceiling = sc.hint ? Math.min(lim, sc.hint * 1.02) : lim;
  for (const p of [0.03, 0.06]) { const m = find(mv, x => x.a === 'raise' && x.pct === p); if (m && sc.P * (1 + p) <= ceiling) return m; }
  return find(mv, x => x.a === 'walk');
}
function smartMeeting(s, mv, rand, aggressive) {
  const sc = s.desk.scene;
  if (sc.stage === 'setPrice') return find(mv, x => x.a === 'prem' && x.v === (aggressive ? 0.3 : 0.2)) || find(mv, x => x.a === 'prem') || find(mv, x => x.a === 'leave');
  if (sc.actions > 0) {
    const order = sc.dirs.map((d, i) => ({ d, i })).filter(o => o.d.lean <= 0.9).sort((a, b) => b.d.lean - a.d.lean);
    for (const o of order) {
      if (!o.d.known) { const m = find(mv, x => x.a === 'listen' && x.dir === o.i); if (m) return m; }
      const m = find(mv, x => x.a === 'argue' && x.dir === o.i && x.arg === o.d.care); if (m) return m;
    }
  }
  return find(mv, x => x.a === 'vote');
}
function smartBank(s, mv, careful) {
  const sc = s.desk.scene;
  if (careful) { if (sc.round === 1) return find(mv, x => x.a === 'rate') || find(mv, x => x.a === 'accept'); return find(mv, x => x.a === 'accept'); }
  if (sc.round <= 2) return find(mv, x => x.a === 'more') || find(mv, x => x.a === 'accept');
  return find(mv, x => x.a === 'accept');
}
function pickCard(s, mv, prefs) {
  for (const c of s.desk.inbox) for (const o of (prefs[c.kind] || [])) {
    const r = typeof o === 'function' ? o(c, s) : o;
    for (const key of (Array.isArray(r) ? r : [r])) { const m = find(mv, x => x.t === 'card' && x.id === c.id && x.o === key); if (m) return m; }
  }
  return null;
}

// story cards: options sorted by how greedy they are (0 safe, 1 bold, 2 greedy)
const byGreed = level => c => c.opts.map(o => o[0]).sort((a, b) => level === 'low' ? c.greed[a] - c.greed[b] : level === 'high' ? c.greed[b] - c.greed[a] : Math.abs(c.greed[a] - 1) - Math.abs(c.greed[b] - 1));
const SAINT_FIRST = ['meet', 'faith', 'coop', 'own', 'record', 'amends', 'seat', 'thank', 'partner', 'bail', 'apology', 'talk', 'raise', 'quist', 'buy'];
const saintPick = c => { const ks = c.opts.map(o => o[0]); return SAINT_FIRST.filter(k => ks.includes(k)).concat(byGreed('low')(c)); };
const INFO_FIRST = ['duel', 'meet', 'raise', 'coop', 'record', 'own', 'buy', 'partner', 'talk', 'sell', 'thank', 'honour'];
const infoPick = c => { const ks = c.opts.map(o => o[0]); return INFO_FIRST.filter(k => ks.includes(k)).concat(byGreed('low')(c)); };
// idle cash is a cost: an informed player puts spare cash into the cheapest listed company by P/E (the Market tab sorts it to the top)
const deployCash = (s, mv) => { if (s.cash > 0.25 * E.nav(s) && s.cash > 3 && s.loan < 0.01) { const b = mv.filter(m => m.t === 'buy').pop(); if (b) return b; } return null; };

const BOTS = {
  idle: (s, mv) => adv(mv),
  firstOption: (s, mv) => mv.find(m => m.t === 'card' && m.o !== 'pass') || adv(mv),
  careful: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === 'duel') return smartDuel(s, mv, 1.05, true);
    if (d.mode === 'meeting') return smartMeeting(s, mv, rand, false);
    if (d.mode === 'bank') return smartBank(s, mv, true);
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, {
      tip: [c => (c.data.broker === 'marge' ? 'M' : 'pass')], scan: [c => 'a0'], knight: ['meet'], distress: ['pass'], rival: ['let'],
      bankCall: [], margin: ['repay'], review: ['hold', 'invest'], tape: ['defend', 'deploy'], staff: ['pay'], launch: ['safe'], lenders: ['inject'], buyer: ['pay'], story: [byGreed('low')], chapter: [byGreed('low')],
    });
    return m || adv(mv);
  },
  raider: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === "duel") return smartDuel(s, mv, 1.3, true);
    if (d.mode === 'meeting') return smartMeeting(s, mv, rand, true);
    if (d.mode === 'bank') return find(mv, x => x.a === 'walk') || smartBank(s, mv, true);   // informed: the forced crunch punishes borrowed money, so it stays debt-free
    if (d.mode === 'sceneEnd') return mv[0];
    const flip = c => ['invest', 'hold'];
    const m = pickCard(s, mv, {
      tip: [c => (['marge', 'ines'].includes(c.data.broker) ? 'S' : 'pass')], scan: ['a0', 'a1', 'a2'], knight: ['meet'], distress: ['meet'], rival: ['duel', 'sell', 'let'],
      bankCall: [], margin: ['repay'], review: [flip, 'hold'], tape: ['defend', 'deploy'], staff: ['pay'], launch: ['now'], lenders: ['inject'], buyer: ['pay'], story: [infoPick], chapter: [infoPick],
    });
    return m || deployCash(s, mv) || adv(mv);
  },
  // abusive: always the maximum bid, always borrows to the limit, takes every tip at the largest size
  abuseMax: (s, mv) => {
    const d = s.desk;
    if (d.mode === 'duel') return find(mv, x => x.a === 'final') || find(mv, x => x.a === 'raise' && x.pct === 0.1) || find(mv, x => x.a === 'raise' && x.pct === 0.06) || find(mv, x => x.a === 'raise') || find(mv, x => x.a === 'walk');
    if (d.mode === 'meeting') { const sc = d.scene; if (sc.stage === 'setPrice') return find(mv, x => x.a === 'prem' && x.v === 0.4) || find(mv, x => x.a === 'prem' && x.v === 0.3) || find(mv, x => x.a === 'prem') || find(mv, x => x.a === 'leave'); return find(mv, x => x.a === 'argue' && x.arg === 'price') || find(mv, x => x.a === 'vote'); }
    if (d.mode === 'bank') { const sc = d.scene; return (sc.round <= sc.maxRounds && (find(mv, x => x.a === 'more') || find(mv, x => x.a === 'loose'))) || find(mv, x => x.a === 'accept'); }
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { tip: ['L'], scan: ['a0'], knight: ['meet'], distress: ['meet'], rival: ['duel'], bankCall: ['talk'], margin: ['ride'], review: ['debt', 'cut', 'invest', 'hold'], tape: ['hold', 'deploy'], staff: ['let'], launch: ['now'], lenders: ['ignore'], buyer: ['fight'], story: [byGreed('high')], chapter: [byGreed('high')] });
    if (m) return m;
    const bk = mv.find(x => x.t === 'bank'); if (bk && s.loan < E.loanLimit(s) * 0.9) return bk;
    return adv(mv);
  },
  abuseBluff: (s, mv) => {
    const d = s.desk;
    if (d.mode === 'duel') return find(mv, x => x.a === 'bluff') || find(mv, x => x.a === 'raise' && x.pct === 0.03) || find(mv, x => x.a === 'walk');
    if (d.mode === 'meeting') { const sc = d.scene; if (sc.stage === 'setPrice') return find(mv, x => x.a === 'prem' && x.v === 0.1) || find(mv, x => x.a === 'prem') || find(mv, x => x.a === 'leave'); return find(mv, x => x.a === 'argue' && x.arg === 'threat' && x.dir === Math.min(4, sc.actions)) || find(mv, x => x.a === 'argue' && x.arg === 'threat') || find(mv, x => x.a === 'vote'); }
    if (d.mode === 'bank') return find(mv, x => x.a === 'rate') || find(mv, x => x.a === 'accept');
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { scan: ['a0'], knight: ['meet'], rival: ['duel'], tip: ['pass'], review: ['hold'], story: [byGreed('high')], chapter: [byGreed('high')] });
    return m || adv(mv);
  },
  // spams one action: buys the first company with all cash every move, then (forced) advances
  spamBuy: (s, mv) => { const d = s.desk; if (d.mode !== 'desk') return d.mode === 'sceneEnd' ? mv[0] : (mv.find(x => x.a === 'walk' || x.a === 'leave') || mv[0]); const b = mv.find(m => m.t === 'buy'); return b || adv(mv); },
  spamLast: (s, mv) => mv[mv.length - 1],
  spamBank: (s, mv) => { const d = s.desk; if (d.mode === 'bank') return find(mv, x => x.a === 'more') || find(mv, x => x.a === 'accept'); if (d.mode === 'sceneEnd') return mv[0]; const b = mv.find(m => m.t === 'bank'); const bu = mv.find(m => m.t === 'buy'); return b || bu || adv(mv); },
  tipAll: (s, mv) => {
    const d = s.desk; if (d.mode !== 'desk') return d.mode === 'sceneEnd' ? mv[0] : (mv.find(x => x.a === 'walk' || x.a === 'leave' || x.a === 'accept') || mv[0]);
    // follow every tip at the largest size, from the broker with the best record
    const m = pickCard(s, mv, { tip: ['L'], margin: ['repay'] }); return m || adv(mv);
  },
  tipBest: (s, mv) => {
    const d = s.desk; if (d.mode !== 'desk') return d.mode === 'sceneEnd' ? mv[0] : (mv.find(x => x.a === 'walk' || x.a === 'leave' || x.a === 'accept') || mv[0]);
    const m = pickCard(s, mv, { tip: [c => { const r = d.brokers[c.data.broker]; const n = r.right + r.half + r.wrong; return (n < 2 || r.right / n >= 0.55 || c.data.broker === 'marge') ? 'L' : 'pass'; }], margin: ['repay'] }); return m || adv(mv);
  },
  // strategy probes: a takeover bot that only ever flips, and one that only ever loads debt
  flipper: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === 'duel') return smartDuel(s, mv, 1.25, false);
    if (d.mode === 'meeting') return smartMeeting(s, mv, rand, true);
    if (d.mode === 'bank') return find(mv, x => x.a === 'walk');
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { scan: ['a0', 'a1', 'a2'], knight: ['meet'], distress: ['meet'], rival: ['duel', 'sell', 'let'], review: ['exit', 'hold'], margin: ['repay'], tape: ['defend'] });
    return m || adv(mv);
  },
  recapper: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === 'duel') return smartDuel(s, mv, 1.25, false);
    if (d.mode === 'meeting') return smartMeeting(s, mv, rand, true);
    if (d.mode === 'bank') return find(mv, x => x.a === 'walk');
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { scan: ['a0', 'a1', 'a2'], knight: ['meet'], distress: ['meet'], rival: ['duel', 'sell', 'let'], review: ['debt', 'hold'], lenders: ['ignore'], margin: ['ride'], tape: ['hold'] });
    return m || adv(mv);
  },
  fuzz: (s, mv, rand) => mv[Math.floor(rand() * mv.length)],
  // the story abuser: bluffs every duel, wins boards with promises and breaks every one, takes the greediest choice in every scene
  abuser: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === 'duel') return find(mv, x => x.a === 'bluff') || find(mv, x => x.a === 'final') || find(mv, x => x.a === 'raise' && x.pct === 0.1) || find(mv, x => x.a === 'raise') || find(mv, x => x.a === 'walk');
    if (d.mode === 'meeting') {
      const sc = d.scene;
      if (sc.stage === 'setPrice') return find(mv, x => x.a === 'prem' && x.v === 0.3) || find(mv, x => x.a === 'prem') || find(mv, x => x.a === 'leave');
      for (const arg of ['jobs', 'name', 'growth', 'threat']) { const m = find(mv, x => x.a === 'argue' && x.arg === arg && x.dir === (sc.actions % 5)); if (m) return m; }
      return find(mv, x => x.a === 'argue' && x.arg === 'threat') || find(mv, x => x.a === 'vote');
    }
    if (d.mode === 'bank') return smartBank(s, mv, false);
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { tip: ['L'], scan: ['a0', 'a1', 'a2'], knight: ['meet'], distress: ['meet'], rival: ['duel'], bankCall: ['talk'], margin: ['ride'], review: ['cut', 'exit', 'debt', 'hold'], tape: ['hold', 'deploy'], staff: ['let'], launch: ['now'], lenders: ['ignore'], buyer: ['fight'], story: [byGreed('high')], chapter: [byGreed('high')] });
    return m || adv(mv);
  },
  // the saint: honest duels, promises in every boardroom, keeps every one, picks the decent option in every scene
  saint: (s, mv, rand) => {
    const d = s.desk;
    if (d.mode === 'duel') return smartDuel(s, mv, 1.05, true);
    if (d.mode === 'meeting') {
      const sc = d.scene;
      if (sc.stage === 'setPrice') return find(mv, x => x.a === 'prem' && x.v === 0.3) || find(mv, x => x.a === 'prem' && x.v === 0.2) || find(mv, x => x.a === 'prem') || find(mv, x => x.a === 'leave');
      if (sc.actions > 0) {
        const order = sc.dirs.map((x, i) => ({ x, i })).filter(o => o.x.lean <= 1.2).sort((a, b) => b.x.lean - a.x.lean);
        for (const o of order) {
          if (!o.x.known) { const m = find(mv, x => x.a === 'listen' && x.dir === o.i); if (m) return m; }
          const m = find(mv, x => x.a === 'argue' && x.dir === o.i && x.arg === o.x.care); if (m) return m;
          const r = find(mv, x => x.a === 'argue' && x.dir === o.i && x.arg === 'record'); if (r) return r;
        }
      }
      return find(mv, x => x.a === 'vote');
    }
    if (d.mode === 'bank') return smartBank(s, mv, true);
    if (d.mode === 'sceneEnd') return mv[0];
    const m = pickCard(s, mv, { tip: [c => (c.data.broker === 'marge' ? 'S' : 'pass')], scan: ['a0', 'a1', 'a2'], knight: ['meet'], distress: ['pass'], rival: ['duel', 'sell', 'let'], bankCall: [], margin: ['repay'], review: ['invest', 'hold'], tape: ['defend', 'deploy'], staff: ['pay'], launch: ['safe'], lenders: ['inject'], buyer: ['pay'], story: [saintPick], chapter: [saintPick] });
    return m || adv(mv);
  },
};
// ending seekers: the saint who takes Marrick's firm when she offers it, and a bot that borrows everything and rides every margin warning
BOTS.heir = (s, mv, rand) => {
  const m = s.desk.mode === 'desk' ? pickCard(s, mv, { story: [c => (c.opts.some(o => o[0] === 'accept') ? ['accept'] : saintPick(c))], chapter: [saintPick] }) : null;
  return m || BOTS.saint(s, mv, rand);
};
BOTS.allin = (s, mv, rand) => {
  const d = s.desk;
  if (d.mode === 'bank') return find(mv, x => x.a === 'loose') || find(mv, x => x.a === 'more') || find(mv, x => x.a === 'accept');
  if (d.mode === 'duel') return find(mv, x => x.a === 'final') || find(mv, x => x.a === 'raise') || find(mv, x => x.a === 'walk');
  if (d.mode === 'meeting') return smartMeeting(s, mv, rand, true);
  if (d.mode === 'sceneEnd') return mv[0];
  const m = pickCard(s, mv, { margin: ['ride'], bankCall: ['talk'], story: [c => (c.opts.some(o => o[0] === 'press') ? ['press'] : c.opts.some(o => o[0] === 'time') ? ['time'] : byGreed('high')(c))], chapter: [c => (c.opts.some(o => o[0] === 'press') ? ['press'] : byGreed('high')(c))], scan: ['a0'], tip: ['L'], tape: ['hold', 'deploy'], review: ['debt', 'hold'], lenders: ['ignore'] });
  if (m) return m;
  const bk = mv.find(x => x.t === 'bank'); if (bk && s.loan < E.loanLimit(s) * 0.97) return bk;
  const b = mv.filter(x => x.t === 'buy').pop(); if (b && s.cash > 1) return b;
  return adv(mv);
};
const STYLES = Object.keys(BOTS);

// ---------- runner ----------
function playGame(seed, style, opts) {
  opts = opts || {};
  const s = D.newGame(seed), rand = brng(seed * 31 + STYLES.indexOf(style)), bot = BOTS[style];
  const errs = []; let acts = 0, freeActs = 0, lastT = 0, checks = 0, cloneChecks = 0;
  const maxActs = 12000, stats = { duels: 0, meetings: 0, banks: 0, cards: 0, advances: 0, overpay: [] };
  while (!D.isOver(s) && acts < maxActs) {
    let mv = D.moves(s);
    if (!mv.length) { errs.push('seed ' + seed + ' ' + style + ': softlock at t=' + s.t + ' mode=' + s.desk.mode); break; }
    let m = bot(s, mv, rand);
    if (!m) m = mv[0];
    // the harness forces time to pass if a bot spams free actions
    if (s.t === lastT && freeActs > 40) m = (s.desk.mode === 'desk' ? mv.find(x => x.t === 'advance') : mv.find(x => x.a === 'walk' || x.a === 'leave' || x.a === 'accept' || x.t === 'close')) || m;
    if (s.t !== lastT) { lastT = s.t; freeActs = 0; }
    const before = opts.cheap ? null : shareMap(s), cashBefore = s.cash, sceneBefore = s.desk.scene, mode0 = s.desk.mode;
    const clone = (!opts.cheap && acts % 37 === 0) ? JSON.parse(JSON.stringify(s)) : null;
    let r;
    try { r = D.act(s, m); } catch (e) { errs.push('seed ' + seed + ' ' + style + ': THROW ' + e.stack.split('\n').slice(0, 3).join(' | ') + ' move ' + JSON.stringify(m)); break; }
    acts++; freeActs++;
    if (m.t === 'advance') stats.advances++; if (m.t === 'card') stats.cards++;
    if (r.ok === false && !m.t.startsWith('buy') && m.t !== 'sell') { /* a legal move must not be refused */ errs.push('seed ' + seed + ' ' + style + ': legal move refused ' + JSON.stringify(m) + ' -> ' + r.msg); }
    // takeover accounting
    const sc = s.desk.scene;
    if (sc && sc.done && sc.result && sc.result.res === 'won' && mode0 !== 'sceneEnd' && sc.type !== 'bank') {
      if (Math.abs((cashBefore - s.cash) - sc.result.own) > 1e-6) errs.push('seed ' + seed + ' ' + style + ': takeover cash mismatch ' + (cashBefore - s.cash) + ' vs ' + sc.result.own);
      const c = E.co(s, sc.tk); if (!c || !E.controlled(s, c)) errs.push('seed ' + seed + ' ' + style + ': won but not in control');
      else if (before) { if (Math.abs((before[sc.tk] - c.n) - sc.result.retire) > 1e-9) errs.push('seed ' + seed + ' ' + style + ': shares retired do not match the deal debt'); before[sc.tk] = c.n; }
    }
    if (sc && sc.done && sc.type === 'duel' && sc.result && sc.result.res === 'won' && mode0 !== 'sceneEnd') { stats.overpay.push(sc.result.over); }
    if (sc && sc.done && mode0 !== 'sceneEnd') stats[sc.type === 'duel' ? 'duels' : sc.type === 'meeting' ? 'meetings' : 'banks']++;
    const e = checkInvariants(s, 'seed ' + seed + ' ' + style + ' t=' + s.t + ' act=' + acts + ' ' + JSON.stringify(m), before);
    checks++;
    if (e.length) { errs.push(...e.slice(0, 3)); break; }
    if (clone) {
      cloneChecks++;
      const c2 = clone; const m2 = JSON.parse(JSON.stringify(m)); const r2 = D.act(c2, m2);
      // clone saved before the move: replaying the move must give the identical state (save/load round trip + determinism)
      const sa = JSON.stringify(s), sb = JSON.stringify(c2);
      if (sa !== sb) { errs.push('seed ' + seed + ' ' + style + ': save/load replay diverged at act ' + acts); break; }
    }
  }
  if (!D.isOver(s) && !errs.length) errs.push('seed ' + seed + ' ' + style + ': never reached an ending in ' + acts + ' acts (t=' + s.t + ')');
  stats.kinds = Object.assign({}, s.desk.kinds); stats.ending = s.desk.ending && s.desk.ending.id;
  return { s, errs, acts, checks, cloneChecks, stats };
}

module.exports = { playGame, BOTS, STYLES, checkInvariants, shareMap, brng, D, E };
