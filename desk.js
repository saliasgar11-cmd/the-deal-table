/* The Deal Table: the layer above engine.js. Pure state in, state out. No DOM. Runs in node and the browser.
   Everything the player does goes through Desk.act(s, move). Desk.moves(s) lists every legal move, so bots can play it.
   Time only passes in Desk.advance(): it runs months until something needs the player. */
(function (root) {
  'use strict';
  const E = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./engine.js') : root.Engine;
  const { rnd, gauss, U, pick, clamp, r2, REG, SEC } = E;
  const V = (typeof require !== 'undefined' && typeof module !== 'undefined') ? (require('./voices.js'), require('./lines.js')) : root.DealVoices;
  let Story = null; // the story layer (story.js), wired up at the bottom

  // ---------- tuning (no magic numbers in the code below) ----------
  const T = {
    MAX_INBOX: 5, FORCE_GAP: 3, CARD_CHANCE: 0.5, MAX_ADVANCE: 6,
    TIP_SIZES: { S: 0.05, M: 0.12, L: 0.25 }, TIP_DELAY: [2, 3], TIP_CROWD: 0.08, TIP_FEE: 0.0,
    DUEL_ROUNDS: 6, MIN_RAISE: 0.03, FINAL_JUMP: 0.15, PROBE_COST: 0.4, PROBES: 2, PROBE_NOISE: 0.06, PROBE_LIE: 0.15,
    WORTH_BONUS: 0.08, TARGET_STAKE: 0.51,
    MEET_ACTIONS: 4, MEET_PREM: [0.1, 0.2, 0.3, 0.4], MEET_PRICE_STEP: 0.04, MEET_PRICE_MAX: 3,
    BANK_ROUNDS: 3, BANK_FEE: 0.01, BANK_COOLDOWN: 8, BANK_MIN_ROOM: 1.5,
    LAUNCH_CARD: 0.45, TARGET_EVERY: 3, MAX_COS: 68, MARGIN_WARN: 0.85, REVIEW_EVERY: 18, REVIEW_TOP: 2, VOW_MONTHS: 24, PITY_MAX: 3,
    // paying for a deal: all now, half later (the seller's board lends you the rest at a fee), or a favour from someone who trusts you
    DEFER_SHARE: 0.5, DEFER_FEE: 0.08, DEFER_MONTHS: 12, FAVOUR_SHARE: 0.4, FAVOUR_FEE: 0.12, FAVOUR_MONTHS: 24, FAVOUR_MIN_REL: 2, MISS_REP: 8, MISS_REL: 3, CLAW_DISCOUNT: 0.9,
    BANK_HALF: 0.5, MARGIN_GAP: 6, BANK_CALL_GAP: 8,
    // a rival's offer for a company you hold: sell now at a small discount, or wait for the full price with a chance the bid collapses
    OFFER_MONTHS: 2, OFFER_SELL_DISCOUNT: 0.025, OFFER_COLLAPSE_BASE: 0.10, OFFER_COLLAPSE_DOWN: 0.07, OFFER_FALLBACK: 0.95,
    OFFER_PREMIUM_HELD: [0.09, 0.17],
    OFFER_COLLAPSE_RIVAL: { 'Aurelio Kest': 0.06, 'the Lindqvist Brothers': 0.04, 'Verity Hale-Okoro': 0 },
  };
  const PAYS = ['now', 'later', 'favour'];
  const FAVOUR_KEYS = ['marrick', 'quist', 'kest', 'hale', 'lind'];
  const BROKERS = [
    { id: 'marge', short: 'Marge', name: 'Marge Dunmore', firm: 'Dunmore & Pike', pTrue: 0.72, pHalf: 0.18, big: 1, style: 'dry and exact' },
    { id: 'farrow', short: 'Nell', name: 'Nell Farrow', firm: 'The Ledger', pTrue: 0.5, pHalf: 0.25, big: 1.1, style: 'careful, and she prints what she finds' },
    { id: 'ines', short: 'Ines', name: 'Ines Okafor-Vale', firm: 'Vale Research', pTrue: 0.5, pHalf: 0.35, big: 1, style: 'hedges every sentence' },
    { id: 'anon', short: 'Unsigned', name: 'An unsigned email', firm: 'no sender', pTrue: 0.22, pHalf: 0.1, big: 2, style: 'huge claims, no name' },
  ];
  const BR = {}; BROKERS.forEach(b => { BR[b.id] = b; });
  const RIVAL = {
    'Aurelio Kest': { lo: 0.05, hi: 0.45, bluffRes: 0.25, tellNoise: 0.2, tag: 'The gambler. Wide range, hard to read.', strong: 'Kest answers before you finish speaking.', weak: 'Kest steps out to take a call. He is gone a while.', fold: 'Kest shrugs and pushes his chair back.' },
    'Verity Hale-Okoro': { lo: 0.08, hi: 0.2, bluffRes: 0.6, tellNoise: 0.3, tag: 'The accountant. Tight ceiling, rarely bluffed.', strong: 'Hale-Okoro does not look at her notes.', weak: 'Hale-Okoro checks her notes twice before she answers.', fold: 'Hale-Okoro closes her folder. "Not at that number."' },
    'the Lindqvist Brothers': { lo: 0.1, hi: 0.35, bluffRes: 0.35, tellNoise: 0.2, tag: 'Two brothers who argue. They fold to a big jump.', strong: 'The brothers agree for once. It takes them no time.', weak: 'The brothers argue in low voices before they reply.', fold: 'One brother wins the argument. They walk.' },
  };
  const RIVALS = Object.keys(RIVAL);
  const RNAME = { 'Aurelio Kest': 'Kest', 'Verity Hale-Okoro': 'Hale-Okoro', 'the Lindqvist Brothers': 'The Lindqvist side' };   // singular, so one set of lines reads right for all three
  const RKEY = { 'Aurelio Kest': 'kest', 'Verity Hale-Okoro': 'hale', 'the Lindqvist Brothers': 'lind' };
  const DIRNAMES = ['Hesper Voss', 'Tobias Arkwright', 'Lena Ostrander', 'Dev Kamath-Reyes', 'Imogen Falk', 'Bram Tolliver', 'Sunita Wray', 'Oskar Lindgate', 'Maribel Quist', 'Anselm Duffy', 'Corin Ashby', 'Yusra Penhale', 'Gideon Marsh-Lowe', 'Petra Sundquist', 'Wilf Rudd'];
  const ROLES = [
    { role: 'Chair', cares: ['name', 'safety'] }, { role: 'Founder', cares: ['name', 'jobs'] },
    { role: 'Pension trustee', cares: ['price', 'safety'] }, { role: 'Labour rep', cares: ['jobs'] },
    { role: 'Activist fund', cares: ['price', 'cash'] }, { role: 'Finance chief', cares: ['safety', 'growth'] },
    { role: 'Growth investor', cares: ['growth', 'price'] },
  ];
  const ARGS = {
    price: { label: 'Raise the offer 4%', note: 'Costs cash. Wins price and cash minds.' },
    jobs: { label: 'Promise no layoffs for two years', note: 'A vow: cutting costs there will cost you.' },
    name: { label: 'Keep the name and head office', note: 'A vow: selling it will cost you.' },
    growth: { label: 'Commit growth capital', note: 'A vow: invest within a year or lose standing.' },
    safety: { label: 'Cap the deal debt at half', note: 'Uses more of your cash.' },
    cash: { label: 'Promise a fat dividend', note: 'Payout set to 80%.' },
    threat: { label: 'Hint at a hostile bid', note: 'Moves the greedy. Insults the proud.' },
    record: { label: 'Point to your record', note: 'Worth more as your reputation grows.' },
  };
  const ARGKEYS = Object.keys(ARGS);

  // ---------- small helpers ----------
  const D = s => s.desk;
  const r3 = x => Math.round(x * 1000) / 1000;
  const money = x => { const a = Math.abs(x), g = x < 0 ? '-' : ''; return a >= 1000 ? g + '$' + (a / 1000).toFixed(2) + 'B' : a >= 1 ? g + '$' + a.toFixed(a >= 100 ? 0 : 1) + 'M' : g + '$' + Math.round(a * 1000) + 'K'; };
  // money with a chosen number of decimals, and a set of amounts shown with just enough digits that different amounts never read the same
  const moneyD = (x, d) => { const a = Math.abs(x), g = x < 0 ? '-' : ''; return a >= 1000 ? g + '$' + (a / 1000).toFixed(d) + 'B' : a >= 1 ? g + '$' + a.toFixed(d) + 'M' : g + '$' + (a * 1000).toFixed(Math.max(0, d - 2)) + 'K'; };
  function moneySet(xs) {
    for (let d = 2; d <= 9; d++) { const out = xs.map(x => moneyD(x, d)); let clash = false; for (let i = 0; i < xs.length && !clash; i++) for (let j = i + 1; j < xs.length; j++) if (xs[i] !== xs[j] && out[i] === out[j]) clash = true; if (!clash) return out; }
    return xs.map(x => moneyD(x, 9));
  }
  function note(s, kind, text) { const d = D(s); d.log.push({ t: s.t, k: kind, text: text }); d.logN++; if (d.log.length > 80) d.log.shift(); }
  function heat(s) { const n = E.nav(s), ex = s.navHist[0] * Math.exp(0.021 * s.t); return clamp(Math.log(Math.max(n, 0.1) / ex), -1, 1); }
  function loanRoom(s) { return Math.max(0, E.loanLimit(s) - s.loan); }
  function fairPS(s, c) { return E.fairEquity(s, c) / c.n; }
  function activeTk(s) { const d = D(s), out = {}; d.inbox.forEach(c => { if (c.tk) out[c.tk] = 1; }); if (d.scene && d.scene.tk) out[d.scene.tk] = 1; d.fuses.forEach(f => { if (f.kind === 'offerPay') out[f.tk] = 1; }); return out; }
  // a rival's offer you chose to wait for: the company is spoken for until it pays or collapses
  function pendingOffer(s, tk) { return D(s).fuses.find(f => f.kind === 'offerPay' && f.tk === tk) || null; }

  // the trusted friend who could stand behind you, if any (the most trusting of the people who deal in money)
  function favourBacker(s) {
    const r = D(s).rel; let best = null;
    FAVOUR_KEYS.forEach(k => { if (r[k] >= T.FAVOUR_MIN_REL && (best == null || r[k] > r[best])) best = k; });
    return best;
  }
  const payAvailable = (s, pay) => pay === 'now' || pay === 'later' || (pay === 'favour' && favourBacker(s) != null);
  const upFrac = pay => pay === 'later' ? 1 - T.DEFER_SHARE : pay === 'favour' ? 1 - T.FAVOUR_SHARE : 1;
  // pay: 'now' (all cash at closing), 'later' (half now, half plus a fee in a year), 'favour' (a backer covers 40%, repaid with a fee in two years)
  function financing(s, c, px, mode, pay) {
    const mf = mode === 'none' ? 0 : mode === 'half' ? 0.5 : 1;
    const needOld = Math.max(0, c.n * T.TARGET_STAKE - E.shares(s, c.tk));
    const debt = mf * Math.min(E.dealDebtCapacity(s, c), needOld * px * (1 - E.MIN_EQUITY));
    const tm = E.takeoverTerms(s, c, px, T.TARGET_STAKE, debt), uf = upFrac(pay || 'now');
    return { need: tm.q, retire: tm.retire, cost: tm.own + tm.debt, debt: tm.debt, own: tm.own * uf, full: tm.own, owed: tm.own * (1 - uf) };
  }
  function maxPx(s, c, mode, pay) {
    let lo = 0, hi = Math.max(c.price, 0.01) * 6;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (financing(s, c, m, mode, pay).own <= s.cash) lo = m; else hi = m; }
    return lo;
  }
  function maxPxAny(s, c, mode) { return Math.max.apply(null, PAYS.filter(p => payAvailable(s, p)).map(p => maxPx(s, c, mode, p))); }
  // every (premium, payment) pair the player can fund right now at a company
  function fundCombos(s, c, mode, limit) {
    const base = c.undist > 0 ? c.undist : c.price, out = [];
    for (const p of PAYS) { if (!payAvailable(s, p)) continue; for (const v of T.MEET_PREM) { if (financing(s, c, base * (1 + v), mode || 'max', p).own <= s.cash + 1e-9) { out.push({ v: v, pay: p }); if (limit && out.length >= limit) return out; } } }
    return out;
  }
  // a payment that is deferred or backed: the money is owed, counts against net worth, and falls due on a fuse
  function settleOwed(s, tk, owed, pay) {
    if (!(owed > 1e-9)) return null;
    const bk = pay === 'favour' ? favourBacker(s) : null;
    const amt = owed * (1 + (pay === 'favour' ? T.FAVOUR_FEE : T.DEFER_FEE)), months = pay === 'favour' ? T.FAVOUR_MONTHS : T.DEFER_MONTHS;
    s.owed = (s.owed || 0) + amt; fuse(s, s.t + months, 'owedDue', tk, { amt: amt, pay: pay, who: bk });
    if (bk) Story.rel(s, bk, -1);
    return { amt: amt, due: s.t + months, who: bk, pay: pay };
  }
  // take the company when part of the price is owed: borrow the deferred part from the books for the call, so the engine sees full cash
  function takeoverPaid(s, sc, px, f) {
    const owe = f.owed, c0 = s.cash; s.cash += owe;
    const r = E.takeover(s, sc.tk, px, T.TARGET_STAKE, f.debt);
    if (!r.ok) { s.cash = c0; return r; }
    r.full = r.own; r.own = r.own - owe; r.owed = owe; r.pay = sc.pay || 'now';
    r.debtNote = settleOwed(s, sc.tk, owe, sc.pay);
    const bp = s.pos[sc.tk]; if (bp && bp.ctl && bp.ctl.t === s.t && bp.ctl.how === 'takeover') bp.ctl.how = sc.type === 'duel' ? 'duel' : 'board';   // say which set piece won it
    return r;
  }
  function blocked(s, c) {
    if (!c || E.controlled(s, c)) return 'You already control it.';
    { const po = pendingOffer(s, c.tk); if (po) return po.data.rival + ' has an offer pending on it. It pays or collapses in ' + Math.max(1, po.due - s.t) + ' months.'; }
    if (D(s).barred > s.t) return 'You are barred from takeovers for ' + (D(s).barred - s.t) + ' more months.';
    if (c.bidCool > s.t) return 'The board will not hear you for ' + (c.bidCool - s.t) + ' months.';
    if (E.sectorShare(s, c.sec, c.tk) > E.ANTITRUST_SHARE) return 'The regulator would block it: too much of ' + SEC[c.sec].name + '.';
    if (E.shares(s, c.tk) >= c.n * T.TARGET_STAKE) return 'You already hold that much.';
    return null;
  }
  // a board meeting that cannot start: blocked, or the cash cannot fund two different offers even with deferred payment or a favour
  function meetBlock(s, c) {
    const b = blocked(s, c); if (b) return b;
    if (fundCombos(s, c, 'max', 2).length < 2) return 'You cannot fund an offer the board would take seriously.';
    return null;
  }
  function reachable(s, c, prem) {
    if (blocked(s, c)) return false;
    return maxPx(s, c, 'max') >= c.price * (1 + (prem == null ? 0.15 : prem));
  }

  // ---------- new game ----------
  function newGame(seed) {
    const s = E.newGame(seed);
    s.deskMode = true;
    s.desk = {
      mode: 'desk', inbox: [], scene: null, nextId: 1, log: [], logN: 0, fuses: [], vows: [], lastCardT: 0, hw: s.cash,
      brokers: {}, rivals: {}, bankBlock: 0, lastReview: {}, lastBank: -99, tape: s.reg,
      streak: 0, stats: { duelsWon: 0, duelsLost: 0, meetWon: 0, meetLost: 0, tipsRight: 0, tipsHalf: 0, tipsWrong: 0, bankDeals: 0, bluffsWon: 0, bluffsLost: 0, expired: 0, vowsBroken: 0 },
      seen: { duel: 0, meeting: 0, bank: 0 }, tut: 0, cardsMade: 0,
    };
    Story.init(s);
    BROKERS.forEach(b => { D(s).brokers[b.id] = { right: 0, half: 0, wrong: 0, follows: 0 }; });
    RIVALS.forEach(r => { D(s).rivals[r] = { wary: 0, met: 0, beaten: 0, lost: 0 }; });
    s.news.length = 0;
    note(s, 'info', 'You open a small fund with $20.0M. Ten years. Reach $150M.');
    addCard(s, makeTip(s, { broker: 'marge', truth: 'true', first: true }));
    Story.ensure(s);
    return s;
  }

  // ---------- cards ----------
  function addCard(s, card, front) {
    if (!card) return null;
    const d = D(s); card.id = d.nextId++; card.born = s.t; if (front) d.inbox.unshift(card); else d.inbox.push(card); d.lastCardT = s.t; d.cardsMade++;
    d.kinds[card.kind] = (d.kinds[card.kind] || 0) + 1;
    if (!card.coach) { const c = Story.coach(s, card.kind === 'bankCall' ? 'bank' : card.kind); if (c) card.coach = c; }
    if (['story', 'chapter', 'tip', 'scan', 'knight', 'distress', 'rival', 'bankCall', 'tape'].includes(card.kind)) Story.noteDecision(s);
    if (card.kind === 'scan' || card.kind === 'knight' || card.kind === 'distress' || (card.kind === 'tip' && card.data && card.data.truth !== 'false' && s.cash >= 0.3)) Story.noteFairOpening(s);
    return card;
  }
  function fuse(s, due, kind, tk, data) { D(s).fuses.push({ due: due, kind: kind, tk: tk, data: data || {} }); }

  function pickTipTarget(s, avoid) {
    const taken = activeTk(s);
    let pool = s.cos.filter(c => !c.story && !E.controlled(s, c) && !taken[c.tk] && !c.distress && E.mcap(c) > 15 && E.mcap(c) < 1500 && !s.bids.some(b => b.tk === c.tk));
    const fresh = pool.filter(c => !(D(s).tipped || {})[c.tk]); if (fresh.length) pool = fresh;     // a different company each time while there is one
    return pool.length ? pick(s, pool) : null;
  }
  function makeTip(s, o) {
    o = o || {}; const d = D(s);
    const c = pickTipTarget(s); if (!c) return null;
    const bid = o.broker || pick(s, BROKERS.map(b => b.id)), b = BR[bid], rec = d.brokers[bid];
    d.tipped = d.tipped || {}; d.tipped[c.tk] = (d.tipped[c.tk] || 0) + 1;
    const claim = r2((o.first ? U(s, 0.16, 0.20) : U(s, 0.10, 0.20)) * b.big);
    const hot = heat(s);
    let pT = clamp(b.pTrue + (bid === 'farrow' ? 0.04 * d.rel.farrow : 0) - 0.01 * rec.follows - 0.1 * Math.max(0, hot) + 0.07 * Math.max(0, -hot) + 0.08 * Math.min(d.streak, T.PITY_MAX) + (o.pity ? 0.18 : 0), 0.1, 0.9);
    const x = rnd(s);
    const truth = o.truth || (x < pT ? 'true' : x < pT + b.pHalf ? 'half' : 'false');
    const days = T.TIP_DELAY[0] + Math.floor(rnd(s) * (T.TIP_DELAY[1] - T.TIP_DELAY[0] + 1));
    const card = {
      kind: 'tip', tk: c.tk, from: b.name, title: 'A tip on ' + c.name, due: s.t + 2,
      text: b.name + ' of ' + b.firm + ' (' + b.style + '): "' + c.name + ' (' + c.tk + ') is about to move. I hear ' + Math.round(claim * 100) + '% inside ' + days + ' months. Your call how much you trust me."',
      data: { broker: bid, claim: claim, truth: truth, px0: c.price, delay: days, bought: 0, first: !!o.first, tipId: 't' + s.t + '_' + c.tk + '_' + D(s).nextId },
      opts: ['S', 'M', 'L'].map(k => [k, { S: 'Small', M: 'Medium', L: 'Large' }[k] + ': ' + Math.round(T.TIP_SIZES[k] * 100) + '% of net worth|Costs about ' + money(T.TIP_SIZES[k] * Math.max(E.nav(s), 0)) + '. If the broker is right it gains about ' + Math.round(claim * 100) + '%. If wrong it loses 3 to 8%.']).concat([['pass', 'Pass|Costs nothing. You miss the move if it is real.']]),
    };
    fuse(s, s.t + days, 'tipPay', c.tk, { tip: JSON.parse(JSON.stringify(card.data)), name: c.name });
    return card;
  }

  function buyAmount(s, tk, amt) {
    const c = E.co(s, tk); if (!c) return 0;
    if (pendingOffer(s, tk)) return 0;   // buying into an offer you are waiting on would be free money
    amt = Math.min(amt, s.cash * 0.98);
    const have = E.shares(s, tk);
    let q = amt / (c.price * 1.01);
    q = Math.min(q, Math.max(0, (E.MONTH_LIQUIDITY - c.traded) * c.n * 0.98), Math.max(0, c.n * (E.MANDATORY_BID_AT - 0.01) - have));
    for (let i = 0; i < 60 && q > 1e-6; i++) {
      const before = s.cash, r = E.buy(s, tk, q);
      if (r.ok) return before - s.cash;
      q *= 0.93;
    }
    return 0;
  }
  function sellFrac(s, tk, frac) {
    const c = E.co(s, tk), p = s.pos[tk]; if (!c || !p) return 0;
    let q = Math.min(p.sh * frac, Math.max(0, (E.MONTH_LIQUIDITY - c.traded) * c.n * 0.98));
    for (let i = 0; i < 40 && q > 1e-6; i++) { const before = s.cash, r = E.sell(s, tk, q); if (r.ok) return s.cash - before; q *= 0.9; }
    return 0;
  }

  function makeScan(s) {
    const taken = activeTk(s);
    const pool = s.cos.filter(c => !c.story && !taken[c.tk] && reachable(s, c, 0.2) && !c.distress);
    if (pool.length < 2) return null;
    const picks = []; while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rnd(s) * pool.length), 1)[0]);
    const opts = picks.map((c, i) => ['a' + i, c.name + ' (' + SEC[c.sec].name + ', ' + money(E.mcap(c)) + ', board ' + E.boardStance(s, c).toLowerCase() + ')']);
    opts.forEach(o => { o[1] += '|Opens a board meeting. You pay nothing until you name a price.'; });
    opts.push(['pass', 'Not now|Costs nothing. The shortlist lapses.']);
    return { kind: 'scan', title: 'Your analyst has a shortlist', from: 'Priya at the research desk', due: s.t + 3, text: V.pick(s, 'priya.scan'), data: { tks: picks.map(c => c.tk) }, opts: opts };
  }
  function makeKnight(s) {
    const taken = activeTk(s);
    const pool = s.cos.filter(c => !c.story && !taken[c.tk] && reachable(s, c, 0.15) && E.mcap(c) < 400);
    if (!pool.length) return null;
    const c = pick(s, pool), r = pick(s, RIVALS);
    return { kind: 'knight', tk: c.tk, title: 'A founder asks for help', from: 'Founder of ' + c.name, due: s.t + 3,
      text: V.pick(s, 'knight.text', { co: c.name, rival: r }),
      data: { rival: r }, opts: [['meet', 'Meet the board (friendly room)|Opens a board meeting. The founder is on your side. No cost until you name a price.'], ['pass', 'Decline|Costs nothing now. ' + r + ' will most likely take the company.']] };
  }
  function makeDistress(s) {
    const taken = activeTk(s);
    const pool = s.cos.filter(c => !c.story && !taken[c.tk] && c.distress > 0 && reachable(s, c, 0.05));
    if (!pool.length) return null;
    const c = pick(s, pool);
    return { kind: 'distress', tk: c.tk, title: c.name + ' is in trouble', from: 'The restructuring desk', due: s.t + 2,
      text: c.name + ' cannot cover its interest and its lenders want out. The board will hear a bid at a small premium. It carries ' + money(c.debt) + ' of debt, so read it closely.',
      data: {}, opts: [['meet', 'Meet the board|Opens a board meeting. It carries ' + money(c.debt) + ' of debt: read it before you bid.'], ['pass', 'Pass|Costs nothing. Somebody else may pick it up.']] };
  }
  function makeRival(s) {
    const d = D(s), taken = activeTk(s);
    const r = pick(s, RIVALS);
    const held = Object.keys(s.pos).map(tk => E.co(s, tk)).filter(c => c && !E.controlled(s, c) && !taken[c.tk] && !s.bids.some(b => b.tk === c.tk) && s.pos[c.tk].sh / c.n >= 0.01);
    let c = null, mine = false;
    if (held.length && rnd(s) < 0.5) { c = pick(s, held); mine = true; }
    else { const pool = s.cos.filter(x => !x.story && !taken[x.tk] && reachable(s, x, 0.2) && !x.distress); if (pool.length) c = pick(s, pool); }
    if (!c) return null;
    if (blocked(s, c) && !mine) return null;
    return buildRivalCard(s, c, r, r2(c.price * (1 + (mine ? U(s, T.OFFER_PREMIUM_HELD[0], T.OFFER_PREMIUM_HELD[1]) : U(s, 0.05, 0.12)))), mine);   // a rival pays a little more for a block you hold: the offer now carries a cost (a discount or a risk), so it carries a larger premium
  }
  function buildRivalCard(s, c, r, px, mine) {
    c.undist = c.undist > 0 ? c.undist : c.price;
    c.price = r2(px * 0.96);
    const bt = Story.getMod(s, 'bankTight'), ra = Story.getMod(s, 'rivalAggro');
    const modLine = bt ? ' Tight credit (' + bt.src.replace(/_/g, ' ') + ') makes debt financing harder.' : (ra && ra.v > 0 ? ' Rivals are pressing harder across the street.' : '');
    const card = { kind: 'rival', tk: c.tk, title: r + ' is making a move', from: r, due: s.t + 2,
      text: r + ' has tabled ' + px.toFixed(2) + ' a share for ' + c.name + (mine ? ', where you hold shares' : '') + '. A note comes with it: "' + pick(s, ['My number is on the table. Yours had better be higher.', 'You are welcome to watch.', 'I hear you like small ones. So do I.', 'Bring a bigger cheque.']) + '"' + modLine,
      data: { rival: r, px: px, mine: mine, under: c.undist }, opts: [] };
    if (mine) card.def = 'wait';
    rivalOpts(s, card, c);
    return card;
  }
  // What each button on a rival's offer for a company you hold will really pay, from the shares you hold right now.
  // sell: certain cash now for the whole stake, a small discount to the offer. wait: the full offer in OFFER_MONTHS, unless the bid collapses.
  function offerFigures(s, card) {
    const c = E.co(s, card.tk), sh = E.shares(s, card.tk), px = card.data.px, p = offerOdds(s, card.data.rival), fall = r2(Math.max(0.01, (card.data.under > 0 ? card.data.under : (E.co(s, card.tk) || { price: 1 }).price) * T.OFFER_FALLBACK));
    return { c: c, sh: sh, px: px, p: p, sell: sh * px * (1 - T.OFFER_SELL_DISCOUNT), wait: sh * px, fall: fall, fallValue: sh * fall, months: T.OFFER_MONTHS };
  }
  function offerOdds(s, rv) { return r3(clamp(T.OFFER_COLLAPSE_BASE + (REG[s.reg].down ? T.OFFER_COLLAPSE_DOWN : 0) + (T.OFFER_COLLAPSE_RIVAL[rv] || 0), 0, 0.9)); }
  function rivalOpts(s, card, c) {
    const px = card.data.px, rv = card.data.rival, opts = [];
    if (!blocked(s, c) && maxPxAny(s, c, 'max') >= px * E.clamp(1 + T.MIN_RAISE, 1, 2)) opts.push(['duel', 'Contest: beat ' + px.toFixed(2) + ' a share|Free to walk away until you win. Winning means paying above the price and taking on the company\'s debt risk.']);
    if (card.data.mine) {
      const f = offerFigures(s, card), why = f.p > 0.15 ? ' The risk is higher in a downturn or when ' + (RNAME[rv] || rv) + ' is bidding.' : '', m = moneySet([f.sell, f.wait, f.fallValue]);
      opts.push(['sell', 'Sell now: ' + m[0] + ' today|Certain. Your whole stake (' + E.fmtSh(f.sh) + ' shares) at ' + (px * (1 - T.OFFER_SELL_DISCOUNT)).toFixed(2) + ' a share, ' + Math.round(T.OFFER_SELL_DISCOUNT * 100 * 10) / 10 + '% under the offer, fee included.']);
      opts.push(['wait', 'Wait: ' + m[1] + ' in ' + f.months + ' months. ' + Math.round(f.p * 100) + '% risk|If the bid collapses the shares fall back to about ' + m[2] + '. The offer is ' + px.toFixed(2) + ' a share.' + why + ' Ignoring this card means waiting.']);
    } else opts.push(['let', 'Let it go|Costs nothing. ' + rv + ' gets the company.']);
    card.opts = opts;
  }
  // keep the numbers on the buttons equal to what they would pay now (your shares may have changed since the card arrived)
  function refreshOffers(s) { D(s).inbox.forEach(card => { if (card.kind === 'rival' && card.data && card.data.mine && card.data.under != null) { const c = E.co(s, card.tk); if (c) rivalOpts(s, card, c); } }); }
  // an offer you waited for comes due: it pays in full, or the bid collapses
  function settleOffer(s, f, c) {
    const d = f.data, p = s.pos[c.tk], sh = p ? p.sh : 0, collapse = rnd(s) < d.p;
    if (collapse) {
      c.undist = 0; c.price = r2(Math.max(0.01, d.under * T.OFFER_FALLBACK));
      const mm = moneySet([sh * c.price, sh * d.px]), msg = d.rival + '\'s bid for ' + c.name + ' collapses. ' + (sh > 0 ? 'You still hold your shares, now worth ' + mm[0] + ' at ' + c.price.toFixed(2) + ' (the offer was ' + mm[1] + ').' : 'You no longer hold any shares.');
      E.news(s, 'bad', msg); note(s, 'bad', msg); return;
    }
    const got = sh * d.px, cost = p ? p.cost : 0;
    if (p) { s.cash += got; p.cost = 0; E.trackSale(p, cost, got); }
    const msg = d.rival + ' closes the deal for ' + c.name + ' at ' + d.px.toFixed(2) + ' a share.' + (sh > 0 ? ' You are paid ' + money(got) + ' for your shares, ' + (got >= cost ? money(got - cost) + ' above' : money(cost - got) + ' below') + ' what you paid' + (cost > 0 ? ' (' + (got >= cost ? '+' : '-') + Math.abs(Math.round((got / cost - 1) * 100)) + '%).' : '.') : '');
    E.removeCompany(s, c); E.news(s, 'deal', msg); note(s, got >= cost ? 'good' : 'info', msg);
  }
  function makeBank(s) {
    const d = D(s);
    if (loanRoom(s) < T.BANK_MIN_ROOM || d.bankBlock > s.t || s.t - d.lastBank < T.BANK_COOLDOWN || s.t - (d.lastBankCall == null ? -99 : d.lastBankCall) < T.BANK_CALL_GAP) return null;
    d.lastBankCall = s.t;
    return { kind: 'bankCall', title: 'Quist is on the line', from: 'Teodor Quist', due: s.t + 3,
      text: V.pick(s, D(s).mem.calls ? 'quist.call.margin' : D(s).rel.quist >= 2 ? 'quist.call.trust' : 'quist.call.plain', { room: money(loanRoom(s)) }), data: {},
      opts: [['talk', 'Negotiate the terms|Opens talks. Nothing is signed until you sign, and you can walk away free.'], ['pass', 'Not now|Costs nothing. The offer goes away for a while.']] };
  }
  function makeMargin(s) {
    const lim = E.loanLimit(s);
    return { kind: 'margin', title: 'Margin warning', from: 'Teodor Quist', due: s.t + 1,
      text: V.pick(s, 'quist.warn', { loan: money(s.loan), pct: Math.round(s.loan / Math.max(lim, 0.01) * 100) + '%', trig: Math.round((s.trigger || 1.3) * 100) + '%' }),
      data: {}, opts: [['repay', 'Repay half the loan now|Costs about ' + money(Math.min(s.loan / 2, s.cash)) + ' of cash. Cuts the risk of a forced sale.'], ['sell', 'Sell down your biggest listed holding|Sells half of it at market and repays with the proceeds. Locks in any loss.'], ['ride', 'Ride it out|Free now. Past ' + Math.round((s.trigger || 1.3) * 100) + '% the bank sells your shares at a 7% discount.']] };
  }
  function makeReview(s, c) {
    const rate = s.t - (D(s).lastReview[c.tk] || 0);
    const e = E.metrics(s, c);
    return { kind: 'review', tk: c.tk, title: 'Review: ' + c.name, from: 'The ' + c.name + ' board', due: s.t + 3,
      text: V.pick(s, 'review.text', { co: c.name, sec: SEC[c.sec].name, margin: (c.margin * 100).toFixed(1) + '%', debt: money(c.debt), cash: money(c.cash) }),
      data: {}, opts: [['cut', 'Cut costs: margin up, staff may walk|Costs ' + money(0.04 * c.rev) + ' now. Margin +1.5 to 3 points, growth slows. Breaks a jobs promise if you made one.'], ['invest', 'Invest: costs now, growth later|Costs ' + money(0.08 * c.rev) + '. Growth +3 points for about three years. A launch gamble comes in nine months.'], ['sell', 'Sell a division: raises cash, lowers debt|Loses a quarter of revenue. A buyer may sue later.'],
        ['debt', 'Load debt and pay yourself a dividend|You collect cash now. Risky if the market turns: lenders will check in nine months.'], ['exit', 'Sell the whole company|Cash now at a buyer\'s price. Breaks a name or jobs promise if you made one.'], ['hold', 'Leave it alone|Free. Nothing changes.']] };
  }
  function makeTape(s, dir) {
    const down = dir === 'down';
    return { kind: 'tape', title: down ? 'Your desk says the tape has turned' : 'Your desk says the tape is turning up', from: 'The trading desk', due: s.t + 2,
      text: V.pick(s, down ? 'tape.down' : 'tape.up'),
      data: { dir: dir }, opts: down ? [['defend', 'Cut listed holdings by a quarter and repay the loan|Sells 25% of every listed stake and repays debt with it. You give up some upside.'], ['hedge', 'Repay half the loan|Costs ' + money(Math.min(s.loan / 2, s.cash)) + ' of cash. Halves your forced-sale risk.'], ['hold', 'Hold the line|Free. You are exposed if prices fall.']] : [['deploy', 'Put a third of your cash into the cheapest names|Costs ' + money(s.cash / 3) + '. Buys three cheap listed names. They may keep falling for a while.'], ['hold', 'Hold|Free. You may miss the move.']] };
  }

  const KIND_ORDER = ['tip', 'scan', 'knight', 'distress', 'rival', 'bankCall'];

  function generate(s) {
    const d = D(s); if (d.inbox.length >= T.MAX_INBOX) return;
    const gap = s.t - d.lastCardT, hot = heat(s);
    const mustDecide = Story.needsDecision(s), mustOpen = Story.needsPityOpening(s);
    if (!(gap >= T.FORCE_GAP || mustDecide || mustOpen || rnd(s) < T.CARD_CHANCE)) return;
    if (mustOpen && !d.inbox.some(c => c.kind === 'scan' || c.kind === 'tip')) {
      const fair = makeScan(s) || (s.cash >= 0.3 ? makeTip(s, { pity: true }) : null);
      if (fair) { addCard(s, fair); return; }
    }
    const pend = k => d.inbox.some(c => c.kind === k);
    const noCtrl = !s.cos.some(c => E.controlled(s, c));
    const w = {
      tip: pend('tip') ? 0 : 0.45,
      scan: pend('scan') ? 0 : (noCtrl ? 2.4 : 1.8) * (s.cash > 4 ? 1 : 0.3),
      knight: pend('knight') ? 0 : 1.1 * (1 + Math.max(0, -hot)),
      distress: pend('distress') ? 0 : 0.9,
      rival: pend('rival') ? 0 : (1.5 + 1.5 * Math.max(0, hot)) * clamp(1 + ((Story.getMod(s, 'rivalAggro') || {}).v || 0), 0.5, 1.8),
      bankCall: pend('bankCall') ? 0 : 0.6,
    };
    let tot = 0; KIND_ORDER.forEach(k => { tot += w[k]; });
    for (let tries = 0; tries < 4 && tot > 0; tries++) {
      let x = rnd(s) * tot, kind = KIND_ORDER[0];
      for (const k of KIND_ORDER) { if (x < w[k]) { kind = k; break; } x -= w[k]; }
      const card = kind === 'tip' ? makeTip(s) : kind === 'scan' ? makeScan(s) : kind === 'knight' ? makeKnight(s) : kind === 'distress' ? makeDistress(s) : kind === 'rival' ? makeRival(s) : makeBank(s);
      if (card) { addCard(s, card); return; }
      tot -= w[kind]; w[kind] = 0;
    }
    // never leave the desk empty for long: fall back to a tip, which can almost always be made
    if ((gap >= T.FORCE_GAP || mustDecide) && !d.inbox.length) addCard(s, makeScan(s) || makeTip(s, mustOpen ? { pity: true } : {}));
  }

  function cardCan(s, card, o) {
    const k = card.kind;
    if (k === 'tip' && o !== 'pass') return s.cash < 0.3 ? 'Not enough cash.' : (E.co(s, card.tk) ? null : 'Gone.');
    if (k === 'scan' && o !== 'pass') { const c = E.co(s, card.data.tks[+o.slice(1)]); return !c ? 'No longer available.' : meetBlock(s, c); }
    if ((k === 'knight' || k === 'distress') && o === 'meet') { const c = E.co(s, card.tk); return !c ? 'No longer available.' : meetBlock(s, c); }
    if (k === 'rival' && o === 'duel') { const c = E.co(s, card.tk); return c && !blocked(s, c) && maxPxAny(s, c, 'max') >= card.data.px * (1 + T.MIN_RAISE) ? null : 'You cannot afford to top it.'; }
    if (k === 'rival' && (o === 'sell' || o === 'wait')) return E.shares(s, card.tk) > 0 ? null : 'You hold none.';
    if (k === 'bankCall' && o === 'talk') return loanRoom(s) >= 0.5 && s.deskBankOk !== false ? null : 'The bank has no room to lend.';
    if (k === 'margin' && o === 'repay') return s.loan > 0 && s.cash > 0.01 ? null : 'No loan or no cash.';
    if (k === 'margin' && o === 'sell') return biggestListed(s) ? null : 'Nothing to sell.';
    if (k === 'review') {
      const c = E.co(s, card.tk); if (!c || !E.controlled(s, c)) return 'You no longer control it.';
      if (o === 'cut' && s.t - c.restructT < 24) return 'Restructured recently.';
      if (o === 'invest' && s.t - c.investT < 12) return 'Still absorbing the last programme.';
      if (o === 'debt' && E.dealDebtCapacity(s, c) < 1) return 'Lenders will add no debt here.';
    }
    if (k === 'tape' && o === 'deploy') return s.cash > 1 ? null : 'No cash to deploy.';
    if (k === 'story' || k === 'chapter') return Story.can(s, card, o);
    return null;
  }
  function biggestListed(s) {
    let best = null;
    for (const tk in s.pos) { const c = E.co(s, tk); if (!c || E.controlled(s, c)) continue; const v = s.pos[tk].sh * c.price; if (!best || v > best.v) best = { c: c, v: v }; }
    return best ? best.c : null;
  }
  function vowActive(s, tk, kind) { return D(s).vows.some(v => v.tk === tk && v.kind === kind && v.until > s.t); }
  function breakVow(s, c, kind, cost) {
    s.rep = clamp(s.rep - cost, 0, 100); D(s).stats.vowsBroken++; D(s).vows = D(s).vows.filter(v => !(v.tk === c.tk && v.kind === kind));
    note(s, 'bad', 'You break your word at ' + c.name + ' (' + kind + '). Reputation falls ' + cost + '.'); Story.onVowBroken(s, c, kind);
  }
  function vowBreakOnSale(s, c) { if (vowActive(s, c.tk, 'name')) breakVow(s, c, 'name', 4); if (vowActive(s, c.tk, 'jobs')) breakVow(s, c, 'jobs', 4); }
  function cutCosts(s, c) {
    if (vowActive(s, c.tk, 'jobs')) breakVow(s, c, 'jobs', 8);
    const r = E.restructure(s, c.tk); if (!r.ok) return r;
    Story.onCut(s, c); if (rnd(s) < 0.6) fuse(s, s.t + 6, 'staff', c.tk, {}); return r;
  }
  function sellCompany(s, c) {
    vowBreakOnSale(s, c);
    const r = E.seekBuyer(s, c.tk); if (!r.ok) return r;
    const px = c.quote.px, got = E.shares(s, c.tk) * px; E.acceptBuyer(s, c.tk); return { ok: true, msg: V.pick(s, 'res.sold', { px: px.toFixed(2), amt: money(got), co: c.name }), good: true };
  }

  function approachBlock(s, tk) {
    const c = E.co(s, tk); if (!c) return 'No such company.';
    if (D(s).inbox.some(x => x.tk === tk && x.kind !== 'tip')) return 'There is already a card on that company.';
    const bl = blocked(s, c); if (bl) return bl;
    const base = c.undist > 0 ? c.undist : c.price;
    if (fundCombos(s, c, 'max', 2).length < 2) return 'You cannot fund an offer the board would take seriously, even paying part later. A ' + Math.round(T.MEET_PREM[0] * 100) + '% offer needs ' + money(financing(s, c, base * (1 + T.MEET_PREM[0]), 'max', 'now').own) + ' of your cash up front.';
    return null;
  }

  function chooseCard(s, id, o) {
    const d = D(s), card = d.inbox.find(c => c.id === id);
    if (!card) return { ok: false, msg: 'No such card.' };
    if (!card.opts.some(x => x[0] === o)) return { ok: false, msg: 'No such choice.' };
    const why = cardCan(s, card, o); if (why) return { ok: false, msg: why };
    const r = resolveCard(s, card, o, false);
    if (r.ok) d.inbox = d.inbox.filter(c => c !== card);
    return r;
  }
  function expireCard(s, card) {
    const d = D(s); d.inbox = d.inbox.filter(c => c !== card); d.stats.expired++;
    const def = card.def || { tip: 'pass', scan: 'pass', knight: 'pass', distress: 'pass', rival: 'let', bankCall: 'pass', margin: 'ride', review: 'hold', tape: 'hold', staff: 'let', launch: 'safe', lenders: 'ignore', buyer: 'pay' }[card.kind];
    resolveCard(s, card, def, true);
    note(s, 'info', V.pick(s, 'res.lapse', { title: card.title }));
  }

  function resolveCard(s, card, o, lapsed) {
    const d = D(s), k = card.kind, c = card.tk ? E.co(s, card.tk) : null;
    if (k === 'story' || k === 'chapter') return Story.resolve(s, card, o, lapsed);
    if (k === 'tip') {
      if (o === 'pass') return { ok: true, msg: '' };
      const spent = buyAmount(s, card.tk, Math.min(T.TIP_SIZES[o] * Math.max(E.nav(s), 0), s.cash));
      card.data.bought = spent; d.brokers[card.data.broker].follows++;
      d.fuses.forEach(f => { if (f.kind === 'tipPay' && f.data.tip.tipId === card.data.tipId) f.data.tip.bought = spent; });
      return { ok: true, msg: spent > 0 ? V.pick(s, 'res.tip', { amt: money(spent), name: c.name }) : 'The market would not fill you. No trade.' };
    }
    if (k === 'scan') {
      if (o === 'pass') return { ok: true, msg: V.pick(s, 'res.scan.pass') };
      return startMeeting(s, card.data.tks[+o.slice(1)], 'approach');
    }
    if (k === 'knight') return o === 'meet' ? startMeeting(s, card.tk, 'knight', card.data.rival) : (rivalTake(s, card.tk, card.data.rival, 'The founder sells to ' + card.data.rival + ' after all.'), { ok: true, msg: '' });
    if (k === 'distress') return o === 'meet' ? startMeeting(s, card.tk, 'distress') : { ok: true, msg: '' };
    if (k === 'rival') {
      const rv = card.data.rival;
      if (o === 'duel') return startDuel(s, card.tk, rv, card.data.px);
      if (o === 'sell' && card.data.under != null) {   // the whole stake, for exactly what the button said
        const f = offerFigures(s, card), p = s.pos[card.tk], cost = p.cost;
        s.cash += f.sell; p.cost = 0; E.trackSale(p, cost, f.sell); delete s.pos[card.tk]; if (c) c.price = r2(Math.max(c.price, card.data.px * 0.96));
        return { ok: true, msg: V.pick(s, 'res.rival.sell', { amt: moneySet([f.sell, f.wait, f.fallValue])[0] }) };
      }
      if (o === 'sell') { const g = sellFrac(s, card.tk, 1); if (c) c.price = r2(Math.max(c.price, card.data.px * 0.96)); return { ok: true, msg: V.pick(s, 'res.rival.sell', { amt: money(g) }) }; }
      if (o === 'wait') {
        if (!(E.shares(s, card.tk) > 0)) { rivalTake(s, card.tk, rv, rv + ' closes the deal.', card.data.px); return { ok: true, msg: V.pick(s, 'res.letgo') }; }   // nothing left to wait with
        const f = offerFigures(s, card); fuse(s, s.t + T.OFFER_MONTHS, 'offerPay', card.tk, { rival: rv, px: card.data.px, p: f.p, under: card.data.under > 0 ? card.data.under : c.price });
        return { ok: true, msg: 'You wait. ' + rv + ' pays ' + card.data.px.toFixed(2) + ' a share (' + moneySet([f.sell, f.wait, f.fallValue])[1] + ') in ' + T.OFFER_MONTHS + ' months, unless the bid collapses (' + Math.round(f.p * 100) + '% chance).' };
      }
      rivalTake(s, card.tk, rv, rv + ' closes the deal.', card.data.px);
      return { ok: true, msg: V.pick(s, 'res.letgo') };
    }
    if (k === 'bankCall') return o === 'talk' ? startBank(s) : { ok: true, msg: '' };
    if (k === 'margin') {
      if (o === 'repay') { const amt = Math.min(s.loan / 2, s.cash); E.repay(s, amt); return { ok: true, msg: V.pick(s, 'res.repay', { amt: money(amt) }) }; }
      if (o === 'sell') { const b = biggestListed(s), g = b ? sellFrac(s, b.tk, 0.5) : 0; if (g > 0) E.repay(s, Math.min(g, s.loan)); return { ok: true, msg: g > 0 ? V.pick(s, 'res.sellRepay', { name: b.name, amt: money(g) }) : 'The market would not take it.' }; }
      return { ok: true, msg: V.pick(s, 'res.ride') };
    }
    if (k === 'review') return doReview(s, card, c, o);
    if (k === 'tape') {
      if (o === 'defend') { let g = 0; Object.keys(s.pos).forEach(tk => { const x = E.co(s, tk); if (x && !E.controlled(s, x)) g += sellFrac(s, tk, 0.25); }); E.repay(s, Math.min(s.loan, s.cash)); return { ok: true, msg: V.pick(s, 'res.defend', { amt: money(g) }) }; }
      if (o === 'hedge') { const a = Math.min(s.loan / 2, s.cash); if (a > 0) E.repay(s, a); return { ok: true, msg: V.pick(s, 'res.repay', { amt: money(a) }) }; }
      if (o === 'deploy') {
        const list = s.cos.map(x => ({ x: x, m: E.metrics(s, x) })).filter(o2 => o2.m.pe && o2.m.pe > 0 && !o2.x.distress && !E.controlled(s, o2.x)).sort((a, b) => a.m.pe - b.m.pe).slice(0, 3);
        let sp = 0; const each = s.cash / 3 / 1; list.forEach(o2 => { sp += buyAmount(s, o2.x.tk, each * 0.98); });
        return { ok: true, msg: V.pick(s, 'res.deploy', { amt: money(sp) }) };
      }
      return { ok: true, msg: '' };
    }
    if (k === 'staff') {
      if (!c) return { ok: true, msg: '' };
      if (o === 'pay') { E.payFromCompany(c, 0.015 * c.rev); return { ok: true, msg: V.pick(s, 'res.retain', { amt: money(0.015 * c.rev) }) }; }
      c.baseMargin -= 0.012; c.quality = Math.max(0.1, c.quality - 0.1); c.price = r2(c.price * 0.97);
      return { ok: true, msg: V.pick(s, 'res.letleave') };
    }
    if (k === 'launch') {
      if (!c) return { ok: true, msg: '' };
      if (o === 'safe') { E.payFromCompany(c, 0.01 * c.rev); c.boost += 0.012; return { ok: true, msg: V.pick(s, 'res.polish') }; }
      const hit = rnd(s) < 0.35 + 0.4 * c.quality;
      if (hit) { c.boost += 0.04; c.price = r2(c.price * 1.1); return { ok: true, msg: V.pick(s, 'res.hit', { co: c.name }), good: true }; }
      c.boost -= 0.015; c.price = r2(c.price * 0.94); return { ok: true, msg: V.pick(s, 'res.flop', { co: c.name }), bad: true };
    }
    if (k === 'lenders') {
      if (!c) return { ok: true, msg: '' };
      if (o === 'inject') { const a = Math.min(s.cash * 0.9, card.data.amt); s.cash -= a; c.debt = Math.max(0, c.debt - a); return { ok: true, msg: 'You inject ' + money(a) + '. Lenders stand down.' }; }
      if (o === 'sellDiv') { E.payFromCompany(c, 0); const pr = 0.2 * E.ebit(c) * SEC[c.sec].mult * 0.7; c.rev *= 0.8; c.debt = Math.max(0, c.debt - pr); c.price = r2(c.price * 0.97); return { ok: true, msg: 'A forced sale of a division raises ' + money(pr) + ' for the lenders.' }; }
      c.distress += 2; c.price = r2(c.price * 0.9); return { ok: true, msg: V.pick(s, 'res.lenders.ignore', { co: c.name }), bad: true };
    }
    if (k === 'buyer') {
      if (!c) return { ok: true, msg: '' };
      if (o === 'pay') { E.payFromCompany(c, 0.03 * c.rev); return { ok: true, msg: V.pick(s, 'res.settle', { amt: money(0.03 * c.rev) }) }; }
      const pWin = clamp(0.45 + 0.004 * (s.rep - 50), 0.40, 0.65);
      if (rnd(s) < pWin) return { ok: true, msg: 'You fight and win. Nothing to pay.', good: true };
      const revHit = s.rep >= 65 ? 0.97 : 0.95;
      c.rev *= revHit; E.payFromCompany(c, 0.01 * c.rev); return { ok: true, msg: 'You fight and lose. Revenue and legal fees hurt.', bad: true };
    }
    return { ok: false, msg: 'Unknown card.' };
  }

  function rivalTake(s, tk, rv, text, px) {
    const c = E.co(s, tk); if (!c) return;
    if (E.controlled(s, c)) Story.noteSevere(s);
    const p = px || (c.undist > 0 ? c.undist : c.price) * 1.25;
    E.rivalTakesPrivate(s, tk, rv, p);
    note(s, 'bad', text);
  }

  function doReview(s, card, c, o) {
    const d = D(s); d.lastReview[c.tk] = s.t;
    if (o === 'hold') return { ok: true, msg: V.pick(s, 'res.review.hold', { co: c.name }) };
    if (o === 'cut') {
      const r = cutCosts(s, c); if (!r.ok) return r;
      return { ok: true, msg: V.pick(s, 'res.review.cut', { co: c.name }) };
    }
    if (o === 'invest') {
      const r = E.invest(s, c.tk); if (!r.ok) return r;
      vowDoneGrowth(s, c.tk); fuse(s, s.t + 9, 'launch', c.tk, {});
      return { ok: true, msg: V.pick(s, 'res.review.invest', { co: c.name }) };
    }
    if (o === 'sell') {
      const pr = 0.25 * E.ebit(c) * SEC[c.sec].mult * 0.8;
      c.rev *= 0.75; c.baseMargin += 0.01; const pay = Math.min(c.debt, pr); c.debt -= pay; c.cash += pr - pay;
      if (rnd(s) < 0.3) fuse(s, s.t + 8, 'buyer', c.tk, {});
      return { ok: true, msg: V.pick(s, 'res.review.sell', { co: c.name, amt: money(pr) }) };
    }
    if (o === 'debt') {
      const amt = 0.6 * E.dealDebtCapacity(s, c), r = E.recap(s, c.tk, amt); if (!r.ok) return r;
      Story.onRecap(s, c); fuse(s, s.t + 9, 'lenders', c.tk, { amt: amt });
      return { ok: true, msg: V.pick(s, 'res.recap', { co: c.name, amt: money(amt), mine: money(amt * E.stake(s, c)) }) + ' Lenders will check on it in about nine months.' };
    }
    if (o === 'exit') return sellCompany(s, c);
    return { ok: false, msg: 'Unknown.' };
  }
  function vowDone(s, tk, kind) { D(s).vows = D(s).vows.filter(v => !(v.tk === tk && v.kind === kind)); }
  function vowDoneGrowth(s, tk) { const c = E.co(s, tk); if (c && vowActive(s, tk, 'growth')) Story.onVowKept(s, c, 'growth'); vowDone(s, tk, 'growth'); }

  // a deferred or backed payment falls due: pay it, or break your word and the seller takes shares back
  function settleDue(s, f, c) {
    const d = D(s), amt = f.data.amt, who = f.data.who;
    s.owed = Math.max(0, (s.owed || 0) - amt);
    const paid = Math.min(Math.max(0, s.cash), amt); s.cash -= paid; const short = amt - paid;
    if (short <= 0.005) { s.rep = clamp(s.rep + 1, 0, 100); if (who) Story.rel(s, who, 2); d.stats.dealsPaid = (d.stats.dealsPaid || 0) + 1; Story.onPaidLater(s, f.data, c); return; }
    d.stats.vowsBroken++; d.stats.dealsMissed = (d.stats.dealsMissed || 0) + 1; s.rep = clamp(s.rep - T.MISS_REP, 0, 100);
    if (who) Story.rel(s, who, -T.MISS_REL);
    const p = c ? s.pos[c.tk] : null;
    if (c && p) { const q = Math.min(p.sh, short / (c.price * T.CLAW_DISCOUNT)), cost0 = p.cost; p.cost *= (p.sh - q) / p.sh; p.sh -= q; E.trackSale(p, cost0, q * c.price * T.CLAW_DISCOUNT); if (p.sh < 1e-7) delete s.pos[c.tk]; }
    Story.onMissedPayment(s, f.data, c, short);
  }
  function runFuse(s, f) {
    const d = D(s), c = E.co(s, f.tk);
    if (f.kind === 'tipPay') {
      if (!c) return;
      const t = f.data.tip, b = BR[t.broker], rec = d.brokers[t.broker];
      const had = E.shares(s, c.tk) > 0 && t.bought > 0;
      if (t.truth === 'true') { c.price = r2(Math.max(c.price * (1 + t.claim * 0.9), t.first ? t.px0 * (1 + t.claim * 0.8) : 0)); c.boost += 0.01; rec.right++; d.stats.tipsRight++; note(s, 'good', V.pick(s, 'res.tipwin', { broker: b.name, co: c.name, pct: Math.round((c.price / t.px0 - 1) * 100) + '%' })); if (had) d.streak = 0; }
      else if (t.truth === 'half') { c.price = r2(c.price * (1 + t.claim * 0.35)); rec.half++; d.stats.tipsHalf++; note(s, 'info', V.pick(s, 'res.tiphalf', { broker: b.name, co: c.name })); }
      else { c.price = r2(c.price * (1 - U(s, 0.03, 0.08))); rec.wrong++; d.stats.tipsWrong++; note(s, 'bad', V.pick(s, 'res.tipbad', { broker: b.name, co: c.name })); if (had) d.streak = Math.min(d.streak + 1, T.PITY_MAX); }
      return;
    }
    if (f.kind === 'offerPay') { if (c) settleOffer(s, f, c); return; }
    if (f.kind === 'owedDue') { settleDue(s, f, c); return; }
    if (Story.fuse(s, f)) return;
    if (!c || !E.controlled(s, c)) return;
    if (f.kind === 'staff') addCard(s, { kind: 'staff', tk: c.tk, title: 'Staff are walking at ' + c.name, from: c.name + ' board', due: s.t + 2, text: V.pick(s, 'staff.text', { cost: money(0.015 * c.rev) }), data: {}, opts: [['pay', 'Pay retention (' + money(0.015 * c.rev) + ')|The plant heads stay. Costs the company that amount.'], ['let', 'Let them go|Free now. Margin falls about a point, quality drops and the shares dip.']] });
    if (f.kind === 'launch' && rnd(s) >= T.LAUNCH_CARD) { c.boost += 0.012; note(s, 'good', 'The growth programme at ' + c.name + ' ships quietly and adds a little.'); return; }
    if (f.kind === 'launch') addCard(s, { kind: 'launch', tk: c.tk, title: c.name + ' is ready to launch', from: c.name + ' board', due: s.t + 2, text: V.pick(s, 'launch.text'), data: {}, opts: [['now', 'Launch now: a real chance of a hit, or a flop|About a ' + Math.round((0.35 + 0.4 * c.quality) * 100) + '% chance of a hit (shares +10%, growth up). Otherwise a flop: shares -6%.'], ['safe', 'Polish first: small and safe|Costs ' + money(0.01 * c.rev) + '. A small, certain lift in growth.']] });
    if (f.kind === 'lenders') {
      if (REG[s.reg].down || c.debt > 4 * Math.max(E.ebit(c), 0.01)) addCard(s, { kind: 'lenders', tk: c.tk, title: 'Lenders at ' + c.name, from: 'The lenders', due: s.t + 2, text: V.pick(s, 'lenders.text', { co: c.name, debt: money(c.debt) }), data: { amt: f.data.amt }, opts: [['inject', 'Inject ' + money(Math.min(s.cash * 0.9, f.data.amt)) + ' of your own cash|Debt falls by that much and the lenders stand down.'], ['sellDiv', 'Force a sale of a division|Revenue falls a fifth, debt falls, shares dip 3%.'], ['ignore', 'Ignore them|Free now. The shares fall 10% and distress rises.']] });
      else note(s, 'good', 'The lenders at ' + c.name + ' check the numbers and relax. The debt held.');
    }
    if (f.kind === 'buyer') addCard(s, { kind: 'buyer', tk: c.tk, title: 'The buyer of your division is suing', from: 'Legal', due: s.t + 2, text: V.pick(s, 'buyer.text', { cost: money(0.03 * c.rev) }), data: {}, opts: [['pay', 'Settle for ' + money(0.03 * c.rev) + '|Costs the company that amount. Done.'], ['fight', 'Fight it in court|' + Math.round(clamp(0.45 + 0.004 * (s.rep - 50), 0.40, 0.65) * 100) + '% chance you pay nothing (higher with clean reputation). Otherwise revenue falls ' + (s.rep >= 65 ? '3%' : '5%') + ' plus legal fees.']] });
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dueWhen = t => MONTHS[t % 12] + ' of year ' + (1 + Math.floor(t / 12));
  function payNote(s, pay) {
    if (pay === 'later') return 'Pay half now. The rest, plus ' + Math.round(T.DEFER_FEE * 100) + '%, is due in ' + T.DEFER_MONTHS + ' months. Miss it and you break your word and lose shares.';
    if (pay === 'favour') { const k = favourBacker(s); return (k ? Story.SHORT[k] : 'Your backer') + ' covers ' + Math.round(T.FAVOUR_SHARE * 100) + '%. You owe it back plus ' + Math.round(T.FAVOUR_FEE * 100) + '% in ' + T.FAVOUR_MONTHS + ' months, and the favour is spent.'; }
    return 'Pay everything in cash at closing.';
  }
  const payOpening = (s, pay) => V.pick(s, pay === 'favour' ? 'pay.open.favour' : 'pay.open.later', { fee: Math.round((pay === 'favour' ? T.FAVOUR_FEE : T.DEFER_FEE) * 100) + '%', months: pay === 'favour' ? T.FAVOUR_MONTHS : T.DEFER_MONTHS, share: Math.round(T.FAVOUR_SHARE * 100) + '%', name: favourBacker(s) ? Story.SHORT[favourBacker(s)] : 'a friend' });

  // ---------- duel ----------
  function startDuel(s, tk, rv, px0) {
    const d = D(s), c = E.co(s, tk); const bl = blocked(s, c); if (bl) return { ok: false, msg: bl };
    const prof = RIVAL[rv], F = fairPS(s, c);
    let prem = U(s, prof.lo, prof.hi) + 0.1 * heat(s) - 0.035 * d.streak;
    let W = F * (1 + clamp(prem, 0.0, 0.5));
    let P = px0 || c.price * 1.1;
    W = Math.max(W, P * (1 + U(s, 0.08, 0.25)));
    if (d.stats.duelsWon + d.stats.duelsLost === 0) W = P * 1.12;
    const est = F * (1 + clamp(0.05 * gauss(s), -0.1, 0.1));
    d.mode = 'duel'; d.seen.duel++;
    d.scene = { type: 'duel', tk: tk, rival: rv, P: r2(P), W: W, F: F, est: est, round: 1, maxRounds: T.DUEL_ROUNDS, probes: T.PROBES, tells: [], debtMode: 'max', pay: 'now', bid: 0, done: false, result: null, lines: [], first: d.stats.duelsWon + d.stats.duelsLost === 0 };
    Story.onDuelStart(s, d.scene);
    d.scene.W = Math.max(d.scene.W, P * 1.04);
    d.scene.lines.push(V.pick(s, 'duel.open', { rival: RNAME[rv], px: P.toFixed(2) }));
    if (maxPx(s, c, 'max', 'now') < P * (1 + T.MIN_RAISE)) { const alt = PAYS.find(p => payAvailable(s, p) && maxPx(s, c, 'max', p) >= P * (1 + T.MIN_RAISE)); if (alt) { d.scene.pay = alt; d.scene.lines.push(payOpening(s, alt)); } }
    return { ok: true, msg: '', scene: true };
  }
  function duelRaiseTo(s, sc, B, kind) {
    const c = E.co(s, sc.tk), prof = RIVAL[sc.rival], rv = D(s).rivals[sc.rival];
    sc.bid = r2(B); sc.lines.push(V.pick(s, kind === 'bluff' ? 'duel.bluff' : kind === 'final' ? 'duel.final' : 'duel.bid', { px: B.toFixed(2) }));
    let fold = false;
    if (kind === 'bluff') {
      const gap = sc.W / B - 1;
      const p = clamp(0.55 - prof.bluffRes * 0.6 - 0.12 * rv.wary - 0.1 * (sc.hard || 0) - gap * 1.5, 0.03, 0.85);
      const worked = rnd(s) < p; Story.onBluff(s, sc, worked);
      if (worked) { fold = true; D(s).stats.bluffsWon++; }
      else { D(s).stats.bluffsLost++; rv.wary++; sc.W *= 1.03; s.rep = clamp(s.rep - 1, 0, 100); sc.lines.push(V.pick(s, 'duel.callbluff', { rival: RNAME[sc.rival] })); }
    }
    if (!fold && sc.W < B * (1 + T.MIN_RAISE)) fold = true;
    if (fold) { sc.lines.push(V.pick(s, 'fold.' + RKEY[sc.rival])); return endDuel(s, sc, 'won', B); }
    // rival counters; tell is noisy
    const P2 = Math.min(sc.W, B * (1 + U(s, 0.03 + 0.015 * (sc.hard || 0), 0.08 + 0.02 * (sc.hard || 0))));
    sc.P = r2(P2);
    const strong = sc.W / P2 >= 1.1, flip = rnd(s) < prof.tellNoise;
    const showStrong = flip ? !strong : strong;
    const tell = V.pick(s, 'tell.' + RKEY[sc.rival] + (showStrong ? '.strong' : '.weak')), cline = V.pick(s, 'duel.counter', { rival: RNAME[sc.rival], px: sc.P.toFixed(2) });
    sc.tells.push(tell); sc.lines.push(tell); sc.lines.push(cline);
    if (sc.round >= sc.maxRounds) return endDuel(s, sc, 'lost', sc.P, V.pick(s, 'duel.late'));
    sc.round++;
    return { ok: true, msg: cline, tell: tell };
  }
  function duelMove(s, m) {
    const d = D(s), sc = d.scene; if (!sc || sc.type !== 'duel' || sc.done) return { ok: false, msg: 'No duel.' };
    const c = E.co(s, sc.tk); const cap = maxPx(s, c, sc.debtMode, sc.pay);
    if (m.a === 'debt') { if (!['max', 'half', 'none'].includes(m.v)) return { ok: false, msg: 'Bad setting.' }; sc.debtMode = m.v; return { ok: true, msg: 'Deal debt: ' + m.v + '.' }; }
    if (m.a === 'pay') { if (!PAYS.includes(m.v) || !payAvailable(s, m.v)) return { ok: false, msg: 'Nobody will stand behind you on those terms.' }; sc.pay = m.v; return { ok: true, msg: payNote(s, m.v) }; }
    if (m.a === 'walk') { sc.lines.push(V.pick(s, 'duel.walk', { rival: RNAME[sc.rival] })); return endDuel(s, sc, 'walked', sc.P); }
    if (m.a === 'probe') {
      if (sc.probes <= 0) return { ok: false, msg: 'No probes left.' };
      if (s.cash < T.PROBE_COST) return { ok: false, msg: 'Advisers want ' + money(T.PROBE_COST) + '.' };
      s.cash -= T.PROBE_COST; sc.probes--;
      let hint = sc.W * (1 + T.PROBE_NOISE * gauss(s)); if (rnd(s) < T.PROBE_LIE) hint = sc.W * U(s, 0.8, 1.25);
      sc.hint = r2(hint); sc.lines.push(V.pick(s, 'duel.probe', { rival: RNAME[sc.rival], px: hint.toFixed(2) }));
      sc.round++; if (sc.round > sc.maxRounds) return endDuel(s, sc, 'lost', sc.P, V.pick(s, 'duel.late'));
      return { ok: true, msg: 'Your adviser hears a number: ' + hint.toFixed(2) + '.' };
    }
    const pct = m.a === 'raise' ? m.pct : m.a === 'final' ? T.FINAL_JUMP : T.MIN_RAISE;
    if (m.a === 'raise' && ![0.03, 0.06, 0.1].includes(m.pct)) return { ok: false, msg: 'Bad raise.' };
    if (!['raise', 'final', 'bluff'].includes(m.a)) return { ok: false, msg: 'Unknown duel move.' };
    const B = sc.P * (1 + pct);
    if (B > cap * (1 + 1e-9)) return { ok: false, msg: 'You cannot fund ' + B.toFixed(2) + ' a share. Your ceiling is ' + cap.toFixed(2) + '.' };
    return duelRaiseTo(s, sc, B, m.a === 'raise' ? 'raise' : m.a);
  }
  function endDuel(s, sc, res, px, why) {
    const d = D(s), c = E.co(s, sc.tk), rv = d.rivals[sc.rival]; rv.met++;
    let msg;
    sc.done = true; d.mode = 'sceneEnd';
    Story.onDuelEnd(s, sc, res, px);
    if (res === 'won') {
      const f = financing(s, c, px, sc.debtMode, sc.pay), prior = s.cash;
      const r = f.own <= s.cash + 1e-9 ? takeoverPaid(s, sc, px, f) : { ok: false, msg: 'Your cash could not cover it.' };
      if (!r.ok) { sc.result = { res: 'lost', msg: 'The money would not come together: ' + r.msg }; d.stats.duelsLost++; d.streak = Math.min(d.streak + 1, T.PITY_MAX); rivalTake(s, sc.tk, sc.rival, sc.rival + ' closes the deal.', sc.P); return sc.result; }
      rv.beaten++; d.stats.duelsWon++; d.streak = 0;
      const over = px / sc.F - 1;
      sc.result = { res: 'won', px: px, own: r.own, owed: r.owed || 0, pay: r.pay, debt: r.debt, retire: r.retire, over: over, msg: 'You win ' + c.name + ' at ' + px.toFixed(2) + ' a share. Advisers had fair value at about ' + sc.est.toFixed(2) + '. You paid ' + money(r.own) + ' of your own cash' + (r.owed ? ', owe ' + money(r.debtNote.amt) + ' by ' + dueWhen(r.debtNote.due) : '') + ' and loaded ' + money(r.debt) + ' of debt on the company.' };
      note(s, 'good', sc.result.msg);
    } else {
      if (res === 'lost') { d.stats.duelsLost++; rv.lost++; d.streak = Math.min(d.streak + 1, T.PITY_MAX); }
      const got = E.shares(s, sc.tk) > 0 ? ' Your shares are paid out at the winning price.' : '';
      sc.result = { res: res, px: px, msg: (res === 'walked' ? 'You walk. ' : (why || '') + ' ') + sc.rival + ' takes ' + c.name + ' private at ' + px.toFixed(2) + '.' + got };
      rivalTake(s, sc.tk, sc.rival, sc.result.msg, px);
    }
    return { ok: true, msg: sc.result.msg, end: true };
  }

  // ---------- board meeting ----------
  function startMeeting(s, tk, kind, rival) {
    const d = D(s), c = E.co(s, tk); const bl = c ? meetBlock(s, c) : 'No such company.'; if (bl) return { ok: false, msg: bl };
    const names = DIRNAMES.slice(); const roles = ROLES.slice();
    const dirs = [];
    const first = d.stats.meetWon + d.stats.meetLost === 0;
    for (let i = 0; i < 5; i++) {
      const nm = names.splice(Math.floor(rnd(s) * names.length), 1)[0];
      const ro = i === 0 ? ROLES[0] : roles.splice(Math.floor(rnd(s) * roles.length), 1)[0];
      const care = pick(s, ro.cares);
      dirs.push({ name: nm, role: ro.role, care: care, want: U(s, 0.1, 0.32), stub: U(s, 0.7, 1.3), lean: 0, known: false, talked: 0 });
    }
    const prem0 = 0.2;
    const combos = fundCombos(s, c), startPay = combos.some(x => x.pay === 'now') ? 'now' : combos[0].pay;
    const sc = { type: 'meeting', tk: tk, kind: kind, rival: rival || null, prem: prem0, steps: 0, actions: T.MEET_ACTIONS, dirs: dirs, vows: [], debtMode: 'max', pay: startPay, done: false, result: null, lines: [], stage: 'setPrice', first: first };
    d.mode = 'meeting'; d.seen.meeting++; d.scene = sc;
    Story.onMeetStart(s, sc, c);
    meetLeans(s, sc, c);
    const bonus = kind === 'knight' ? V.pick(s, 'meet.friendly') : kind === 'distress' ? V.pick(s, 'meet.desperate') : '';
    sc.lines.push((bonus ? bonus + ' ' : '') + V.pick2(s, 'meet.scene', 'meet.ask'));
    if (startPay !== 'now') sc.lines.push(payOpening(s, startPay));
    return { ok: true, msg: '', scene: true };
  }
  function meetLeans(s, sc, c) {
    const kindBonus = sc.kind === 'knight' ? 1.0 : sc.kind === 'distress' ? 1.3 : 0;
    sc.dirs.forEach(x => {
      const noise = x.noise == null ? (x.noise = 0.35 * gauss(s)) : x.noise;
      x.base = 7 * (sc.prem - x.want) - 4 * c.defence + kindBonus + noise + (s.rep - 50) / 60 + (D(s).streak ? 0.3 * D(s).streak : 0) + (x.grudge || 0);
      x.lean = x.base + (x.adj || 0);
    });
  }
  const moodOf = l => l < -1.5 ? 'Hostile' : l < 0 ? 'Against' : l < 0.6 ? 'Barely for' : l < 1.5 ? 'Leaning for' : 'For';
  function meetPx(s, sc, c) { const base = c.undist > 0 ? c.undist : c.price; return base * (1 + sc.prem + (sc.priceSteps || 0) * T.MEET_PRICE_STEP); }
  function meetOwnNeed(s, sc, px) { const c = E.co(s, sc.tk); return financing(s, c, px, sc.debtMode, sc.pay).own; }
  function meetMove(s, m) {
    const d = D(s), sc = d.scene; if (!sc || sc.type !== 'meeting' || sc.done) return { ok: false, msg: 'No meeting.' };
    const c = E.co(s, sc.tk);
    if (m.a === 'debt') { if (!['max', 'half', 'none'].includes(m.v)) return { ok: false, msg: 'Bad setting.' }; sc.debtMode = m.v; return { ok: true, msg: 'Deal debt: ' + m.v + '.' }; }
    if (m.a === 'pay') {
      if (!PAYS.includes(m.v) || !payAvailable(s, m.v)) return { ok: false, msg: 'Nobody will stand behind you on those terms.' };
      const was = sc.pay; sc.pay = m.v;
      const px = sc.stage === 'setPrice' ? null : meetPx(s, sc, c);
      const fundable = px == null ? T.MEET_PREM.some(v => meetOwnNeed(s, sc, (c.undist > 0 ? c.undist : c.price) * (1 + v)) <= s.cash + 1e-9) : meetOwnNeed(s, sc, px) <= s.cash + 1e-9;
      if (!fundable) { sc.pay = was; return { ok: false, msg: 'Your cash cannot fund the offer on those terms.' }; }
      return { ok: true, msg: payNote(s, m.v) };
    }
    if (m.a === 'prem') {
      if (sc.stage !== 'setPrice') return { ok: false, msg: 'The price is set.' };
      if (!T.MEET_PREM.includes(m.v)) return { ok: false, msg: 'Bad premium.' };
      const px = (c.undist > 0 ? c.undist : c.price) * (1 + m.v);
      if (meetOwnNeed(s, sc, px) > s.cash) return { ok: false, msg: 'You cannot fund ' + Math.round(m.v * 100) + '% over.' };
      sc.prem = m.v; meetLeans(s, sc, c); sc.stage = 'talk';
      sc.lines.push(V.pick2(s, 'meet.open', 'meet.open2', { pct: Math.round(m.v * 100) + '%', px: px.toFixed(2) }));
      return { ok: true, msg: 'Offer set at ' + Math.round(m.v * 100) + '%.' };
    }
    if (m.a === 'leave') { sc.lines.push(sc.stage === 'setPrice' ? V.pick(s, 'meet.leftNoOffer') : V.pick(s, 'meet.leave')); return endMeeting(s, sc, 'left'); }
    if (m.a === 'vote') return endMeeting(s, sc, null);
    if (sc.stage === 'setPrice') return { ok: false, msg: 'Set your price first.' };
    if (sc.actions <= 0) return endMeeting(s, sc, null);
    const dr = sc.dirs[m.dir]; if (!dr) return { ok: false, msg: 'No such director.' };
    if (m.a === 'listen') {
      if (dr.known) return { ok: false, msg: 'You already know what ' + dr.name + ' cares about.' };
      dr.known = true; dr.adj = (dr.adj || 0) + 0.3; sc.actions--; meetLeans(s, sc, c);
      const line = V.pick(s, 'meet.listen', { name: dr.name, role: dr.role.toLowerCase(), care: careText(dr.care) }); sc.lines.push(line);
      return after(s, sc, { ok: true, msg: line, react: 'listen' });
    }
    if (m.a === 'argue') {
      const key = m.arg; if (!ARGS[key]) return { ok: false, msg: 'No such argument.' };
      { const why = argBlock(s, sc, key); if (why) return { ok: false, msg: why }; }
      sc.actions--;
      if (key === 'price') { sc.priceSteps = (sc.priceSteps || 0) + 1; sc.dirs.forEach(x => { x.adj = (x.adj || 0) + (x.care === 'price' || x.care === 'cash' ? 1.4 : 0.5); }); }
      else {
        const rep = dr.talked; dr.talked++; (dr.played = Array.isArray(dr.played) ? dr.played : []).push(key);   // what has been played on this director (shown on screen only)
        const match = dr.care === key, hate = (key === 'threat' && (dr.care === 'name' || dr.care === 'jobs')) || (key === 'cash' && dr.care === 'safety') || (key === 'growth' && dr.care === 'safety') || (key === 'safety' && dr.care === 'cash');
        let dl = match ? 2.0 : hate ? -1.0 : 0.5;
        if (key === 'threat') dl = (dr.care === 'price' || dr.care === 'cash') ? 1.8 : hate ? -1.6 : 0.4;
        if (key === 'record') dl = 0.5 + (s.rep - 40) / 40 + (dr.care === 'safety' || dr.care === 'growth' ? 0.6 : 0);
        dl = dl * dr.stub * (rep ? 0.5 : 1) + 0.25 * gauss(s);
        dr.adj = (dr.adj || 0) + dl;
        if (key !== 'threat' && key !== 'record') {
          sc.vows.push(key);
          if (key === 'safety') sc.debtMode = 'half';
        }
        if (key === 'threat') { sc.threat = true; Story.onThreat(s); }
        sc.lastDelta = dl;
        const react = V.pick(s, dl > 1.4 ? 'meet.good' : dl > 0.3 ? 'meet.ok' : dl > -0.3 ? 'meet.flat' : 'meet.bad', { name: dr.name });
        sc.lines.push(V.pick(s, 'meet.argue', { name: dr.name, arg: ARGS[key].label.charAt(0).toLowerCase() + ARGS[key].label.slice(1) }) + ' ' + react);
        meetLeans(s, sc, c);
        return after(s, sc, { ok: true, msg: react, dl: dl, react: dl > 0.3 ? 'good' : dl < -0.3 ? 'bad' : 'flat' });
      }
      sc.lines.push(V.pick(s, 'meet.raise', { px: meetPx(s, sc, c).toFixed(2) }));
      meetLeans(s, sc, c);
      return after(s, sc, { ok: true, msg: 'Offer raised to ' + meetPx(s, sc, c).toFixed(2) + '.', react: 'good' });
    }
    return { ok: false, msg: 'Unknown meeting move.' };
  }
  function argBlock(s, sc, key) {
    const c = E.co(s, sc.tk);
    if (key === 'price') {
      if ((sc.priceSteps || 0) >= T.MEET_PRICE_MAX) return 'You cannot go higher.';
      const px2 = (c.undist > 0 ? c.undist : c.price) * (1 + sc.prem + ((sc.priceSteps || 0) + 1) * T.MEET_PRICE_STEP);
      if (meetOwnNeed(s, sc, px2) > s.cash) return 'You cannot fund a higher price.';
    }
    if (key === 'safety') {
      if (sc.debtMode === 'half') return 'Debt is already capped.';
      const px = meetPx(s, sc, c), st = sc.debtMode; sc.debtMode = 'half'; const need = meetOwnNeed(s, sc, px); sc.debtMode = st;
      if (need > s.cash) return 'You could not fund it with half the debt.';
    }
    return null;
  }
  const careText = k => ({ price: 'a good price', jobs: 'jobs and the workforce', name: 'the name and the head office', growth: 'a plan to grow', safety: 'a balance sheet that will not break', cash: 'cash back to holders' }[k]);
  function after(s, sc, r) { if (sc.actions <= 0) { const e = endMeeting(s, sc, null); r.end = true; r.msg += ' ' + e.msg; } return r; }
  function meetVotes(sc) { return sc.dirs.filter(x => x.lean > 0).length; }
  function endMeeting(s, sc, forced) {
    const d = D(s), c = E.co(s, sc.tk);
    sc.done = true; d.mode = 'sceneEnd';
    const yes = meetVotes(sc); sc.votes = yes;
    if (forced === 'left' || sc.stage === 'setPrice') { sc.result = { res: 'left', msg: sc.lines[sc.lines.length - 1] }; return { ok: true, msg: sc.result.msg, end: true }; }
    sc.lines.push(V.pick(s, 'meet.vote', { votes: sc.dirs.map(x => x.name.split(' ')[0] + (x.lean > 0 ? ' yes' : ' no')).join(', ') }));
    if (yes >= 3) {
      const px = meetPx(s, sc, c), f = financing(s, c, px, sc.debtMode, sc.pay);
      const r = (f.own <= s.cash + 1e-9) ? takeoverPaid(s, sc, px, f) : { ok: false, msg: 'Your cash could not cover it.' };
      if (!r.ok) { sc.result = { res: 'lost', msg: 'The board votes yes, but the deal falls over: ' + r.msg }; d.stats.meetLost++; return { ok: true, msg: sc.result.msg, end: true }; }
      sc.vows.forEach(k => {
        if (k === 'jobs' || k === 'name' || k === 'growth') d.vows.push({ tk: sc.tk, kind: k, until: s.t + T.VOW_MONTHS });
        if (k === 'cash') c.payout = 0.8;
      });
      d.stats.meetWon++; d.streak = 0; sc.votes = yes; Story.onMeetEnd(s, sc, 'won');
      sc.result = { res: 'won', px: px, own: r.own, owed: r.owed || 0, pay: r.pay, debt: r.debt, retire: r.retire, votes: yes, over: px / fairPS(s, c) - 1, msg: V.pick(s, 'meet.won', { yes: yes, no: 5 - yes }) + ' You own ' + Math.round(E.stake(s, c) * 100) + '% of ' + c.name + ' at ' + px.toFixed(2) + ' a share. Own cash used: ' + money(r.own) + (r.owed ? '. Owed: ' + money(r.debtNote.amt) + ' by ' + dueWhen(r.debtNote.due) : '') + '. Deal debt on the company: ' + money(r.debt) + '.' + (sc.vows.filter(k => ['jobs', 'name', 'growth'].includes(k)).length ? ' You gave your word on: ' + sc.vows.filter(k => ['jobs', 'name', 'growth'].includes(k)).join(', ') + '.' : '') };
      note(s, 'good', sc.result.msg);
      return { ok: true, msg: sc.result.msg, end: true };
    }
    d.stats.meetLost++; d.streak = Math.min(d.streak + 1, T.PITY_MAX); Story.onMeetEnd(s, sc, 'lost');
    c.bidCool = s.t + 6; c.defence = Math.min(0.45, c.defence + (sc.threat ? 0.1 : 0.04)); c.undist = 0;
    s.rep = clamp(s.rep - 1, 0, 100);
    if (sc.kind === 'knight' && sc.rival) { sc.lines.push(V.pick(s, 'meet.rivalhears', { rival: RNAME[sc.rival] })); }
    sc.result = { res: 'lost', votes: yes, msg: V.pick(s, 'meet.lost', { yes: yes, short: 3 - yes }) };
    note(s, 'bad', 'Board of ' + c.name + ' turns you down.');
    return { ok: true, msg: sc.result.msg, end: true };
  }

  // ---------- bank negotiation ----------
  function startBank(s) {
    const d = D(s), room = loanRoom(s); if (room < 0.5) return { ok: false, msg: 'The bank has no room to lend.' };
    const mood = rnd(s), crunch = REG[s.reg].ltv < 0.4 ? 0.7 : 1;
    d.mode = 'bank'; d.seen.bank++;
    d.scene = { type: 'bank', room: room, amt: r2(room * 0.5), adj: 0.015, trig: 1.15, fee: T.BANK_FEE, round: 1, maxRounds: T.BANK_ROUNDS, patience: 3, mood: mood, crunch: crunch, done: false, result: null, lines: [], first: d.stats.bankDeals === 0 };
    Story.bankTerms(s, d.scene);
    d.scene.lines.push(V.pick(s, 'bank.sheet', { amt: money(room * 0.5), pts: (d.scene.adj * 100).toFixed(1), trig: Math.round(d.scene.trig * 100) + '%' }));
    return { ok: true, msg: V.pick(s, 'bank.open'), scene: true };
  }
  function bankP(s, sc, base) { return clamp(base * (0.55 + 0.9 * sc.mood) * sc.crunch * (0.8 + (s.rep) / 250), 0.1, 0.9); }
  function bankMood(sc) { return sc.mood > 0.66 ? 'Warm' : sc.mood > 0.33 ? 'Neutral' : 'Cold'; }
  function bankBlock(sc, a) {
    if (a === 'tighten' && sc.trig <= 1.05 + 1e-9) return 'It cannot go tighter.';
    if (a === 'rate' && sc.adj <= 0.0045) return 'The rate is already at the floor.';
    if (a === 'more' && sc.amt >= sc.room - 1e-6) return 'That is every dollar of room.';
    if (a === 'loose' && sc.trig >= 1.5 - 1e-9) return 'He will not loosen it more.';
    return null;
  }
  function bankMove(s, m) {
    const d = D(s), sc = d.scene; if (!sc || sc.type !== 'bank' || sc.done) return { ok: false, msg: 'No negotiation.' };
    if (m.a === 'walk') { const ln = V.pick(s, 'bank.walk'); sc.lines.push(ln); sc.done = true; d.mode = 'sceneEnd'; sc.result = { res: 'walked', msg: ln }; return { ok: true, msg: sc.result.msg, end: true }; }
    if (m.a === 'accept' || m.a === 'half') {
      const half = m.a === 'half', amt = half ? r2(sc.amt * T.BANK_HALF) : sc.amt, fee = half ? 0 : amt * sc.fee, oldLoan = s.loan;
      s.loan += amt; s.cash += amt - fee;
      const w = amt / (oldLoan + amt);
      s.loanAdj = (s.loanAdj || 0) * (1 - w) + sc.adj * w; s.trigger = oldLoan > 0 ? Math.min(s.trigger || 1.3, sc.trig) : sc.trig;
      d.lastBank = s.t; d.stats.bankDeals++; sc.done = true; d.mode = 'sceneEnd';
      sc.result = { res: 'won', msg: V.pick(s, half ? 'bank.signedHalf' : 'bank.signed', { amt: money(amt), pts: (sc.adj * 100).toFixed(1), trig: Math.round(sc.trig * 100) + '%', fee: money(fee) }) };
      note(s, 'info', sc.result.msg);
      return { ok: true, msg: sc.result.msg, end: true };
    }
    if (sc.round > sc.maxRounds) return { ok: false, msg: 'The banker is out of patience. Accept or walk.' };
    let ok, line;
    if (m.a === 'tighten') {
      if (sc.trig <= 1.05 + 1e-9) return { ok: false, msg: 'It cannot go tighter.' };
      sc.trig = r2(sc.trig - 0.05); sc.adj = r3(Math.max(0, sc.adj - 0.004)); ok = true; line = V.pick(s, 'bank.tighten');
    } else if (m.a === 'rate') {
      if (sc.adj <= 0.0045) return { ok: false, msg: 'The rate is already at the floor.' };
      ok = rnd(s) < bankP(s, sc, 0.55); if (ok) { sc.adj = r3(Math.max(0, sc.adj - 0.005)); line = V.pick(s, 'bank.rate.ok'); } else line = V.pick(s, 'bank.rate.no');
    } else if (m.a === 'more') {
      if (sc.amt >= sc.room - 1e-6) return { ok: false, msg: 'That is every dollar of room.' };
      ok = rnd(s) < bankP(s, sc, 0.5); if (ok) { sc.amt = r2(Math.min(sc.room, sc.amt + sc.room * 0.25)); line = V.pick(s, 'bank.more.ok'); } else line = V.pick(s, 'bank.more.no');
    } else if (m.a === 'loose') {
      if (sc.trig >= 1.5 - 1e-9) return { ok: false, msg: 'He will not loosen it more.' };
      ok = rnd(s) < bankP(s, sc, 0.5); if (ok) { sc.trig = r2(sc.trig + 0.1); sc.adj = r3(sc.adj + 0.004); line = V.pick(s, 'bank.loose.ok'); } else line = V.pick(s, 'bank.loose.no');
    } else return { ok: false, msg: 'Unknown bank move.' };
    sc.lines.push(line);
    if (!ok) { sc.patience--; if (sc.patience <= 0) { sc.lines.push(V.pick(s, 'bank.pull')); sc.done = true; d.mode = 'sceneEnd'; d.bankBlock = s.t + 4; s.rep = clamp(s.rep - 1, 0, 100); sc.result = { res: 'pulled', msg: V.pick(s, 'bank.pulled') }; return { ok: true, msg: sc.result.msg, end: true }; } }
    sc.round++;
    return { ok: true, msg: line, good: ok };
  }

  // ---------- time ----------
  // a healthy company whose shares fall below 1.00 consolidates them (market value unchanged), so prices keep reading like real ones.
  // Not while the company is in a card, a scene or an open bid; the engine floor covers that month.
  function reverseSplits(s) {
    const busy = activeTk(s);
    s.cos.forEach(c => {
      if (c.price >= E.MIN_PRICE || c.distress > 0 || busy[c.tk] || s.bids.some(b => b.tk === c.tk)) return;
      const k = Math.ceil(2 / c.price), p = s.pos[c.tk];
      c.n /= k; c.price = r2(c.price * k); c.hist = c.hist.map(x => r2(x * k)); if (c.undist > 0) c.undist *= k; if (c.quote) c.quote.px *= k; c.splitAt = s.t; c.splits = (c.splits || 0) + 1;
      if (p) { p.sh /= k; p.peak *= k; }
      s.disc.consensusBuys.forEach(b => { if (b.tk === c.tk) b.px *= k; });
      D(s).fuses.forEach(f => { if (f.kind === 'tipPay' && f.tk === c.tk) f.data.tip.px0 *= k; });
      E.news(s, 'info', c.name + ' consolidates its shares ' + k + ' for 1 after a long slide. Each share is worth ' + k + ' times as much; total value is unchanged.');
      note(s, 'info', c.name + ' (' + c.tk + ') consolidates its shares ' + k + ' for 1.' + (p ? ' Your holding is unchanged in value.' : ''));
    });
  }
  function tick(s, prevReg) {
    const d = D(s);
    reverseSplits(s);
    if (s.reg !== prevReg) { const goingDown = REG[s.reg].down && !REG[prevReg].down, goingUp = !REG[s.reg].down && REG[prevReg].down; if (goingDown || goingUp) fuse(s, s.t + 1, 'tape', null, { dir: goingDown ? 'down' : 'up' }); }
    const due = d.fuses.filter(f => f.due <= s.t); d.fuses = d.fuses.filter(f => f.due > s.t);
    due.forEach(f => { if (f.kind === 'tape') { if (d.inbox.length < T.MAX_INBOX + 2) addCard(s, makeTape(s, f.data.dir)); } else runFuse(s, f); });
    // vows
    d.vows = d.vows.filter(v => { const c = E.co(s, v.tk); if (!c || !E.controlled(s, c)) return false; if (v.until <= s.t) { if (v.kind === 'growth') { const kept = c.investT >= v.until - T.VOW_MONTHS; if (!kept) breakVow(s, c, 'growth', 5); else Story.onVowKept(s, c, 'growth'); } else Story.onVowKept(s, c, v.kind); return false; } return true; });
    // expiries
    const lapsed = d.inbox.filter(c => c.due <= s.t); lapsed.forEach(c => expireCard(s, c));
    // forced cards: margin and reviews
    const lim = E.loanLimit(s);
    if (s.loan > 0.05 && s.loan > T.MARGIN_WARN * lim && !d.inbox.some(c => c.kind === 'margin') && s.t - (d.lastMargin == null ? -99 : d.lastMargin) >= T.MARGIN_GAP) { d.lastMargin = s.t; addCard(s, makeMargin(s)); }
    const reviewed = s.cos.filter(c => E.controlled(s, c)).sort((a, b) => E.mcap(b) - E.mcap(a)).slice(0, T.REVIEW_TOP);
    for (const c of reviewed) {
      if (d.inbox.some(x => x.kind === 'review' && x.tk === c.tk)) continue;
      const last = d.lastReview[c.tk]; if (last == null) { d.lastReview[c.tk] = s.t - T.REVIEW_EVERY + 3; continue; }
      if (s.t - last >= T.REVIEW_EVERY) addCard(s, makeReview(s, c));
    }
    d.inbox = d.inbox.filter(c => !c.tk || E.co(s, c.tk));
    d.inbox.forEach(c => { if (c.kind === 'scan') c.opts = c.opts.filter(o => o[0] === 'pass' || E.co(s, c.data.tks[+o[0].slice(1)])); });
    d.inbox = d.inbox.filter(c => c.kind !== 'scan' || c.opts.length > 1);
    d.hw = Math.max(d.hw, E.nav(s));
    ensureTargets(s);
    const storied = Story.tick(s);
    if (!storied) generate(s);
    // opening script: after the first tip pays, a small duel is offered
    if (d.tut === 0 && s.t >= 3) { d.tut = 1; const c = scriptedTarget(s); if (c) addCard(s, makeScriptedRival(s, c)); }
    if (d.tut === 1 && s.t >= 6 && !d.seen.meeting && !d.inbox.some(c => c.kind === 'scan')) { d.tut = 2; addCard(s, makeScan(s)); }
  }
  // keep two contestable companies on the exchange at every size of fund
  function ensureTargets(s) {
    if (s.t % T.TARGET_EVERY !== 1 || s.cos.length >= T.MAX_COS || s.cash < 1) return;
    const ok = c => !c.story && !c.distress && !blocked(s, c) && maxPx(s, c, 'max') >= c.price * 1.2;
    if (s.cos.filter(ok).length >= 2) return;
    let cap = clamp(s.cash * 1.1 + 4, 12, 160);
    for (let i = 0; i < 4; i++, cap *= 0.7) {
      const c = E.listSmall(s, cap);
      if (ok(c)) { E.news(s, 'info', c.name + ' (' + c.tk + ') lists on the exchange. ' + SEC[c.sec].name + ', market value ' + money(E.mcap(c)) + '.'); return; }
      E.removeCompany(s, c);
    }
  }
  function scriptedTarget(s) {
    const taken = activeTk(s);
    const pool = s.cos.filter(c => !c.story && !taken[c.tk] && reachable(s, c, 0.2) && !c.distress && E.mcap(c) < 120).sort((a, b) => E.mcap(a) - E.mcap(b));
    return pool.length ? pool[Math.floor(pool.length / 2)] : null;
  }
  function makeScriptedRival(s, c) {
    const r = 'the Lindqvist Brothers', px = r2(c.price * 1.08);
    c.undist = c.undist > 0 ? c.undist : c.price; c.price = r2(px * 0.96);
    return { kind: 'rival', tk: c.tk, title: r + ' want ' + c.name, from: r, due: s.t + 3,
      text: r + ' have tabled ' + px.toFixed(2) + ' a share for ' + c.name + '. They are loud and they argue. Contest it, and watch how they react to every bid.',
      data: { rival: r, px: px, mine: false, tut: true }, opts: [['duel', 'Contest it: bidding duel|Free to walk away until you win. Winning means paying above ' + px.toFixed(2) + ' a share.'], ['let', 'Let it go|Costs nothing. The brothers get the company.']] };
  }

  function advance(s) {
    const d = D(s);
    if (s.over === 'bankrupt') return { ok: false, msg: 'The fund is finished.' };
    if (d.mode !== 'desk') return { ok: false, msg: 'Finish what is in front of you first.' };
    if (s.over === 'done' && s.t >= E.CAMPAIGN_MONTHS) return { ok: false, msg: 'The campaign is over.' };
    const n0 = d.cardsMade, l0 = d.stats.expired; let months = 0;
    while (months < T.MAX_ADVANCE) {
      const prev = s.reg; Story.forceCrunch(s); E.step(s); months++; tick(s, prev);
      if (s.over || d.cardsMade > n0 || d.stats.expired > l0) break;
    }
    if (isOver(s) && !d.ending) d.ending = Story.endingOf(s);
    return { ok: true, msg: months + (months === 1 ? ' month' : ' months') + ' pass.', months: months };
  }

  // ---------- one entry point ----------
  // a vow means nothing once the company is gone from your hands
  function pruneVows(s) {
    const d = D(s); d.vows = d.vows.filter(v => { const c = E.co(s, v.tk); return c && E.controlled(s, c); }); d.inbox = d.inbox.filter(c => !c.tk || E.co(s, c.tk));
    d.inbox.forEach(c => { if (c.kind === 'scan') c.opts = c.opts.filter(o => o[0] === 'pass' || E.co(s, c.data.tks[+o[0].slice(1)])); });
    d.inbox = d.inbox.filter(c => c.kind !== 'scan' || c.opts.length > 1);
  }
  function act(s, m) {
    const r = act1(s, m); pruneVows(s); E.floorPrices(s); E.syncControl(s); refreshOffers(s); return r;
  }
  function act1(s, m) {
    const d = D(s);
    if (!m || typeof m.t !== 'string') return { ok: false, msg: 'Bad move.' };
    if (s.over === 'bankrupt' && m.t !== 'noop') return { ok: false, msg: 'The fund is finished.' };
    switch (m.t) {
      case 'advance': return advance(s);
      case 'card': if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' }; return chooseCard(s, m.id, m.o);
      case 'duel': if (d.mode !== 'duel') return { ok: false, msg: 'No duel.' }; return duelMove(s, m);
      case 'meet': if (d.mode !== 'meeting') return { ok: false, msg: 'No meeting.' }; return meetMove(s, m);
      case 'bank': if (d.mode === 'bank') return bankMove(s, m); if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' };
        if (d.bankBlock > s.t) return { ok: false, msg: 'The bank will not talk for ' + (d.bankBlock - s.t) + ' more months.' }; return startBank(s);
      case 'approach': { if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' }; const why = approachBlock(s, m.tk); if (why) return { ok: false, msg: why }; return startMeeting(s, m.tk, 'approach'); }
      case 'close': if (d.mode !== 'sceneEnd') return { ok: false, msg: 'Nothing to close.' }; d.scene = null; d.mode = 'desk'; return { ok: true, msg: '' };
      case 'buy': { if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' }; const c = E.co(s, m.tk); if (!c) return { ok: false, msg: 'No such company.' }; if (pendingOffer(s, m.tk)) return { ok: false, msg: 'An offer for ' + c.name + ' is pending, so you cannot buy more.' }; const sp = buyAmount(s, m.tk, m.amt); return sp > 0 ? { ok: true, msg: 'Bought ' + money(sp) + ' of ' + c.name + '.' } : { ok: false, msg: 'Could not buy.' }; }
      case 'sell': { if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' }; const c = E.co(s, m.tk); if (!c || !s.pos[m.tk]) return { ok: false, msg: 'You hold none.' }; const g = sellFrac(s, m.tk, clamp(m.frac, 0, 1)); return g > 0 ? { ok: true, msg: 'Sold for ' + money(g) + '.' } : { ok: false, msg: 'Could not sell.' }; }
      case 'repay': { if (d.mode !== 'desk') return { ok: false, msg: 'Finish the scene first.' }; return E.repay(s, m.amt); }
      case 'noop': return { ok: true, msg: '' };
    }
    return { ok: false, msg: 'Unknown move.' };
  }

  function moves(s) {
    const d = D(s), out = [];
    if (s.over === 'bankrupt') return out;
    if (d.mode === 'desk') {
      if (!(s.over === 'done' && s.t >= E.CAMPAIGN_MONTHS)) out.push({ t: 'advance' });
      d.inbox.forEach(c => c.opts.forEach(o => { if (!cardCan(s, c, o[0])) out.push({ t: 'card', id: c.id, o: o[0] }); }));
      if (d.bankBlock <= s.t && loanRoom(s) >= 0.5) out.push({ t: 'bank' });
      const act = Object.keys(s.pos).slice(0, 4);
      act.forEach(tk => { out.push({ t: 'sell', tk: tk, frac: 0.5 }); });
      const cs = s.cos.slice(0, 60); for (let i = 0; i < 3 && cs.length; i++) { const c = cs[Math.floor(((s.t * 7 + i * 13) % cs.length))]; out.push({ t: 'buy', tk: c.tk, amt: Math.max(0.2, s.cash * [0.05, 0.25, 1][i]) }); }
      if (s.loan > 0 && s.cash > 0.05) out.push({ t: 'repay', amt: Math.min(s.loan, s.cash) });
      const val = bestValue(s); if (val && s.cash > 0.5) out.push({ t: 'buy', tk: val.tk, amt: s.cash * 0.5 });
      s.cos.filter(c => !approachBlock(s, c.tk)).slice(0, 2).forEach(c => out.push({ t: 'approach', tk: c.tk }));
    } else if (d.mode === 'duel' && d.scene && !d.scene.done) {
      const sc = d.scene, c = E.co(s, sc.tk), cap = maxPx(s, c, sc.debtMode, sc.pay);
      [0.03, 0.06, 0.1].forEach(p => { if (sc.P * (1 + p) <= cap) out.push({ t: 'duel', a: 'raise', pct: p }); });
      if (sc.P * (1 + T.FINAL_JUMP) <= cap) out.push({ t: 'duel', a: 'final' });
      if (sc.P * (1 + T.MIN_RAISE) <= cap) out.push({ t: 'duel', a: 'bluff' });
      if (sc.probes > 0 && s.cash >= T.PROBE_COST) out.push({ t: 'duel', a: 'probe' });
      ['max', 'half', 'none'].forEach(v => { if (v !== sc.debtMode) out.push({ t: 'duel', a: 'debt', v: v }); });
      PAYS.forEach(v => { if (v !== sc.pay && payAvailable(s, v)) out.push({ t: 'duel', a: 'pay', v: v }); });
      out.push({ t: 'duel', a: 'walk' });
    } else if (d.mode === 'meeting' && d.scene && !d.scene.done) {
      const sc = d.scene, c = E.co(s, sc.tk);
      PAYS.forEach(v => { if (v !== sc.pay && payAvailable(s, v)) { const was = sc.pay; sc.pay = v; const ok = sc.stage === 'setPrice' ? T.MEET_PREM.some(p => meetOwnNeed(s, sc, (c.undist > 0 ? c.undist : c.price) * (1 + p)) <= s.cash + 1e-9) : meetOwnNeed(s, sc, meetPx(s, sc, c)) <= s.cash + 1e-9; sc.pay = was; if (ok) out.push({ t: 'meet', a: 'pay', v: v }); } });
      if (sc.stage === 'setPrice') T.MEET_PREM.forEach(v => { if (meetOwnNeed(s, sc, (c.undist > 0 ? c.undist : c.price) * (1 + v)) <= s.cash) out.push({ t: 'meet', a: 'prem', v: v }); });
      else sc.dirs.forEach((x, i) => {
        if (!x.known && sc.actions > 0) out.push({ t: 'meet', a: 'listen', dir: i });
        ARGKEYS.forEach(k => {
          if (k === 'price' || argBlock(s, sc, k)) return;
          if (sc.actions > 0) out.push({ t: 'meet', a: 'argue', dir: i, arg: k });
        });
      });
      if (sc.stage !== 'setPrice' && !argBlock(s, sc, 'price') && sc.actions > 0) out.push({ t: 'meet', a: 'argue', dir: 0, arg: 'price' });
      if (sc.stage !== 'setPrice') out.push({ t: 'meet', a: 'vote' });
      out.push({ t: 'meet', a: 'leave' });
    } else if (d.mode === 'bank' && d.scene && !d.scene.done) {
      const sc = d.scene;
      if (sc.round <= sc.maxRounds) { ['rate', 'more', 'loose', 'tighten'].forEach(a => { if (!bankBlock(sc, a)) out.push({ t: 'bank', a: a }); }); }
      out.push({ t: 'bank', a: 'accept' }); out.push({ t: 'bank', a: 'half' }); out.push({ t: 'bank', a: 'walk' });
    } else if (d.mode === 'sceneEnd') out.push({ t: 'close' });
    return out;
  }

  // the cheapest listed company by P/E that is not one you control: what the Market tab sorts to the top
  function bestValue(s) {
    let best = null;
    for (const c of s.cos) { if (c.story || c.distress || E.controlled(s, c) || E.mcap(c) < 40) continue; const x = E.metrics(s, c); if (!x.pe || x.pe <= 0) continue; if (!best || x.pe < best.pe) best = { tk: c.tk, pe: x.pe }; }
    return best;
  }
  function isOver(s) { return s.over === 'bankrupt' || (s.over === 'done' && s.t >= E.CAMPAIGN_MONTHS); }
  const TITLES = [[600, 'Titan'], [300, 'Baron'], [150, 'Raider'], [80, 'Dealmaker'], [40, 'Operator'], [10, 'Survivor'], [0, 'Casualty']];
  const GOAL = 150;
  function grade(s) {
    const n = E.nav(s), mult = n / s.navHist[0];
    const g = TITLES.find(t => n >= t[0])[1];
    return { nav: n, mult: mult, title: g, won: n >= GOAL };
  }

  // ---------- loading a save from outside ----------
  // A save file is untrusted input. validateSave() answers null when it is safe to load, or says why not. It never throws.
  // It checks size and shape limits, that every number is finite, that the type of each known field matches a real game
  // (so a string never sits where a number is drawn), and that the scene on screen is one the screen knows how to draw.
  const SAVE = { MAX_CHARS: 4000000, MAX_DEPTH: 14, MAX_ARRAY: 5000, MAX_KEYS: 3000, MAX_STR: 3000, MAX_NODES: 400000, MAX_COS: 200, MAX_INBOX: 20, MAX_DUEL_ROUNDS: 12, MAX_BANK_ROUNDS: 6, MAX_MEET_ACTIONS: 10, MAX_PROBES: 5, CHAPTERS: 5 };
  let refGame = null;
  function reference() {
    if (!refGame) { const g = newGame(1); for (let i = 0; i < 30 && g.desk.mode === 'desk'; i++) advance(g); refGame = g; }
    return refGame;
  }
  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  function validateSave(s) {
    try {
      if (!isObj(s)) return 'not a save';
      let nodes = 0, why = null;
      const bad = m => { if (!why) why = m; };
      (function walk(v, depth, path) {
        if (why) return;
        if (++nodes > SAVE.MAX_NODES) return bad('too large');
        if (depth > SAVE.MAX_DEPTH) return bad('nested too deeply at ' + path);
        if (typeof v === 'number') { if (!Number.isFinite(v)) bad('a number that is not finite at ' + path); return; }
        if (typeof v === 'string') { if (v.length > SAVE.MAX_STR) bad('a string that is too long at ' + path); return; }
        if (v === null || typeof v === 'boolean') return;
        if (typeof v !== 'object') return bad('an unexpected value at ' + path);
        if (Array.isArray(v)) { if (v.length > SAVE.MAX_ARRAY) return bad('a list that is too long at ' + path); v.forEach((x, i) => walk(x, depth + 1, path + '[' + i + ']')); return; }
        const ks = Object.keys(v); if (ks.length > SAVE.MAX_KEYS) return bad('too many fields at ' + path);
        ks.forEach(k => { if (k.length > 60) bad('a field name that is too long at ' + path); else walk(v[k], depth + 1, path + '.' + k); });
      })(s, 0, 's');
      if (why) return why;
      // types: wherever a real game has a number, a string or a list, so must this save
      (function typed(ref, v, path) {
        if (why || v === undefined || v === null || ref === null || ref === undefined) return;
        if (typeof ref === 'number') { if (typeof v !== 'number') bad('expected a number at ' + path); return; }
        if (typeof ref === 'string') { if (typeof v !== 'string') bad('expected text at ' + path); return; }
        if (typeof ref === 'boolean') { if (typeof v !== 'boolean') bad('expected true or false at ' + path); return; }
        if (Array.isArray(ref)) { if (!Array.isArray(v)) return bad('expected a list at ' + path); if (ref.length) v.forEach((x, i) => typed(ref[0], x, path + '[' + i + ']')); return; }
        if (!isObj(v)) return bad('expected an object at ' + path);
        Object.keys(ref).forEach(k => typed(ref[k], v[k], path + '.' + k));
      })(reference(), s, 's');
      if (why) return why;
      if (s.v !== E.VERSION) return 'a different version of the game';
      if (!Array.isArray(s.cos) || !s.cos.length || s.cos.length > SAVE.MAX_COS) return 'the company list is missing or too long';
      if (!isObj(s.desk) || !isObj(s.pos) || !Array.isArray(s.bids) || !Array.isArray(s.news)) return 'parts of the game are missing';
      const seen = {};
      for (const c of s.cos) {
        if (!isObj(c) || typeof c.tk !== 'string' || typeof c.name !== 'string' || !c.tk || seen[c.tk]) return 'a company is malformed or repeated';
        seen[c.tk] = 1;
        if (!SEC[c.sec]) return 'a company has an unknown sector';
        if (![c.price, c.n, c.rev, c.margin, c.debt, c.cash, c.hist && c.hist.length].every(x => typeof x === 'number') || !(c.price > 0) || !(c.n > 0) || !Array.isArray(c.hist)) return 'a company has bad figures';
      }
      for (const tk in s.pos) { const p = s.pos[tk]; if (!seen[tk] || !isObj(p) || !(p.sh > 0) || typeof p.cost !== 'number') return 'a holding is malformed'; }
      const d = s.desk, MODES = ['desk', 'duel', 'meeting', 'bank', 'sceneEnd'];
      if (!MODES.includes(d.mode)) return 'an unknown screen mode';
      if (!Array.isArray(d.inbox) || d.inbox.length > SAVE.MAX_INBOX) return 'the inbox is malformed or too long';
      if (!isInt(d.ch, 0, SAVE.CHAPTERS - 1)) return 'a bad chapter';
      for (const c of d.inbox) { if (!isObj(c) || typeof c.kind !== 'string' || !Array.isArray(c.opts) || c.opts.length > 12 || !c.opts.every(o => Array.isArray(o) && typeof o[0] === 'string' && typeof o[1] === 'string')) return 'a card is malformed'; if (typeof c.title !== 'string' || typeof c.text !== 'string' || typeof c.from !== 'string') return 'a card is malformed'; }
      const sc = d.scene;
      if (d.mode === 'desk') { if (sc !== null && sc !== undefined) return 'a scene is open on the desk'; }
      else {
        if (!isObj(sc) || !['duel', 'meeting', 'bank'].includes(sc.type)) return 'the scene is missing or unknown';
        if (d.mode !== 'sceneEnd' && d.mode !== sc.type) return 'the scene does not match the screen mode';
        if (d.mode === 'sceneEnd' && sc.done !== true) return 'a finished scene is not marked finished';
        if ((d.mode === 'duel' || d.mode === 'meeting') && !seen[sc.tk]) return 'the scene points at a company that is not there';
        if (!Array.isArray(sc.lines) || !sc.lines.every(l => typeof l === 'string')) return 'the scene text is malformed';
        if (sc.type === 'duel') {
          if (!isInt(sc.maxRounds, 1, SAVE.MAX_DUEL_ROUNDS) || !isInt(sc.round, 1, SAVE.MAX_DUEL_ROUNDS + 1) || !isInt(sc.probes, 0, SAVE.MAX_PROBES)) return 'a duel with bad round counts';
          if (!RIVAL[sc.rival] || !['max', 'half', 'none'].includes(sc.debtMode) || !PAYS.includes(sc.pay)) return 'a duel with bad settings';
          if (![sc.P, sc.W, sc.F, sc.est].every(x => typeof x === 'number' && x > 0)) return 'a duel with bad prices';
        }
        if (sc.type === 'meeting') {
          if (!Array.isArray(sc.dirs) || sc.dirs.length !== 5 || !sc.dirs.every(x => isObj(x) && typeof x.name === 'string' && typeof x.role === 'string' && typeof x.lean === 'number' && typeof x.care === 'string')) return 'a meeting with bad directors';
          if (!isInt(sc.actions, 0, SAVE.MAX_MEET_ACTIONS) || !['setPrice', 'talk'].includes(sc.stage) || !['max', 'half', 'none'].includes(sc.debtMode) || !PAYS.includes(sc.pay)) return 'a meeting with bad settings';
          if (!Array.isArray(sc.vows) || !sc.vows.every(v => typeof v === 'string')) return 'a meeting with bad promises';
        }
        if (sc.type === 'bank') {
          if (!isInt(sc.maxRounds, 1, SAVE.MAX_BANK_ROUNDS) || !isInt(sc.round, 1, SAVE.MAX_BANK_ROUNDS + 1) || !isInt(sc.patience, 0, 5)) return 'a bank scene with bad round counts';
          if (![sc.room, sc.amt, sc.adj, sc.trig, sc.fee].every(x => typeof x === 'number')) return 'a bank scene with bad terms';
        }
      }
      if (s.sectorShock !== undefined && s.sectorShock !== null) {
        const ss = s.sectorShock;
        if (!isObj(ss) || typeof ss.sec !== 'string' || typeof ss.until !== 'number' || typeof ss.gDelta !== 'number' || typeof ss.mDelta !== 'number') return 'bad sector shock data';
      }
      if (d.chMeta !== undefined) {
        if (!Array.isArray(d.chMeta) || d.chMeta.length !== SAVE.CHAPTERS || !d.chMeta.every(m => isObj(m) && typeof m.title === 'string' && typeof m.years === 'string')) return 'bad chapter metadata';
      }
      if (d.director !== undefined) {
        const dr = d.director;
        if (!isObj(dr) || typeof dr.tension !== 'number' || dr.tension < 0 || dr.tension > 1 || typeof dr.phase !== 'string') return 'bad director state';
      }
      if (d.mods !== undefined) {
        if (!isObj(d.mods)) return 'bad modifier state';
        for (const mk of ['bankTight', 'rivalAggro', 'heatDrift', 'sectorHit']) {
          const mv = d.mods[mk];
          if (mv !== null && mv !== undefined && (!isObj(mv) || typeof mv.until !== 'number' || (mv.v !== undefined && typeof mv.v !== 'number'))) return 'bad modifier ' + mk;
        }
      }
      if (d.arcs !== undefined) {
        if (!isObj(d.arcs) || !Array.isArray(d.arcs.plan) || !isObj(d.arcs.active) || !isObj(d.arcs.done)) return 'bad arc state';
      }
      if (d.macro !== undefined) {
        if (!isObj(d.macro) || typeof d.macro.primary !== 'string' || typeof d.macro.primaryAt !== 'number') return 'bad macro state';
      }
      return null;
    } catch (e) { return 'unreadable (' + String(e && e.message).slice(0, 60) + ')'; }
  }

  // ---------- performance views (read-only) ----------
  // every position, biggest first
  function holdingRows(s) {
    const rows = []; for (const tk in s.pos) { const r = E.positionReport(s, tk); if (r) rows.push(r); }
    rows.forEach(r => { const po = pendingOffer(s, r.tk); if (po) r.offer = { rival: po.data.rival, px: po.data.px, months: Math.max(0, po.due - s.t), p: po.data.p }; });
    return rows.sort((a, b) => b.value - a.value);
  }
  const SCORE = { MARGIN_PTS: 0.5, PROFIT_PCT: 0.03, DEBT_MIN: 0.5, DEBT_SHARE: 0.02 };   // what counts as a real move on the scorecard
  // one plain line, computed from the numbers, in two parts that are judged apart: how the company is run, and what you made
  function verdict(sc) {
    const dm = (sc.now.margin - sc.then.margin) * 100, dDebt = sc.now.debt - sc.then.debt, dnd = sc.now.nd - sc.then.nd;
    const dProfit = sc.then.ebit > 1e-6 ? sc.now.ebit / sc.then.ebit - 1 : null;
    const ndStep = Math.max(SCORE.DEBT_MIN, SCORE.DEBT_SHARE * Math.max(sc.then.mcap, 0));
    const sm = dm >= SCORE.MARGIN_PTS ? 1 : dm <= -SCORE.MARGIN_PTS ? -1 : 0;
    const sp = dProfit == null ? 0 : dProfit >= SCORE.PROFIT_PCT ? 1 : dProfit <= -SCORE.PROFIT_PCT ? -1 : 0;
    const sd = dnd <= -ndStep ? 1 : dnd >= ndStep ? -1 : 0;
    const bits = [];
    bits.push(sm ? 'margin ' + (dm > 0 ? 'up ' : 'down ') + Math.abs(dm).toFixed(1) + ' points' : 'margin flat');
    bits.push(Math.abs(dDebt) >= SCORE.DEBT_MIN ? 'debt ' + (dDebt < 0 ? 'down ' : 'up ') + money(Math.abs(dDebt)) : 'debt flat');
    if (dProfit != null && sp) bits.push('operating profit ' + (dProfit > 0 ? 'up ' : 'down ') + Math.abs(Math.round(dProfit * 100)) + '%');
    const score = sm + sp + sd, pos = [sm, sp, sd].some(x => x > 0), neg = [sm, sp, sd].some(x => x < 0);
    const head = score >= 2 && !neg ? 'Better run' : score <= -2 && !pos ? 'Worse run' : score > 0 ? 'Somewhat better run' : score < 0 ? 'Somewhat worse run' : pos && neg ? 'Mixed' : 'Little changed';
    const pc = Math.round(sc.totalPct * 100), ret = (pc > 0 ? '+' : '') + pc + '%';
    let line = head + ': ' + bits.join(', ') + '. Your return: ' + ret + ' including dividends' + (sc.full ? '' : ' since tracking began') + '.';
    if (sc.total < 0 && score > 0) line += ' Better operations have not yet made up for the price you paid.';
    else if (sc.total > 0 && score < 0) line += ' The gain came from the price, not from the running of the company.';
    return line;
  }
  function scorecard(s, tk) { const r = E.scorecard(s, tk); if (!r) return null; r.verdict = verdict(r); r.months = Math.max(0, s.t - r.since); return r; }

  const api = {
    pendingOffer: pendingOffer, moneySet: moneySet, rivalCard: buildRivalCard, addCard: addCard, offerFigures: offerFigures, offerOdds: offerOdds, validateSave: validateSave, SAVE: SAVE, holdingRows: holdingRows, scorecard: scorecard, verdict: verdict,
    T: T, TITLES: TITLES, GOAL: GOAL, BROKERS: BROKERS, RIVALS: RIVALS, RIVAL: RIVAL, ARGS: ARGS, ARGKEYS: ARGKEYS, ROLES: ROLES,
    newGame: newGame, act: act, moves: moves, advance: advance, isOver: isOver, grade: grade, heat: heat,
    maxPx: maxPx, maxPxAny: maxPxAny, fundCombos: fundCombos, payNote: payNote, favourBacker: favourBacker, PAYS: PAYS, financing: financing, moodOf: moodOf, bankMood: bankMood, meetPx: meetPx, meetVotes: meetVotes, careText: careText,
    Story: null, approachBlock: approachBlock, startDuel: startDuel, startMeeting: startMeeting, startBank: startBank, cardCan: cardCan, blocked: blocked, loanRoom: loanRoom, money: money, E: E, fairPS: fairPS, biggestListed: biggestListed,
  };
  // wire the story layer: it gets the helpers it needs and nothing else
  const H = {
    E: E, money: money, fuse: fuse, addCard: addCard, note: note, activeTk: activeTk, reachable: reachable, blocked: blocked, maxPx: maxPx, loanRoom: loanRoom,
    startDuel: startDuel, startMeeting: startMeeting, startBank: startBank, buyAmount: buyAmount, sellFrac: sellFrac, biggestListed: biggestListed, meetBlock: meetBlock,
    vowActive: vowActive, vowBreakOnSale: vowBreakOnSale, vowDoneGrowth: vowDoneGrowth, cutCosts: cutCosts, sellCompany: sellCompany,
  };
  Story = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./story.js')(H) : root.DeskStory(H);
  api.Story = Story;
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Desk = api;
})(typeof window !== 'undefined' ? window : globalThis);
