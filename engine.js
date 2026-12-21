/* The Deal Table. Game engine: pure state in, state out. No DOM.
   Money is in $ millions. One step is one month. Runs in the browser and in node. */
(function (root) {
  'use strict';

  const VERSION = 3;
  const CAMPAIGN_MONTHS = 120;
  const START_CASH = 20;
  const TAX = 0.2;
  const MONTH_LIQUIDITY = 0.08;   // share of a company you can trade in the market per month
  const DISCLOSE_AT = 0.05;       // stake that must be disclosed
  const MANDATORY_BID_AT = 0.30;  // market buying stops here; a tender offer is required
  const ANTITRUST_SHARE = 0.35;   // max share of a sector's revenue you may control
  const COMMISSION = 0.001;
  const CONTROL_PAYOUT = 0.7;     // a controlling owner pushes the payout up to at least this
  const CONTROL_MARGIN = 0.01;    // and tightens the ship: margin points gained at takeover
  const BASE_GROWTH = 0.005;      // extra yearly revenue growth every company gets
  const FLIP_MONTHS = 18;         // selling a company you bought less than this long ago ...
  const FLIP_DISCOUNT = 0.10;     // ... costs this much off the buyer's price
  const MIN_PRICE = 1.0;          // a healthy listed company never trades below this; only a company in distress may
  const REP_FLOOR = 60;           // below this reputation a controlling owner earns no stewardship growth
  const TURNAROUND_DEBT = 0.3;   // lenders forgive this share of the debt of a distressed company you take over
  const TURNAROUND_BOOST = 0.10;  // and its growth gets this push
  const STEW_SIZE = 60;           // market value up to which stewardship growth is full strength; bigger companies are harder to transform
  const STEW_MIN = 0.3;           // and it never falls below this share of full strength
  const CONTROL_GROWTH = 0.19;     // extra yearly revenue growth for a company you control (stewardship); tuned in the balance pass

  const SECTORS = [
    { id: 'TEC', name: 'Technology', beta: 1.4, cyc: 0.8, rate: -1.2, growth: 0.09, margin: 0.18, mult: 21 },
    { id: 'BNK', name: 'Banks', beta: 1.2, cyc: 1.1, rate: 0.6, growth: 0.04, margin: 0.22, mult: 10 },
    { id: 'ENR', name: 'Energy', beta: 1.1, cyc: 1.2, rate: 0.0, growth: 0.02, margin: 0.12, mult: 9 },
    { id: 'IND', name: 'Industrials', beta: 1.1, cyc: 1.3, rate: -0.3, growth: 0.04, margin: 0.09, mult: 13 },
    { id: 'CON', name: 'Consumer', beta: 0.9, cyc: 0.7, rate: -0.3, growth: 0.05, margin: 0.10, mult: 16 },
    { id: 'HLT', name: 'Healthcare', beta: 0.7, cyc: 0.2, rate: -0.2, growth: 0.06, margin: 0.15, mult: 18 },
    { id: 'PRP', name: 'Property', beta: 1.0, cyc: 0.9, rate: -1.5, growth: 0.03, margin: 0.25, mult: 12 },
    { id: 'UTL', name: 'Utilities', beta: 0.5, cyc: 0.1, rate: -0.8, growth: 0.02, margin: 0.13, mult: 13 },
  ];
  const SEC = {}; SECTORS.forEach(x => { SEC[x.id] = x; });

  // g: growth push, sent: sentiment target, rd: policy rate drift per month, sp: credit spread,
  // ltv: bank loan-to-value, lbo: deal debt as a multiple of target EBIT, exit: buyer premium range
  const REG = {
    EXP:    { name: 'Expansion',     g: 0.01,  sent: 0.2,  rd: 0.0005, sp: 0.020, dur: [18, 48], ltv: 0.50, lbo: 5.0, exit: [0.05, 0.30],  next: { BOOM: 0.5, RATE: 0.3, REC: 0.2 }, down: false },
    BOOM:   { name: 'Boom',          g: 0.04,  sent: 0.8,  rd: 0.0010, sp: 0.015, dur: [8, 24],  ltv: 0.50, lbo: 6.0, exit: [0.15, 0.40],  next: { RATE: 0.5, CRUNCH: 0.35, EXP: 0.15 }, down: false },
    RATE:   { name: 'Rate shock',    g: -0.01, sent: -0.4, rd: 0.0040, sp: 0.030, dur: [6, 14],  ltv: 0.40, lbo: 3.0, exit: [-0.10, 0.10], next: { REC: 0.5, CRUNCH: 0.3, EXP: 0.2 }, down: true },
    CRUNCH: { name: 'Credit crunch', g: -0.07, sent: -0.9, rd: -0.0030, sp: 0.080, dur: [5, 12], ltv: 0.30, lbo: 1.0, exit: [-0.35, -0.10], next: { REC: 0.6, RECOV: 0.4 }, down: true },
    REC:    { name: 'Recession',     g: -0.04, sent: -0.5, rd: -0.0020, sp: 0.045, dur: [6, 16], ltv: 0.35, lbo: 2.5, exit: [-0.20, 0.05], next: { RECOV: 0.85, CRUNCH: 0.15 }, down: true },
    RECOV:  { name: 'Recovery',      g: 0.03,  sent: 0.4,  rd: 0.0000, sp: 0.025, dur: [8, 20],  ltv: 0.45, lbo: 4.0, exit: [0.00, 0.25],  next: { EXP: 0.8, BOOM: 0.2 }, down: false },
  };

  const SYL_A = ['Hal', 'Quor', 'Tess', 'Om', 'Vel', 'Drum', 'Cast', 'Yarr', 'Pell', 'Strand', 'Bex', 'Kor', 'Lun', 'Merr', 'Nav', 'Osk', 'Pry', 'Rav', 'Sel', 'Thorn', 'Ul', 'Vant', 'Wex', 'Zeph', 'Ald', 'Brin', 'Cav', 'Dell', 'Esk', 'Fenn', 'Garr', 'Ix'];
  const SYL_B = ['vern', 'rin', 'ard', 'bray', 'kor', 'ellan', 'owby', 'vik', 'mere', 'ax', 'ora', 'eth', 'une', 'ysk', 'ando', 'ix'];
  const SUFFIX = {
    TEC: ['Systems', 'Logic', 'Networks', 'Compute', 'Micro'], BNK: ['Bank', 'Trust', 'Capital', 'Savings'],
    ENR: ['Energy', 'Petroleum', 'Drilling', 'Fuels'], IND: ['Works', 'Engineering', 'Industries', 'Freight'],
    CON: ['Brands', 'Stores', 'Foods', 'Leisure'], HLT: ['Pharma', 'Health', 'Biologics', 'Medical'],
    PRP: ['Estates', 'Land', 'Properties', 'Developments'], UTL: ['Power', 'Water', 'Grid', 'Gas'],
  };
  // generated names that are also real companies: never used (the draw simply repeats)
  const BLOCKED_NAMES = ['castellan', 'omax', 'garrard', 'garrix', 'aldrin', 'ixora', 'velora'];
  const RIVALS = ['Aurelio Kest', 'Verity Hale-Okoro', 'the Lindqvist Brothers'];
  const MILESTONES = [[25, 'Operator'], [100, 'Dealmaker'], [500, 'Raider'], [1000, 'Tycoon'], [5000, 'Baron'], [25000, 'Titan']];

  // ---------- random ----------
  function rnd(s) {
    s.rs = (s.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function gauss(s) {
    const u = Math.max(rnd(s), 1e-9), v = rnd(s);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const U = (s, a, b) => a + (b - a) * rnd(s);
  const pick = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const r2 = x => Math.round(x * 100) / 100;
  const fmtSh = q => Math.round(q * 1e6).toLocaleString('en-US');

  // ---------- lookups ----------
  const co = (s, tk) => s.cos.find(c => c.tk === tk);
  const shares = (s, tk) => (s.pos[tk] ? s.pos[tk].sh : 0);
  const stake = (s, c) => shares(s, c.tk) / c.n;
  const controlled = (s, c) => stake(s, c) > 0.5;
  const mcap = c => c.price * c.n;
  const ebit = c => c.rev * c.margin;
  const interest = (s, c) => c.debt * (s.rate + s.spread + 0.01);
  const earnings = (s, c) => { const e = ebit(c) - interest(s, c); return e > 0 ? e * (1 - TAX) : e; };

  // ---------- position tracking ----------
  // Extra bookkeeping on each position (dividends received, realised gain, deal debt, a baseline for companies you control).
  // None of it is read by the game rules and none of it draws random numbers: it can never change an outcome.
  const fin = x => typeof x === 'number' && isFinite(x);
  const num = (x, d) => (fin(x) ? x : d);
  const newPos = c => ({ sh: 0, cost: 0, peak: c.price, top: false, div: 0, real: 0, sold: 0, dealDebt: 0, track: null });
  function addDiv(s, tk, amt) { const p = s.pos[tk]; if (p && fin(amt)) p.div = num(p.div, 0) + amt; }
  // a sale of q shares: cost0 is the position's cost before the sale, proceeds is the cash received
  function trackSale(p, cost0, proceeds) { const out = cost0 - p.cost; p.real = num(p.real, 0) + (proceeds - out); p.sold = num(p.sold, 0) + out; }
  function snapshot(s, c, p, how) {
    return { t: s.t, how: how, sh: p.sh, n: c.n, price: c.price, rev: c.rev, margin: c.margin, debt: c.debt, cash: c.cash, div0: num(p.div, 0), cost: p.cost };
  }
  function validCtl(b) {
    return !!b && typeof b === 'object' && typeof b.how === 'string' && [b.t, b.sh, b.n, b.price, b.rev, b.margin, b.debt, b.cash, b.div0].every(fin) && b.n > 0 && b.sh > 0 && b.price > 0;
  }
  // Keep the baselines in step with who is in control. Called after anything that can move control, and every month.
  // Control gained by any route (takeover, tender offer, buying, a story path) gets a baseline here if the route did not make one.
  function syncControl(s, how) {
    for (const tk in s.pos) {
      const p = s.pos[tk], c = co(s, tk);
      if (!c || !p || typeof p !== 'object') continue;
      if (controlled(s, c)) { if (!validCtl(p.ctl)) p.ctl = snapshot(s, c, p, how || 'control'); }
      else if (p.ctl) delete p.ctl;
    }
  }
  // Make an old or hand-edited save safe: fill every new field, drop wrong-typed values, and start tracking from today where there is no history.
  function upgrade(s) {
    if (!s || !s.pos || typeof s.pos !== 'object') return s;
    for (const tk in s.pos) {
      const p = s.pos[tk]; if (!p || typeof p !== 'object') continue;
      const legacy = !fin(p.div) && !fin(p.real) && !fin(p.sold);
      p.div = Math.max(0, num(p.div, 0)); p.real = num(p.real, 0); p.sold = Math.max(0, num(p.sold, 0)); p.dealDebt = Math.max(0, num(p.dealDebt, 0));
      if (legacy || (p.track != null && !fin(p.track))) p.track = s.t; else if (p.track === undefined) p.track = null;
      if (p.ctl && !validCtl(p.ctl)) delete p.ctl;
    }
    if (s.sectorShock === undefined) s.sectorShock = null;
    else if (s.sectorShock && (typeof s.sectorShock !== 'object' || typeof s.sectorShock.sec !== 'string' || !fin(s.sectorShock.until) || !fin(s.sectorShock.gDelta) || !fin(s.sectorShock.mDelta))) s.sectorShock = null;
    syncControl(s, 'loaded');
    return s;
  }

  // an owner with a good name compounds: suppliers, lenders and staff back someone they trust, so companies you control grow faster the higher your reputation
  const stewardship = s => CONTROL_GROWTH * clamp((s.rep - REP_FLOOR) / (100 - REP_FLOOR), 0, 1);

  function fairEquity(s, c) {
    const sec = SEC[c.sec];
    const e = earnings(s, c);
    const g = c.growth + c.boost;
    const m = sec.mult
      * clamp(1 + 5 * (g - sec.growth), 0.5, 2)
      * clamp(1 + sec.rate * (s.rate - 0.04) * 5, 0.5, 1.5)
      * (1 + 0.25 * s.sent * sec.beta)
      * (0.8 + 0.4 * c.quality);
    let val = Math.max(e, c.rev * 0.01) * m + c.cash * 0.5;
    if (e < 0 && c.debt > 6 * Math.max(ebit(c), 0.001)) val *= 0.5;
    return Math.max(val, 0.05 * c.rev);
  }

  // share prices read like real ones: rescale the share count (market value unchanged) until the price is at least `floor`
  function rescaleShares(c, floor) {
    if (c.price >= floor) return;
    const k = floor / c.price; c.n /= k; c.price = r2(c.price * k); c.hist = [c.price];
  }
  // after any change: a company that is not in distress cannot print below MIN_PRICE (a collapse shows up as distress first)
  const diag = { floored: 0 };   // how often the floor had to act (a test reads it; it never enters the saved state)
  function floorPrices(s) {
    for (const c of s.cos) if (c.price < MIN_PRICE && !(c.distress > 0)) { c.price = MIN_PRICE; diag.floored++; }
  }

  function news(s, k, text) {
    s.news.unshift({ t: s.t, k: k, text: text });
    if (s.news.length > 400) s.news.length = 400;
  }

  function newCompany(s) {
    const sec = pick(s, SECTORS);
    let pfx, guard = 0;
    do { pfx = pick(s, SYL_A) + pick(s, SYL_B); guard++; } while ((s.used[pfx] || BLOCKED_NAMES.includes(pfx.toLowerCase())) && guard < 500);   // a name that is also a real company is drawn again
    s.used[pfx] = 1;
    let tk = pfx.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), n = 0;
    while (s.usedTk[tk]) { n++; tk = tk.slice(0, 3) + String.fromCharCode(65 + (n % 26)); }
    s.usedTk[tk] = 1;
    const cap = clamp(Math.exp(Math.log(350) + 1.3 * gauss(s)), 30, 30000);
    const baseMargin = sec.margin * clamp(1 + 0.25 * gauss(s), 0.5, 1.6);
    const eb = cap / (sec.mult * 0.8) * U(s, 0.8, 1.2);
    const c = {
      tk: tk, name: pfx + ' ' + pick(s, SUFFIX[sec.id]), sec: sec.id,
      rev: eb / baseMargin, margin: baseMargin, baseMargin: baseMargin,
      growth: clamp(sec.growth + 0.03 * gauss(s), -0.03, 0.2), boost: 0,
      debt: eb * U(s, 0, 3.5), cash: (eb / baseMargin) * U(s, 0.02, 0.12),
      quality: clamp(0.5 + 0.2 * gauss(s), 0.1, 0.95),
      payout: U(s, 0.1, 0.6), n: 0, price: 0, hist: [],
      defence: U(s, 0, 0.2), buyPct: 0.5, distress: 0, traded: 0,
      disclosed: false, undist: 0, bidCool: 0, restructT: -99, investT: -99, quote: null, listed: s.t,
    };
    c.n = cap / U(s, 4, 60);
    c.price = r2(Math.max(0.05, fairEquity(s, c) / c.n * Math.exp(0.15 * gauss(s))));
    rescaleShares(c, 2); c.hist = [c.price];
    return c;
  }

  // Story companies (Brannock Steelworks, Nordhal Logistics): same model as any other, but with chosen traits.
  function addCompany(s, o) {
    const c = newCompany(s), sec = SEC[o.sec];
    c.tk = o.tk; c.name = o.name; c.sec = o.sec; c.story = true;
    c.baseMargin = c.margin = sec.margin * (o.margin || 1);
    const eb = o.cap / (sec.mult * 0.8);
    c.rev = eb / c.margin; c.debt = o.lev * eb; c.cash = c.rev * 0.06;
    c.growth = o.growth; c.boost = o.boost || 0; c.quality = o.quality; c.payout = o.payout; c.defence = o.defence || 0;
    c.n = o.cap / 10; c.price = r2(Math.max(0.05, fairEquity(s, c) / c.n)); rescaleShares(c, 2); c.hist = [c.price];
    s.usedTk[c.tk] = 1; s.cos.push(c); return c;
  }

  // A small company lists, sized to what the player can afford to contest. Keeps set pieces available at every wealth.
  function listSmall(s, cap) {
    const c = newCompany(s), f = cap / mcap(c);
    c.rev *= f; c.debt *= f; c.cash *= f; c.price = r2(Math.max(0.05, fairEquity(s, c) / c.n * Math.exp(0.1 * gauss(s)))); rescaleShares(c, 2); c.hist = [c.price]; c.listed = s.t;
    s.cos.push(c); return c;
  }

  function newGame(seed) {
    const s = {
      v: VERSION, seed: seed >>> 0, rs: (seed >>> 0) || 1, t: 0,
      reg: 'EXP', regLeft: 0, regHist: [], rate: 0.035, spread: 0.02, sent: 0.2,
      cos: [], used: {}, usedTk: {}, pos: {}, cash: START_CASH, loan: 0, loanAdj: 0, trigger: 1.3, rep: 50,
      bids: [], news: [], navHist: [], idx: 1000, idxHist: [], over: null, title: 'Analyst', mile: 0,
      disc: { dryGood: 0, dryMiss: 0, concLev: 0, consensusBuys: [], roundTrips: 0 },
      stats: { takeovers: 0, sold: 0, marginCalls: 0, divs: 0, lostBids: 0 },
      sectorShock: null,
    };
    s.regLeft = 14 + Math.floor(rnd(s) * 16);
    for (let i = 0; i < 60; i++) s.cos.push(newCompany(s));
    s.navHist.push(r2(nav(s))); s.idxHist.push(1000); s.regHist.push(s.reg);
    news(s, 'info', 'You open your fund with $20.0M. The campaign runs 10 years.');
    return s;
  }

  // ---------- player money ----------
  function holdings(s) {
    let listed = 0, ctrl = 0;
    for (const tk in s.pos) {
      const c = co(s, tk); if (!c) continue;
      const v = s.pos[tk].sh * c.price;
      if (controlled(s, c)) ctrl += v; else listed += v;
    }
    return { listed: listed, ctrl: ctrl, total: listed + ctrl };
  }
  function escrow(s) { return s.bids.reduce((a, b) => a + (b.by === 'P' ? b.escrow : 0), 0); }
  function nav(s) { return s.cash + holdings(s).total + escrow(s) - s.loan - (s.owed || 0); }
  function loanLimit(s) {
    const h = holdings(s), ltv = REG[s.reg].ltv;
    return ltv * h.listed + 0.6 * ltv * h.ctrl;
  }
  function loanRate(s) { return s.rate + s.spread + 0.02 + (s.loanAdj || 0) - (s.rep - 50) / 5000; }
  function houseView(s) { return REG[s.regHist[Math.max(0, s.regHist.length - 4)]].name; }
  function sectorShare(s, secId, extraTk) {
    let tot = 0, mine = 0;
    for (const c of s.cos) {
      if (c.sec !== secId) continue;
      tot += c.rev;
      if (controlled(s, c) || c.tk === extraTk) mine += c.rev;
    }
    return tot > 0 ? mine / tot : 0;
  }
  function dealDebtCapacity(s, c) { return Math.max(0, REG[s.reg].lbo * ebit(c) - c.debt); }

  // ---------- trading ----------
  function buy(s, tk, q) {
    const c = co(s, tk); q = Math.round(q * 1e6) / 1e6;
    if (!c || !(q > 0)) return { ok: false, msg: 'Enter a number of shares.' };
    const have = shares(s, tk), f = q / c.n;
    if (c.traded + f > MONTH_LIQUIDITY + 1e-9) return { ok: false, msg: 'Not enough shares trade in a month. You can move ' + (MONTH_LIQUIDITY * 100) + '% of a company per month.' };
    const after = (have + q) / c.n;
    if (have / c.n <= 0.5 && after >= MANDATORY_BID_AT) return { ok: false, msg: 'Market buying stops below 30%. Past that you must make a tender offer.' };
    if (have + q > c.n) return { ok: false, msg: 'That is more shares than exist.' };
    const avg = c.price * (1 + 0.5 * f), cost = q * avg * (1 + COMMISSION);
    if (cost > s.cash + 1e-9) return { ok: false, msg: 'Not enough cash. This costs ' + cost.toFixed(2) + 'M.' };
    s.cash -= cost; c.traded += f; c.price = r2(c.price * (1 + f));
    const p = s.pos[tk] || (s.pos[tk] = newPos(c));
    p.sh += q; p.cost += cost;
    if (c.buyPct >= 0.9) s.disc.consensusBuys.push({ t: s.t, tk: tk, px: avg });
    if (!c.disclosed && p.sh / c.n >= DISCLOSE_AT) {
      c.disclosed = true; c.price = r2(c.price * 1.04); c.defence = Math.min(0.4, c.defence + 0.05);
      news(s, 'deal', 'You disclose a ' + (p.sh / c.n * 100).toFixed(1) + '% stake in ' + c.name + '. The shares jump and the board hires advisers.');
    }
    syncControl(s, 'market');
    return { ok: true, msg: 'Bought ' + fmtSh(q) + ' ' + tk + ' at ' + avg.toFixed(2) + '.' };
  }

  function sell(s, tk, q) {
    const c = co(s, tk); q = Math.round(q * 1e6) / 1e6;
    const p = s.pos[tk];
    if (!c || !p || !(q > 0)) return { ok: false, msg: 'Enter a number of shares.' };
    if (q > p.sh + 1e-9) return { ok: false, msg: 'You hold ' + fmtSh(p.sh) + '.' };
    q = Math.min(q, p.sh);
    const f = q / c.n;
    if (c.traded + f > MONTH_LIQUIDITY + 1e-9) return { ok: false, msg: 'The market cannot absorb that in a month. Limit is ' + (MONTH_LIQUIDITY * 100) + '% of the company. For a whole company, seek a buyer.' };
    const avg = c.price * (1 - 0.5 * f), got = q * avg * (1 - COMMISSION);
    s.cash += got; c.traded += f; c.price = r2(Math.max(0.01, c.price * (1 - f)));
    const cost0 = p.cost;
    p.cost *= (p.sh - q) / p.sh; p.sh -= q;
    trackSale(p, cost0, got);
    if (p.sh < 1e-7) delete s.pos[tk];
    syncControl(s);
    return { ok: true, msg: 'Sold ' + fmtSh(q) + ' ' + tk + ' at ' + avg.toFixed(2) + '.' };
  }

  function borrow(s, amt) {
    if (!(amt > 0)) return { ok: false, msg: 'Enter an amount.' };
    const room = loanLimit(s) - s.loan;
    if (amt > room + 1e-9) return { ok: false, msg: 'The bank will lend ' + Math.max(0, room).toFixed(2) + 'M more against your holdings.' };
    s.loan += amt; s.cash += amt;
    return { ok: true, msg: 'Borrowed ' + amt.toFixed(2) + 'M at ' + (loanRate(s) * 100).toFixed(1) + '%.' };
  }
  function repay(s, amt) {
    amt = Math.min(amt, s.loan, s.cash);
    if (!(amt > 0)) return { ok: false, msg: 'Nothing to repay.' };
    s.loan -= amt; s.cash -= amt;
    return { ok: true, msg: 'Repaid ' + amt.toFixed(2) + 'M.' };
  }

  // ---------- tender offers ----------
  function bidTerms(s, tk, prem, target) {
    const c = co(s, tk); if (!c) return null;
    const base = c.undist > 0 ? c.undist : c.price;
    const px = base * (1 + prem);
    const need = Math.max(0, c.n * target - shares(s, tk));
    const cost = need * px;
    return { c: c, px: px, need: need, cost: cost, cap: dealDebtCapacity(s, c), share: sectorShare(s, c.sec, tk) };
  }

  const MIN_EQUITY = 0.3;
  function maxDealDebt(tm) { return Math.min(tm.cap, tm.cost * (1 - MIN_EQUITY)); }

  function bid(s, tk, prem, target, debtAmt) {
    const tm = bidTerms(s, tk, prem, target);
    if (!tm) return { ok: false, msg: 'No such company.' };
    const c = tm.c;
    if (s.bids.some(b => b.by === 'P' && b.tk === tk)) return { ok: false, msg: 'You already have an offer out for ' + c.name + '.' };
    if (c.bidCool > s.t) return { ok: false, msg: 'The board rejected you recently. You can return in ' + (c.bidCool - s.t) + ' months.' };
    if (!(prem >= 0) || prem > 1) return { ok: false, msg: 'Premium must be between 0% and 100%.' };
    if (tm.need <= 1e-7) return { ok: false, msg: 'You already hold that much.' };
    if (tm.share > ANTITRUST_SHARE) return { ok: false, msg: 'The competition regulator would block this. You would control ' + (tm.share * 100).toFixed(0) + '% of ' + SEC[c.sec].name + ' revenue. The limit is ' + (ANTITRUST_SHARE * 100) + '%.' };
    const rival = s.bids.find(b => b.by !== 'P' && b.tk === tk);
    if (rival && tm.px < rival.px * 1.03) return { ok: false, msg: rival.by + ' has offered ' + rival.px.toFixed(2) + ' a share. You must beat that by 3%.' };
    debtAmt = clamp(debtAmt || 0, 0, maxDealDebt(tm));
    const own = tm.cost - debtAmt;
    if (own > s.cash + 1e-9) return { ok: false, msg: 'You need ' + own.toFixed(2) + 'M of your own cash. You have ' + s.cash.toFixed(2) + 'M.' };
    if (!(c.undist > 0)) c.undist = c.price;
    s.cash -= own;
    s.bids.push({ by: 'P', tk: tk, prem: prem, px: tm.px, target: target, need: tm.need, debt: debtAmt, escrow: own, t: s.t });
    c.price = r2(Math.max(c.price, tm.px * 0.93));
    news(s, 'deal', 'You offer ' + tm.px.toFixed(2) + ' a share for ' + (target * 100).toFixed(0) + '% of ' + c.name + ', a ' + (prem * 100).toFixed(0) + '% premium. Holders answer at month end.');
    return { ok: true, msg: 'Offer lodged. Holders answer when the month ends.' };
  }

  function withdrawBid(s, tk) {
    const i = s.bids.findIndex(b => b.by === 'P' && b.tk === tk);
    if (i < 0) return { ok: false, msg: 'No offer to withdraw.' };
    const b = s.bids[i], fee = 0.005 * b.need * b.px;
    s.cash += b.escrow - fee; s.bids.splice(i, 1); s.rep = clamp(s.rep - 1, 0, 100);
    news(s, 'deal', 'You withdraw your offer for ' + co(s, tk).name + '. Advisers keep ' + fee.toFixed(2) + 'M.');
    return { ok: true, msg: 'Offer withdrawn.' };
  }

  function boardStance(s, c) {
    const d = c.defence + (c.distress > 0 ? -0.1 : 0);
    return d > 0.25 ? 'Hostile' : d > 0.1 ? 'Wary' : 'Receptive';
  }

  function removeCompany(s, c) {
    s.cos = s.cos.filter(x => x !== c);
    s.bids = s.bids.filter(b => { if (b.tk === c.tk && b.by === 'P') s.cash += b.escrow; return b.tk !== c.tk; });
    delete s.pos[c.tk];
  }

  function resolveBids(s) {
    const open = s.bids.slice(); s.bids = [];
    const keep = [];
    // player offers first: a higher player offer knocks out the rival's
    for (const b of open.filter(x => x.by === 'P')) {
      const c = co(s, b.tk); if (!c) { s.cash += b.escrow; continue; }
      const value = b.need * b.px;
      const hadRival = open.some(x => x.by !== 'P' && x.tk === b.tk);
      if (!hadRival && mcap(c) > 100 && c.distress === 0 && rnd(s) < 0.2) {
        const r = pick(s, RIVALS), px = b.px * (1 + U(s, 0.06, 0.14));
        s.cash += b.escrow - 0.005 * value; s.stats.lostBids++;
        keep.push({ by: r, tk: b.tk, px: px, t: s.t });
        c.price = r2(px * 0.96);
        news(s, 'bad', r + ' tops your offer for ' + c.name + ' at ' + px.toFixed(2) + ' a share. Beat it by 3% this month, or your shares are bought out at that price.');
        continue;
      }
      const fairPS = fairEquity(s, c) / c.n;
      let req = 0.22 + c.defence + clamp(0.5 * (fairPS / c.undist - 1), -0.1, 0.3)
        - (c.distress > 0 ? 0.1 : 0) + 0.06 * gauss(s) - (s.rep - 50) / 1000
        + (b.target >= 0.99 ? 0.03 : 0) - 0.3 * stake(s, c);
      req = Math.max(0.05, req);
      if (b.prem >= req) {
        const p = s.pos[b.tk] || (s.pos[b.tk] = newPos(c));
        p.sh += b.need; p.cost += value; p.dealDebt = num(p.dealDebt, 0) + b.debt; c.debt += b.debt; c.defence = 0; c.disclosed = true; c.undist = 0;
        // equity is worth less once the deal debt sits on the company
        c.price = r2(Math.max(0.05 * b.px, b.px * (b.target >= 0.99 ? 1 : 0.97) - b.debt / c.n));
        s.stats.takeovers++; s.rep = clamp(s.rep + 1, 0, 100);
        syncControl(s, 'tender');
        news(s, 'good', 'Holders accept. You now own ' + (p.sh / c.n * 100).toFixed(0) + '% of ' + c.name + (b.debt > 0 ? ', with ' + b.debt.toFixed(1) + 'M of deal debt on its books.' : '.'));
      } else {
        const fee = 0.005 * value;
        s.cash += b.escrow - fee; c.defence = Math.min(0.45, c.defence + 0.05); c.bidCool = s.t + 6; c.undist = 0;
        s.stats.lostBids++;
        news(s, 'bad', 'Holders of ' + c.name + ' reject your offer as too low. Advisers keep ' + fee.toFixed(2) + 'M. The board will not hear you for six months.');
      }
    }
    // rival offers lodged in earlier months complete now unless the player took the company
    for (const b of open.filter(x => x.by !== 'P')) {
      const c = co(s, b.tk); if (!c) continue;
      if (controlled(s, c)) { news(s, 'deal', b.by + ' drops the offer for ' + c.name + '.'); continue; }
      if (b.t >= s.t) { keep.push(b); continue; }
      const sh = shares(s, c.tk);
      if (sh > 0) { s.cash += sh * b.px; news(s, 'deal', b.by + ' takes ' + c.name + ' private at ' + b.px.toFixed(2) + '. You are paid ' + (sh * b.px).toFixed(2) + 'M for your shares.'); }
      else news(s, 'deal', b.by + ' takes ' + c.name + ' private at ' + b.px.toFixed(2) + ' a share.');
      removeCompany(s, c);
    }
    s.bids = keep.filter(b => co(s, b.tk));
  }


  // Direct takeover at an agreed price (used by the deal-table scenes).
  // Deal debt is borrowed by the target and used to buy back and retire shares from sellers, so the debt
  // lands on everyone's equity fairly. You pay the rest of the purchase from your own cash.
  function takeoverTerms(s, c, px, target, debtAmt) {
    const held = shares(s, c.tk), needOld = Math.max(0, c.n * target - held), cost = needOld * px;
    const debt = clamp(debtAmt || 0, 0, Math.min(dealDebtCapacity(s, c), cost * (1 - MIN_EQUITY)));
    const retire = debt / px, q = Math.max(0, target * (c.n - retire) - held);
    return { held: held, debt: debt, retire: retire, q: q, own: q * px };
  }
  function takeover(s, tk, px, target, debtAmt) {
    const c = co(s, tk); if (!c) return { ok: false, msg: 'No such company.' };
    const tm = takeoverTerms(s, c, px, target, debtAmt);
    if (tm.q <= 1e-7 && tm.retire <= 1e-9) return { ok: false, msg: 'You already hold that much.' };
    if (sectorShare(s, c.sec, tk) > ANTITRUST_SHARE) return { ok: false, msg: 'The competition regulator would block this.' };
    if (tm.own > s.cash + 1e-9) return { ok: false, msg: 'You need ' + tm.own.toFixed(2) + 'M of your own cash.' };
    const base = c.undist > 0 ? c.undist : c.price, nOld = c.n;
    s.cash -= tm.own;
    const p = s.pos[tk] || (s.pos[tk] = newPos(c));
    // a distressed company taken over by a buyer who reads the debt gets a fresh start: lenders extend, management changes, growth returns
    if (c.distress > 0) { c.distress = 0; c.debt *= 1 - TURNAROUND_DEBT; c.boost += TURNAROUND_BOOST; s.stats.turnarounds = (s.stats.turnarounds || 0) + 1; news(s, 'good', 'Lenders agree to extend at ' + c.name + ' now that you hold it. A turnaround begins.'); }
    p.sh += tm.q; p.cost += tm.own; p.dealDebt = num(p.dealDebt, 0) + tm.debt; c.n = nOld - tm.retire; c.debt += tm.debt; c.defence = 0; c.disclosed = true; c.undist = 0;
    // market value of what is left, plus a pop for the premium the new owner paid
    const eq = (base * nOld - px * tm.retire) / c.n, pop = clamp(0.5 * (px / base - 1), 0, 0.3);
    c.price = r2(Math.max(0.05 * px, eq * (1 + pop)));
    p.peak = Math.max(p.peak, c.price); c.ownedSince = s.t;
    c.payout = Math.max(c.payout, CONTROL_PAYOUT); c.baseMargin += CONTROL_MARGIN;
    if (controlled(s, c)) p.ctl = snapshot(s, c, p, 'takeover');   // the day control was taken: after the deal debt and the new price
    s.stats.takeovers++; s.rep = clamp(s.rep + 1, 0, 100);
    news(s, 'good', 'You take ' + (p.sh / c.n * 100).toFixed(0) + '% of ' + c.name + ' at ' + px.toFixed(2) + ' a share' + (tm.debt > 0 ? ', with ' + tm.debt.toFixed(1) + 'M of deal debt on its books.' : '.'));
    return { ok: true, msg: 'Taken.', own: tm.own, debt: tm.debt, need: tm.q, retire: tm.retire, cost: tm.own + tm.debt };
  }
  function rivalTakesPrivate(s, tk, by, px) {
    const c = co(s, tk); if (!c) return 0;
    const sh = shares(s, tk), got = sh * px; s.cash += got;
    news(s, 'deal', by + ' takes ' + c.name + ' private at ' + px.toFixed(2) + (sh > 0 ? '. You are paid ' + got.toFixed(2) + 'M for your shares.' : ' a share.'));
    removeCompany(s, c); return got;
  }

  // ---------- running a company you control ----------
  function needControl(s, tk) {
    const c = co(s, tk);
    if (!c || !controlled(s, c)) return { err: { ok: false, msg: 'You need more than 50% to give orders.' } };
    return { c: c };
  }
  function payFromCompany(c, amt) { c.cash -= amt; if (c.cash < 0) { c.debt -= c.cash; c.cash = 0; } }

  function setPayout(s, tk, p) {
    const r = needControl(s, tk); if (r.err) return r.err;
    r.c.payout = clamp(p, 0, 1);
    return { ok: true, msg: r.c.name + ' now pays out ' + (r.c.payout * 100).toFixed(0) + '% of profit.' };
  }
  function restructure(s, tk) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    if (s.t - c.restructT < 24) return { ok: false, msg: 'This company was restructured recently. Wait ' + (24 - (s.t - c.restructT)) + ' months.' };
    const cost = 0.04 * c.rev, gain = 0.015 + 0.015 * rnd(s);
    payFromCompany(c, cost); c.baseMargin += gain; c.growth -= 0.015; c.quality = clamp(c.quality - 0.08, 0.05, 0.98); c.restructT = s.t; s.rep = clamp(s.rep - 3, 0, 100);
    news(s, 'info', 'You cut costs at ' + c.name + '. One-off charge ' + cost.toFixed(1) + 'M. Margins should rise about ' + (gain * 100).toFixed(1) + ' points over the next year; growth slows.');
    return { ok: true, msg: 'Restructuring ordered.' };
  }
  function invest(s, tk) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    if (s.t - c.investT < 12) return { ok: false, msg: 'The last programme is still being absorbed. Wait ' + (12 - (s.t - c.investT)) + ' months.' };
    const cost = 0.08 * c.rev;
    payFromCompany(c, cost); c.boost += 0.03; c.investT = s.t;
    news(s, 'info', c.name + ' spends ' + cost.toFixed(1) + 'M on expansion. Growth rises for about three years.');
    return { ok: true, msg: 'Investment programme started.' };
  }
  function recap(s, tk, amt) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    const cap = dealDebtCapacity(s, c);
    if (!(amt > 0) || amt > cap + 1e-9) return { ok: false, msg: 'Lenders will add at most ' + cap.toFixed(1) + 'M of debt here right now.' };
    c.debt += amt; const mine = amt * stake(s, c); s.cash += mine; s.stats.divs += mine; addDiv(s, tk, mine);
    c.price = r2(Math.max(0.1 * c.price, c.price - amt / c.n));
    news(s, 'info', c.name + ' borrows ' + amt.toFixed(1) + 'M and pays it out as a special dividend. Your share is ' + mine.toFixed(1) + 'M.');
    return { ok: true, msg: 'You receive ' + mine.toFixed(2) + 'M.' };
  }
  function specialDividend(s, tk, amt) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    if (!(amt > 0) || amt > c.cash + 1e-9) return { ok: false, msg: 'The company holds ' + c.cash.toFixed(1) + 'M of cash.' };
    c.cash -= amt; const mine = amt * stake(s, c); s.cash += mine; s.stats.divs += mine; addDiv(s, tk, mine);
    c.price = r2(Math.max(0.1 * c.price, c.price - 0.5 * amt / c.n));
    return { ok: true, msg: 'Special dividend paid. You receive ' + mine.toFixed(2) + 'M.' };
  }
  function deleverage(s, tk, amt) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    amt = Math.min(amt, c.cash, c.debt);
    if (!(amt > 0)) return { ok: false, msg: 'No cash or no debt to repay.' };
    c.cash -= amt; c.debt -= amt;
    return { ok: true, msg: c.name + ' repays ' + amt.toFixed(1) + 'M of debt.' };
  }
  function seekBuyer(s, tk) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    if (c.quote && c.quote.t > s.t - 3) return { ok: false, msg: c.quote.t === s.t ? 'You have a quote this month already.' : 'Your banker needs ' + (3 - (s.t - c.quote.t)) + ' more months before going back to buyers.' };
    // buyers price off fair value, not off the last print, and mark down a company you bought only recently
    const ex = REG[s.reg].exit, held = s.t - (c.ownedSince == null ? -99 : c.ownedSince);
    const q = U(s, ex[0], ex[1]) + 0.1 * (c.quality - 0.5) - (held < FLIP_MONTHS ? FLIP_DISCOUNT : 0);
    c.quote = { t: s.t, px: r2(Math.max(0.01, fairEquity(s, c) / c.n * (1 + q))) };
    return { ok: true, msg: 'A buyer offers ' + c.quote.px.toFixed(2) + ' a share for the whole company. Good this month only.' };
  }
  function acceptBuyer(s, tk) {
    const r = needControl(s, tk); if (r.err) return r.err; const c = r.c;
    if (!c.quote || c.quote.t !== s.t) return { ok: false, msg: 'No live quote. Seek a buyer first.' };
    const got = shares(s, tk) * c.quote.px;
    s.cash += got; s.stats.sold++;
    news(s, 'good', 'You sell ' + c.name + ' for ' + c.quote.px.toFixed(2) + ' a share. ' + got.toFixed(1) + 'M reaches your account.');
    removeCompany(s, c);
    return { ok: true, msg: 'Sold. ' + got.toFixed(2) + 'M received.' };
  }
  function merge(s, tkA, tkB) {
    const ra = needControl(s, tkA); if (ra.err) return ra.err;
    const rb = needControl(s, tkB); if (rb.err) return rb.err;
    const a = ra.c, b = rb.c;
    if (a === b || a.sec !== b.sec) return { ok: false, msg: 'You can merge two companies you control in the same sector.' };
    const newSh = mcap(b) / a.price, mineB = stake(s, b);
    const rev = a.rev + b.rev;
    const syn = 0.015 * Math.min(a.rev, b.rev) / Math.max(a.rev, b.rev);
    a.baseMargin = (a.baseMargin * a.rev + b.baseMargin * b.rev) / rev + syn;
    a.margin = (a.margin * a.rev + b.margin * b.rev) / rev;
    a.growth = (a.growth * a.rev + b.growth * b.rev) / rev;
    a.quality = (a.quality * a.rev + b.quality * b.rev) / rev;
    a.rev = rev; a.debt += b.debt; a.cash += b.cash - 0.04 * Math.min(a.rev - b.rev, b.rev); a.n += newSh;
    if (a.cash < 0) { a.debt -= a.cash; a.cash = 0; }
    const pa = s.pos[a.tk], pb = s.pos[b.tk];
    pa.sh += newSh * mineB; pa.cost += pb.cost;
    pa.div = num(pa.div, 0) + num(pb.div, 0); pa.real = num(pa.real, 0) + num(pb.real, 0); pa.sold = num(pa.sold, 0) + num(pb.sold, 0); pa.dealDebt = num(pa.dealDebt, 0) + num(pb.dealDebt, 0);
    news(s, 'good', b.name + ' is merged into ' + a.name + '. Shared costs come out; margins should rise ' + (syn * 100).toFixed(1) + ' points.');
    removeCompany(s, b);
    delete pa.ctl; syncControl(s, 'merger');   // the merged company is a different business: a fresh baseline from the merger, and B's goes with it
    return { ok: true, msg: 'Merged into ' + a.name + '.' };
  }

  // ---------- month end ----------
  function stepCompany(s, c, mkt) {
    const sec = SEC[c.sec], R = REG[s.reg];
    const ss = (s.sectorShock && s.t < s.sectorShock.until && s.sectorShock.sec === c.sec) ? s.sectorShock : null;
    const ssG = ss ? clamp(ss.gDelta || 0, -0.15, 0.1) : 0;
    const ssM = ss ? clamp(ss.mDelta || 0, -0.25, 0.1) : 0;
    c.traded = 0;
    c.rev *= Math.exp((c.growth + c.boost + R.g * sec.cyc + ssG + BASE_GROWTH + (controlled(s, c) ? stewardship(s) * clamp(Math.sqrt(STEW_SIZE / Math.max(mcap(c), 1)), STEW_MIN, 1) : 0)) / 12 + 0.01 * gauss(s));
    c.boost *= 0.97;
    const target = c.baseMargin * clamp(1 + 6 * R.g * sec.cyc + ssM, 0.4, 2);
    c.margin += 0.08 * (target - c.margin) + 0.002 * gauss(s);
    const e = earnings(s, c) / 12;
    let div = 0;
    if (e > 0) { div = e * c.payout; c.cash += e - div; } else c.cash += e;
    if (c.cash < 0) { c.debt -= c.cash; c.cash = 0; }
    const mine = stake(s, c);
    if (div > 0 && mine > 0) { s.cash += div * mine; s.stats.divs += div * mine; addDiv(s, c.tk, div * mine); }
    if (!controlled(s, c) && !R.down) c.debt += 0.006 * c.rev * (1 - c.quality) * (s.reg === 'BOOM' ? 2 : 1);
    if (!controlled(s, c) && c.cash > 0.15 * c.rev && c.debt > 0) {
      const pay = Math.min(c.debt, 0.5 * (c.cash - 0.15 * c.rev)); c.cash -= pay; c.debt -= pay;
    }
    // price: pulled toward fair value, pushed by the market and by noise
    const bidOn = s.bids.some(b => b.tk === c.tk);
    if (!bidOn) {
      const lf = Math.log(fairEquity(s, c) / c.n);
      let lp = Math.log(Math.max(c.price, 0.01));
      lp += 0.10 * (lf - lp) + sec.beta * mkt + 0.05 * gauss(s);
      c.price = r2(Math.max(0.01, Math.exp(lp)));
    }
    c.hist.push(c.price); if (c.hist.length > 121) c.hist.shift();
    const h = c.hist, ago = h[Math.max(0, h.length - 13)];
    const score = 0.5 + 0.8 * (c.price / ago - 1) + 0.2 * s.sent + 0.05 * gauss(s);
    c.buyPct = clamp(c.buyPct + 0.3 * (score - c.buyPct), 0.05, 1);
    // distress
    const eb = ebit(c);
    if (e < 0 && c.debt > 6 * Math.max(eb, 0.001)) c.distress++; else c.distress = Math.max(0, c.distress - 1);
    if (c.distress === 3) news(s, 'bad', c.name + ' is losing money and cannot cover its interest. Lenders are circling.');
    const p = s.pos[c.tk];
    if (p) {
      if (c.price > p.peak) p.peak = c.price;
      const avgCost = p.cost / p.sh;
      if (p.peak > avgCost * 1.8) p.top = true;
      if (p.top && c.price < p.peak * 0.7) { s.disc.roundTrips++; p.top = false; p.peak = c.price; }
    }
    if (c.distress >= 6 && rnd(s) < (REG[s.reg].down || c.distress >= 12 ? 0.25 : 0.05)) {
      if (p) {
        news(s, 'bad', c.name + ' files for bankruptcy. Your ' + (mine * 100).toFixed(0) + '% stake is wiped out.');
        if (mine > 0.5) s.rep = clamp(s.rep - 10, 0, 100);
      } else news(s, 'bad', c.name + ' files for bankruptcy. Shareholders get nothing.');
      removeCompany(s, c);
    }
  }

  function randomEvent(s) {
    if (rnd(s) > 0.3 || !s.cos.length) return;
    const c = pick(s, s.cos), k = rnd(s);
    if (s.bids.some(b => b.tk === c.tk)) return;
    if (k < 0.3) {
      const up = rnd(s) < 0.5; c.margin *= up ? 1.15 : 0.85; c.price = r2(c.price * (up ? 1.08 : 0.9));
      news(s, up ? 'good' : 'bad', c.name + (up ? ' beats forecasts on stronger margins.' : ' warns on profit. Margins are under pressure.'));
    } else if (k < 0.4) {
      const held = !!s.pos[c.tk], prudent = s.loan <= 0.55 * loanLimit(s) + 1e-9;
      if (held && prudent && !c.auditWarn) {
        c.auditWarn = s.t; c.price = r2(c.price * 0.92);
        news(s, 'bad', 'Auditors flag accounting questions at ' + c.name + '. Shares slip 8%; a full restatement could follow.');
      } else {
        c.price = r2(c.price * 0.65); c.quality = Math.max(0.1, c.quality - 0.2); c.baseMargin *= 0.9; delete c.auditWarn;
        news(s, 'bad', 'Auditors find accounting problems at ' + c.name + '. The shares fall by a third.');
      }
    } else if (k < 0.6) {
      const sec = SEC[c.sec], up = rnd(s) < 0.4;
      s.cos.forEach(x => { if (x.sec === sec.id) x.baseMargin *= up ? 1.06 : 0.94; });
      news(s, 'macro', up ? 'Lawmakers ease rules for ' + sec.name + '. Margins across the sector should improve.' : 'New regulation hits ' + sec.name + '. Margins across the sector come under pressure.');
    } else if (k < 0.75) {
      const up = rnd(s) < 0.5;
      s.cos.forEach(x => { if (x.sec === 'ENR') x.margin *= up ? 1.25 : 0.8; if (x.sec === 'IND' || x.sec === 'CON') x.margin *= up ? 0.95 : 1.03; });
      news(s, 'macro', up ? 'Oil spikes on a supply shock. Energy profits jump; industry and consumer firms pay more.' : 'Oil slumps on a supply glut. Energy profits fall.');
    } else if (k < 0.9) {
      c.boost += 0.05; c.price = r2(c.price * 1.06);
      news(s, 'good', c.name + ' wins a large new contract. Growth should pick up.');
    } else {
      c.defence = Math.min(0.45, c.defence + 0.1);
      news(s, 'info', 'The board of ' + c.name + ' adopts a poison pill against unwanted bidders.');
    }
  }

  function rivalsAndListings(s) {
    for (const r of RIVALS) {
      if (s.deskMode) break;
      if (rnd(s) > 0.04) continue;
      const capLimit = 600 * Math.pow(1.008, s.t);
      const pool = s.cos.filter(c => !controlled(s, c) && !s.bids.some(b => b.tk === c.tk) && mcap(c) < capLimit && c.distress === 0);
      if (!pool.length) continue;
      let best = null;
      for (let i = 0; i < 4; i++) {
        const c = pick(s, pool), v = c.price / (fairEquity(s, c) / c.n);
        if (!best || v < best.v) best = { c: c, v: v };
      }
      const c = best.c, px = c.price * (1 + U(s, 0.25, 0.45));
      c.undist = c.price;
      s.bids.push({ by: r, tk: c.tk, px: px, t: s.t });
      c.price = r2(px * 0.96);
      news(s, 'deal', r + ' offers ' + px.toFixed(2) + ' a share for ' + c.name + (shares(s, c.tk) > 0 ? '. You hold shares: sell, wait for the payout, or outbid within a month.' : '. The deal closes in a month unless someone bids higher.'));
    }
    if (s.cos.length < 60 && rnd(s) < 0.35) {
      const c = newCompany(s); s.cos.push(c);
      news(s, 'info', c.name + ' (' + c.tk + ') lists on the exchange. ' + SEC[c.sec].name + ', market value ' + mcap(c).toFixed(0) + 'M.');
    }
  }

  function bankAndMargin(s) {
    if (s.loan > 0) {
      const due = s.loan * loanRate(s) / 12;
      s.cash -= due;
      if (s.cash < 0) { s.loan -= s.cash; s.cash = 0; }
    }
    const limit = loanLimit(s);
    if (s.loan > limit * (s.trigger || 1.3) + 1e-9) {
      const pay = Math.min(s.cash, s.loan); s.cash -= pay; s.loan -= pay;
      if (s.loan > loanLimit(s) + 1e-9) {
        s.stats.marginCalls++; s.rep = clamp(s.rep - 5, 0, 100);
        const list = Object.keys(s.pos).map(tk => co(s, tk)).filter(Boolean)
          .sort((a, b) => (controlled(s, a) - controlled(s, b)) || (shares(s, b.tk) * b.price - shares(s, a.tk) * a.price));
        let sold = 0;
        for (const c of list) {
          if (s.loan <= loanLimit(s) + 1e-9) break;
          const p = s.pos[c.tk], px = c.price * 0.93;
          const q = Math.min(p.sh, (s.loan - loanLimit(s)) / (px * 0.6) * 1.02 + 1e-6);
          const got = q * px; sold += got;
          const cost0 = p.cost;
          p.cost *= (p.sh - q) / p.sh; p.sh -= q; trackSale(p, cost0, got); if (p.sh < 1e-7) delete s.pos[c.tk];
          const use = Math.min(got, s.loan); s.loan -= use; s.cash += got - use;
          c.price = r2(Math.max(0.01, c.price * 0.97));
        }
        syncControl(s);
        news(s, 'bad', 'Margin call. The bank sells ' + sold.toFixed(1) + 'M of your shares at a 7% discount to cover the loan.');
        if (s.loan > s.cash + holdings(s).total + 1e-9) {
          s.over = 'bankrupt';
          news(s, 'bad', 'The bank calls the rest of the loan and there is nothing left to sell. Your fund is finished.');
        }
      }
    } else if (s.loan > limit + 1e-9) {
      news(s, 'bad', 'Your loan is above the bank\'s limit. Repay ' + (s.loan - limit).toFixed(1) + 'M or risk a forced sale if prices fall further.');
    }
  }

  function discipline(s, prevReg) {
    const n = nav(s);
    if (REG[s.reg].down && !REG[prevReg].down) {
      if (s.loan === 0 && s.cash >= 0.15 * n) { s.disc.dryGood++; s.rep = clamp(s.rep + 3, 0, 100); news(s, 'good', 'The cycle turns and you hold cash with no loan. Lenders notice. Reputation up.'); }
      else s.disc.dryMiss++;
    }
    if (s.loan > 0 && n > 0) {
      for (const tk in s.pos) {
        const c = co(s, tk);
        if (c && !controlled(s, c) && s.pos[tk].sh * c.price > 0.4 * n) { s.disc.concLev++; break; }
      }
    }
  }

  function step(s) {
    if (s.over === 'bankrupt') return s;
    const prev = s.reg;
    s.regLeft--;
    if (s.regLeft <= 0) {
      const nx = REG[s.reg].next; let x = rnd(s), chosen = Object.keys(nx)[0];
      for (const k in nx) { if (x < nx[k]) { chosen = k; break; } x -= nx[k]; }
      s.reg = chosen;
      const d = REG[chosen].dur; s.regLeft = d[0] + Math.floor(rnd(s) * (d[1] - d[0] + 1));
    }
    const R = REG[s.reg];
    s.rate = clamp(s.rate + R.rd + 0.01 * (0.035 - s.rate) + 0.0008 * gauss(s), 0.002, 0.14);
    s.spread += 0.3 * (R.sp - s.spread);
    s.sent = clamp(s.sent + 0.2 * (R.sent - s.sent) + 0.08 * gauss(s), -1.2, 1.2);
    s.regHist.push(s.reg);
    if (s.regHist.length > 3 && s.regHist[s.regHist.length - 4] !== s.regHist[s.regHist.length - 5] && s.regHist.length > 4)
      news(s, 'macro', 'Economists now call it: ' + houseView(s).toLowerCase() + '.');
    randomEvent(s);
    const mkt = 0.03 * gauss(s);
    const before = {}; s.cos.forEach(c => { before[c.tk] = c.price; });
    s.cos.slice().forEach(c => stepCompany(s, c, mkt));
    let sum = 0, cnt = 0;
    s.cos.forEach(c => { if (before[c.tk]) { sum += c.price / before[c.tk]; cnt++; } });
    if (cnt) s.idx = r2(s.idx * (sum / cnt));
    resolveBids(s);
    rivalsAndListings(s);
    bankAndMargin(s);
    syncControl(s);
    if (!s.deskMode) floorPrices(s);   // in the deal-table game the desk splits shares first and floors what is left
    s.t++;
    if (s.sectorShock && s.t >= s.sectorShock.until) s.sectorShock = null;
    discipline(s, prev);
    const n = nav(s);
    s.navHist.push(r2(n)); s.idxHist.push(s.idx);
    if (n <= 0 && !s.over) { s.over = 'bankrupt'; news(s, 'bad', 'Your fund has no capital left. The campaign is over.'); }
    while (s.mile < MILESTONES.length && n >= MILESTONES[s.mile][0]) {
      s.title = MILESTONES[s.mile][1]; s.rep = clamp(s.rep + 5, 0, 100);
      news(s, 'good', 'Net worth passes ' + MILESTONES[s.mile][0] + 'M. The press now calls you: ' + s.title + '.');
      s.mile++;
    }
    if (s.t === CAMPAIGN_MONTHS && !s.over) { s.over = 'done'; news(s, 'info', 'Ten years. The campaign is scored. You may keep playing.'); }
    return s;
  }

  function consensusRecord(s) {
    let n = 0, sum = 0;
    for (const b of s.disc.consensusBuys) {
      const c = co(s, b.tk); if (!c) continue;
      const age = s.t - b.t; if (age < 12) continue;
      const i = c.hist.length - 1 - (age - 12); if (i < 0) continue;
      sum += c.hist[i] / b.px - 1; n++;
    }
    return { buys: s.disc.consensusBuys.length, scored: n, avg: n ? sum / n : 0 };
  }

  function metrics(s, c) {
    const e = earnings(s, c), eb = ebit(c), cap = mcap(c), h = c.hist;
    return {
      mcap: cap, ebit: eb, earnings: e, pe: e > 0 ? cap / e : null,
      yield: e > 0 ? e * c.payout / cap : 0, lev: eb > 0 ? (c.debt - c.cash) / eb : null,
      m1: h.length > 1 ? c.price / h[h.length - 2] - 1 : 0,
      m12: h.length > 1 ? c.price / h[Math.max(0, h.length - 13)] - 1 : 0,
      stake: stake(s, c), controlled: controlled(s, c),
      analysts: clamp(Math.round(4 + 3 * Math.log10(Math.max(cap, 1))), 3, 30),
    };
  }

  // What a position has done, in plain figures. Pure reading of the state.
  function positionReport(s, tk) {
    const c = co(s, tk), p = s.pos[tk]; if (!c || !p) return null;
    const sh = num(p.sh, 0), cost = num(p.cost, 0), value = sh * c.price;
    const div = num(p.div, 0), real = num(p.real, 0), sold = num(p.sold, 0);
    const unreal = value - cost, invested = cost + sold;
    return {
      tk: tk, name: c.name, controlled: controlled(s, c), stake: stake(s, c), sh: sh, cost: cost, avg: sh > 0 ? cost / sh : 0, price: c.price, value: value,
      gain: unreal, gainPct: cost > 0 ? unreal / cost : 0, div: div, real: real, invested: invested,
      total: unreal + real + div, totalPct: invested > 0 ? (unreal + real + div) / invested : 0,
      dealDebt: num(p.dealDebt, 0), since: fin(p.track) ? p.track : null,
    };
  }

  // The scorecard for a company you control: the day control was taken against now, and where the return came from.
  // value of your stake = stake x (multiple x operating profit - net debt), with multiple = (market value + net debt) / operating profit.
  // The return table runs from the cash you paid to today and its total equals the holding's total return (positionReport.total):
  //   day-one cost of the deal (value of your stake on the day, minus the cash you paid for it: the premium and the deal debt on the share price)
  // + profit growth + change in the multiple + change in net debt (all at the opening stake, since control)
  // + dividends since control
  // + other (the rest, exactly: value of shares bought or issued since, cash paid for them, realised gains, dividends before control).
  // Baselines without a recorded cost (a loaded save) cannot run from the cash paid: they start at the baseline, and the total is since then.
  function scorecard(s, tk) {
    const c = co(s, tk), p = s.pos[tk]; if (!c || !p || !controlled(s, c)) return null;
    if (!validCtl(p.ctl)) return null;
    const b = p.ctl, f0 = b.sh / b.n, f1 = p.sh / c.n;
    const cap0 = b.price * b.n, cap1 = c.price * c.n, e0 = b.rev * b.margin, e1 = c.rev * c.margin, nd0 = b.debt - b.cash, nd1 = c.debt - c.cash;
    const v0 = b.sh * b.price, v1 = p.sh * c.price, dividends = Math.max(0, num(p.div, 0) - b.div0);
    const ev0 = cap0 + nd0, ev1 = cap1 + nd1, EPS_E = 1e-6;
    const clean = e0 > EPS_E && e1 > EPS_E && ev0 > 0 && ev1 > 0;
    const m0 = clean ? ev0 / e0 : null, m1 = clean ? ev1 / e1 : null;
    let profit = 0, mult, debtPart = -f0 * (nd1 - nd0);
    if (clean) { profit = f0 * m0 * (e1 - e0); mult = f0 * (m1 - m0) * e1; } else mult = f0 * (ev1 - ev0);   // no usable multiple: the whole move in enterprise value is shown as the multiple
    const stakeChg = (f1 - f0) * cap1;
    const rp = positionReport(s, tk), full = fin(b.cost) && b.how !== 'loaded';
    let dayOne = 0, other = stakeChg, total = v1 - v0 + dividends, totalPct = v0 > 0 ? total / v0 : 0;
    if (full) {
      dayOne = v0 - b.cost;
      other = stakeChg + (b.cost - num(p.cost, 0)) + num(p.real, 0) + b.div0;
      total = rp.total; totalPct = rp.totalPct;
    }
    const parts = { dayOne: dayOne, profit: profit, multiple: mult, netDebt: debtPart, dividends: dividends, other: other };
    return {
      tk: tk, name: c.name, how: b.how, since: b.t, loaded: b.how === 'loaded', full: full, paid: full ? b.cost : null,
      then: { rev: b.rev, margin: b.margin, ebit: e0, debt: b.debt, cash: b.cash, nd: nd0, lev: e0 > EPS_E ? nd0 / e0 : null, value: v0, stake: f0, mcap: cap0, mult: m0 },
      now: { rev: c.rev, margin: c.margin, ebit: e1, debt: c.debt, cash: c.cash, nd: nd1, lev: e1 > EPS_E ? nd1 / e1 : null, value: v1, stake: f1, mcap: cap1, mult: m1 },
      parts: parts, total: total, totalPct: totalPct, clean: clean,
      sum: dayOne + profit + mult + debtPart + dividends + other,
    };
  }

  const api = {
    newPos, trackSale, syncControl, upgrade, positionReport, scorecard, validCtl,
    BLOCKED_NAMES, MIN_PRICE, floorPrices, rescaleShares, diag,
    VERSION, CAMPAIGN_MONTHS, SECTORS, SEC, REG, MILESTONES, MONTH_LIQUIDITY, ANTITRUST_SHARE, MANDATORY_BID_AT,
    newGame, step, nav, holdings, escrow, loanLimit, loanRate, houseView, sectorShare, dealDebtCapacity,
    co, shares, stake, controlled, mcap, ebit, earnings, metrics, boardStance, bidTerms, maxDealDebt, consensusRecord, fmtSh,
    buy, sell, borrow, repay, bid, withdrawBid, takeover, rivalTakesPrivate,
    takeoverTerms, newCompany, addCompany, listSmall, rnd, gauss, U, pick, clamp, r2, RIVALS, news, fairEquity, removeCompany, payFromCompany, MIN_EQUITY,
    setPayout, restructure, invest, recap, specialDividend, deleverage, seekBuyer, acceptBuyer, merge,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
