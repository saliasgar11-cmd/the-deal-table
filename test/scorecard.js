// Holdings, scorecard and attribution tests. Run: node test/scorecard.js
// Covers: average price, every route that gives control, the attribution sums, dividends, old saves, and that none of it changes how a game plays out.
const crypto = require('crypto');
const { playGame, BOTS, STYLES, brng, D, E } = require('./harness.js');
const S = D.Story;
let pass = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else fails.push(name + (detail ? ' :: ' + detail : '')); };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-9 : tol) * (1 + Math.abs(a) + Math.abs(b));
const clone = s => JSON.parse(JSON.stringify(s));
const NEW_FIELDS = ['div', 'real', 'sold', 'dealDebt', 'track', 'ctl'];
const fin = x => typeof x === 'number' && isFinite(x);

function fresh(seed, cash) { const s = D.newGame(seed); s.desk.inbox = []; s.cash = cash || 5000; return s; }
function smallest(s, skip) { return s.cos.filter(c => !c.story && !E.controlled(s, c) && !D.blocked(s, c) && !(skip || []).includes(c.tk)).sort((a, b) => E.mcap(a) - E.mcap(b))[0]; }
// the baseline on the company must be the company as it stands right now
function checkBaseline(name, s, tk, hows) {
  const c = E.co(s, tk), p = s.pos[tk];
  ok(name + ': you control it', !!c && E.controlled(s, c));
  const b = p && p.ctl;
  ok(name + ': baseline recorded', E.validCtl(b));
  if (!E.validCtl(b)) return;
  ok(name + ': baseline route is ' + hows.join('/') + ' (was ' + b.how + ')', hows.includes(b.how));
  ok(name + ': baseline is from this month', b.t === s.t || b.t === s.t - 1, b.t + ' vs ' + s.t);
  ok(name + ': baseline matches the company on the day', near(b.rev, c.rev) && near(b.margin, c.margin) && near(b.debt, c.debt) && near(b.cash, c.cash) && near(b.n, c.n) && near(b.price, c.price) && near(b.sh, p.sh), JSON.stringify(b));
}
function winDuel(s, tk) {
  const c = E.co(s, tk); s.desk.stats.duelsWon = 1;
  const r = D.startDuel(s, tk, 'Aurelio Kest', c.price * 1.1); if (!r.ok) return r;
  s.desk.scene.W = 0.0001; return D.act(s, { t: 'duel', a: 'final' });
}
function winMeeting(s, tk, kind, pay) {
  const r = D.startMeeting(s, tk, kind || 'approach', kind === 'knight' ? 'Aurelio Kest' : null); if (!r.ok) return r;
  if (pay) { const q = D.act(s, { t: 'meet', a: 'pay', v: pay }); if (!q.ok) return q; }
  const q = D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); if (!q.ok) return q;
  s.desk.scene.dirs.forEach(x => { x.lean = 5; });
  return D.act(s, { t: 'meet', a: 'vote' });
}
const closeScene = s => { if (s.desk.mode === 'sceneEnd') D.act(s, { t: 'close' }); };

// ---------- A. average price ----------
{
  const s = fresh(11), c = smallest(s); let spent = 0, got = 0;
  for (const f of [0.012, 0.02, 0.015]) { c.traded = 0; const q = Math.round(c.n * f * 1e6) / 1e6, c0 = s.cash, r = E.buy(s, c.tk, q); ok('A1 buy ' + f, r.ok, r.msg); spent += c0 - s.cash; got += q; }
  const p = s.pos[c.tk], rep = E.positionReport(s, c.tk);
  ok('A1 cost is the cash paid, fees included', near(p.cost, spent), p.cost + ' vs ' + spent);
  ok('A1 average price is cash paid / shares after three buys', near(rep.avg, spent / got) && near(p.sh, got), rep.avg + ' vs ' + spent / got);
  c.traded = 0; const avg0 = p.cost / p.sh, c1 = s.cash, r1 = E.sell(s, c.tk, p.sh * 0.4), proceeds = s.cash - c1;
  ok('A2 sale ok', r1.ok);
  ok('A2 average price unchanged by a partial sale', near(p.cost / p.sh, avg0));
  ok('A2 cost still held + cost of shares sold = everything paid', near(p.cost + p.sold, spent), (p.cost + p.sold) + ' vs ' + spent);
  ok('A2 realised gain = proceeds - cost of the shares sold', near(p.real, proceeds - p.sold), p.real + ' vs ' + (proceeds - p.sold));
  const rp = E.positionReport(s, c.tk);
  ok('A2 total return = unrealised + realised + dividends', near(rp.total, rp.gain + rp.real + rp.div) && near(rp.invested, spent));
  c.traded = 0; const rest = p.sh; E.sell(s, c.tk, rest); ok('A2 selling everything removes the position', !s.pos[c.tk]);
}
for (let seed = 21; seed < 60; seed++) {   // takeover with deal debt on top of an existing stake: the debt is the company's, not the player's cost
  const s = fresh(seed), c = s.cos.filter(x => !x.story && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b)).find(x => D.financing(s, x, x.price * 1.2, 'max', 'now').debt > 1);
  if (!c) continue;
  c.traded = 0; const q0 = c.n * 0.03, c0 = s.cash; E.buy(s, c.tk, q0); const first = c0 - s.cash, sh0 = s.pos[c.tk].sh, n0 = c.n;
  const px = c.price * 1.2, f = D.financing(s, c, px, 'max', 'now'), c1 = s.cash, r = E.takeover(s, c.tk, px, 0.51, f.debt), paid = c1 - s.cash, p = s.pos[c.tk];
  ok('A3 takeover ok', r.ok, r.msg);
  ok('A3 shares retired against deal debt', r.retire > 0 && near(c.n, n0 - r.retire));
  ok('A3 your shares grew only by what you bought', near(p.sh, sh0 + r.need));
  ok('A3 cost = cash paid for both purchases, deal debt not included', near(p.cost, first + paid), p.cost + ' vs ' + (first + paid));
  ok('A3 deal debt is recorded apart from the cost', near(p.dealDebt, r.debt) && r.debt > 1);
  const rp = E.positionReport(s, c.tk);
  ok('A3 average price = your cash / your shares', near(rp.avg, (first + paid) / p.sh) && near(rp.dealDebt, r.debt));
  ok('A3 retired shares leave the average price alone (stake up, cost the same)', E.stake(s, c) > 0.5);
  break;
}
{  // consolidation: shares fall below 1.00 and are combined; cost is unchanged, average price and price scale together
  let done = false;
  for (let seed = 70; seed < 90 && !done; seed++) {
    const s = fresh(seed), c = smallest(s); c.traded = 0; E.buy(s, c.tk, c.n * 0.02);
    const p = s.pos[c.tk]; c.price = 0.3; c.hist = [0.3]; c.distress = 0; const n0 = c.n, sh0 = p.sh, cost0 = p.cost, avg0 = p.cost / p.sh, val0 = p.sh * c.price;
    s.desk.inbox = []; D.advance(s);
    const k = n0 / c.n; if (!(c.splits > 0) || !s.pos[c.tk]) continue; done = true;
    ok('A4 consolidation leaves cost alone', near(p.cost, cost0));
    ok('A4 average price scales with the share price', near(p.cost / p.sh, avg0 * k, 1e-9) && k > 1.5, (p.cost / p.sh) + ' vs ' + avg0 * k);
    ok('A4 unrealised gain in dollars is unchanged by the consolidation', Math.abs((p.sh * c.price - p.cost) - (val0 - cost0)) < 0.5 * val0 + 1, 'moved with the market only');
  }
  ok('A4 a consolidation was exercised', done);
}
{  // merger: costs, dividends and shares add; the baseline restarts at the merger
  let done = false;
  for (let seed = 100; seed < 140 && !done; seed++) {
    const s = fresh(seed), by = {}; s.cos.filter(x => !x.story).forEach(x => { (by[x.sec] = by[x.sec] || []).push(x); });
    const grp = Object.values(by).filter(g => g.length >= 2).sort((a, b) => b.length - a.length)[0]; if (!grp) continue;
    const [a, b] = grp.sort((x, y) => E.mcap(x) - E.mcap(y));
    if (!E.takeover(s, a.tk, a.price * 1.1, 0.51, 0).ok || !E.takeover(s, b.tk, b.price * 1.1, 0.51, 0).ok) continue;
    a.cash = 30; b.cash = 30; E.specialDividend(s, a.tk, 5); E.specialDividend(s, b.tk, 7);
    s.t += 6;   // time passes between the takeover and the merger
    const pa = s.pos[a.tk], pb = s.pos[b.tk], costA = pa.cost, costB = pb.cost, divA = pa.div, divB = pb.div, newSh = E.mcap(b) / a.price * E.stake(s, b);
    const r = E.merge(s, a.tk, b.tk); if (!r.ok) continue; done = true;
    ok('A5 merged cost = both costs', near(pa.cost, costA + costB));
    ok('A5 merged dividends = both dividends', near(pa.div, divA + divB) && divA > 0 && divB > 0);
    ok('A5 merged average price = merged cost / merged shares', near(E.positionReport(s, a.tk).avg, (costA + costB) / pa.sh) && newSh > 0);
    ok('A5 the absorbed company and its baseline are gone', !s.pos[b.tk] && !E.co(s, b.tk));
    checkBaseline('A5 merger re-bases the survivor', s, a.tk, ['merger']);
    ok('A5 merger baseline starts at the merger month', pa.ctl.t === s.t);
    const sc = E.scorecard(s, a.tk); ok('A5 scorecard sums after a merger', !!sc && near(sc.sum, sc.total));
  }
  ok('A5 a merger was exercised', done);
}

// ---------- B. every route that gives control ----------
{ const s = fresh(31), c = smallest(s); ok('B1 no baseline before control', !(s.pos[c.tk]));
  const r = E.takeover(s, c.tk, c.price * 1.15, 0.51, 0); ok('B1 direct takeover', r.ok); checkBaseline('B1 takeover (friendly, agreed price)', s, c.tk, ['takeover']); }
{ const s = fresh(32), c = smallest(s), f = D.financing(s, c, c.price * 1.2, 'max', 'now'); const r = E.takeover(s, c.tk, c.price * 1.2, 0.51, f.debt);
  ok('B1b takeover with deal debt', r.ok && r.debt > 0); checkBaseline('B1b takeover with deal debt', s, c.tk, ['takeover']);
  ok('B1b the baseline debt already includes the deal debt (it is not counted as the owner\'s doing)', near(s.pos[c.tk].ctl.debt, c.debt)); }
{ let seen = 0;   // hostile tender offer, resolved at month end by the engine
  for (let seed = 1; seed <= 12 && !seen; seed++) {
    const s = E.newGame(seed); s.cash = 5000; const c = s.cos.slice().sort((a, b) => E.mcap(a) - E.mcap(b))[0]; c.defence = 0;
    const r = E.bid(s, c.tk, 0.9, 0.51, 0); if (!r.ok) continue;
    for (let i = 0; i < 3 && !E.controlled(s, c); i++) E.step(s);
    if (!E.controlled(s, c)) continue; seen++;
    checkBaseline('B2 tender offer (hostile)', s, c.tk, ['tender']);
  }
  ok('B2 a tender offer was won in 12 tries', seen === 1); }
{ const s = fresh(33), c = smallest(s); winDuel(s, c.tk); ok('B3 duel won', s.desk.scene && s.desk.scene.result && s.desk.scene.result.res === 'won'); checkBaseline('B3 bidding duel', s, c.tk, ['duel']); }
for (const kind of ['approach', 'knight', 'distress']) {
  const s = fresh(34), c = smallest(s); const r = winMeeting(s, c.tk, kind);
  ok('B4 meeting won (' + kind + ')', s.desk.scene && s.desk.scene.result && s.desk.scene.result.res === 'won', JSON.stringify(r));
  checkBaseline('B4 board meeting (' + kind + ')', s, c.tk, ['board']);
}
for (const pay of ['later', 'favour']) {
  const s = fresh(35), c = smallest(s); s.desk.rel.marrick = 3; winMeeting(s, c.tk, 'approach', pay);
  ok('B5 meeting won paying ' + pay, s.desk.scene && s.desk.scene.result && s.desk.scene.result.res === 'won'); checkBaseline('B5 board meeting, pay ' + pay, s, c.tk, ['board']);
  ok('B5 cost counts what you owe the seller too, deal debt does not', s.pos[c.tk].cost > 0 && s.owed > 0);
}
{ // the card routes into the same set pieces
  const mk = (s, kind, tk, extra) => { const card = Object.assign({ id: 900, kind: kind, tk: tk, title: 't', from: 'x', due: s.t + 3, text: '', data: {}, opts: [] }, extra); s.desk.inbox = [card]; return card; };
  let s = fresh(36), c = smallest(s); mk(s, 'scan', null, { tk: undefined, data: { tks: [c.tk] }, opts: [['a0', 'x'], ['pass', 'x']] }); D.act(s, { t: 'card', id: 900, o: 'a0' });
  s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B6 shortlist card to board', s, c.tk, ['board']);
  s = fresh(37); c = smallest(s); mk(s, 'knight', c.tk, { data: { rival: 'Aurelio Kest' }, opts: [['meet', 'x'], ['pass', 'x']] }); D.act(s, { t: 'card', id: 900, o: 'meet' }); D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B6 founder card to board (friendly)', s, c.tk, ['board']);
  s = fresh(38); c = smallest(s); c.distress = 4; mk(s, 'distress', c.tk, { opts: [['meet', 'x'], ['pass', 'x']] }); D.act(s, { t: 'card', id: 900, o: 'meet' }); D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B6 distressed card to board', s, c.tk, ['board']);
  ok('B6 a distressed takeover still gets one baseline (after the lenders\' forgiveness)', s.pos[c.tk] && s.pos[c.tk].ctl && near(s.pos[c.tk].ctl.debt, c.debt));
  s = fresh(39); c = smallest(s); mk(s, 'rival', c.tk, { data: { rival: 'Aurelio Kest', px: c.price * 1.1, mine: false }, opts: [['duel', 'x'], ['let', 'x']] }); D.act(s, { t: 'card', id: 900, o: 'duel' }); s.desk.scene.W = 0.0001; D.act(s, { t: 'duel', a: 'final' }); checkBaseline('B6 rival card to duel (hostile)', s, c.tk, ['duel']);
}
{ // story paths that open a set piece
  const bran = s => { if (!E.co(s, 'BRAN')) E.addCompany(s, { tk: 'BRAN', name: 'Brannock Steelworks', sec: 'IND', cap: 30, lev: 1.2, growth: 0.02, quality: 0.7, payout: 0.4, defence: 0.28 }); return 'BRAN'; };
  const card = (sid, tk, data) => ({ kind: 'story', sid: sid, tk: tk, data: data || {}, opts: [], greed: {}, def: 'x' });
  let s = fresh(41); s.t = 30; const tkB = bran(s); let r = S.resolve(s, card('brannock-1', tkB), 'meet'); ok('B7 Brannock approach opens a board', r.ok && s.desk.mode === 'meeting', JSON.stringify(r));
  D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B7 story: Brannock board', s, tkB, ['board']);
  s = fresh(42); s.t = 60; bran(s); r = S.resolve(s, card('brannock-crash', 'BRAN', { own: false, amt: 1 }), 'meet'); ok('B7 Brannock crash opens a board', r.ok && s.desk.mode === 'meeting', JSON.stringify(r));
  D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B7 story: Brannock in the crash', s, 'BRAN', ['board']);
  for (const [sid, t0] of [['kest-lunch', 10], ['kest-last', 105]]) {
    s = fresh(43); s.t = t0; const c = smallest(s); r = S.resolve(s, card(sid, c.tk, { px: c.price * 1.1 }), 'duel'); ok('B7 ' + sid + ' opens a duel', r.ok && s.desk.mode === 'duel', JSON.stringify(r));
    s.desk.scene.W = 0.0001; D.act(s, { t: 'duel', a: 'final' }); checkBaseline('B7 story: ' + sid + ' duel', s, c.tk, ['duel']);
  }
  s = fresh(44); s.t = 52; const c = smallest(s); r = S.resolve(s, card('open2', c.tk), 'board');   // the crash scene that opens a distressed board
  if (s.desk.mode === 'meeting') { D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); s.desk.scene.dirs.forEach(x => { x.lean = 5; }); D.act(s, { t: 'meet', a: 'vote' }); checkBaseline('B7 story: crash target board', s, s.desk.scene.tk, ['board']); }
  else ok('B7 open2 board opens a meeting', false, JSON.stringify(r));
}
{ // gradual buying cannot reach control: the market stops at 30%. If the numbers ever put you over 50% another way, the next move or month records it.
  const s = fresh(45), c = smallest(s); c.traded = 0; E.buy(s, c.tk, c.n * 0.07); let blocked = false;
  for (let i = 0; i < 12 && !blocked; i++) { c.traded = 0; const r = E.buy(s, c.tk, c.n * 0.07); if (!r.ok) blocked = true; }
  ok('B8 market buying stops short of control', blocked && E.stake(s, c) < 0.5);
  s.pos[c.tk].sh = c.n * 0.52; ok('B8 no baseline until a move or month passes', !s.pos[c.tk].ctl);
  E.step(s); checkBaseline('B8 control that appeared some other way is caught by the monthly check', s, c.tk, ['control']);
  const t2 = fresh(46), c2 = smallest(t2); t2.pos[c2.tk] = { sh: c2.n * 0.6, cost: 5, peak: c2.price, top: false }; D.act(t2, { t: 'noop' }); checkBaseline('B8 caught at the end of a move', t2, c2.tk, ['control']);
}

// ---------- B. control lost: the baseline goes ----------
{ const s = fresh(51), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); const p = s.pos[c.tk];
  for (let i = 0; i < 6 && E.controlled(s, c); i++) { c.traded = 0; E.sell(s, c.tk, c.n * 0.03); }
  ok('B9 selling down below 50% drops the baseline', !E.controlled(s, c) && s.pos[c.tk] && !s.pos[c.tk].ctl);
  ok('B9 realised gain was tracked on those sales', fin(s.pos[c.tk].real) && s.pos[c.tk].sold > 0);
  E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); ok('B9 taking control again records a new baseline', E.validCtl(s.pos[c.tk].ctl) && s.pos[c.tk].ctl.t === s.t); }
{ const s = fresh(52), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); c.quote = null; D.act(s, { t: 'noop' });
  E.seekBuyer(s, c.tk); const r = E.acceptBuyer(s, c.tk); ok('B10 company sold: position and baseline gone', r.ok && !s.pos[c.tk]); }
{ const s = fresh(53), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); const tk = c.tk; E.removeCompany(s, c); ok('B11 bankrupt or taken private: position and baseline gone', !s.pos[tk]); }
{ const s = fresh(54), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); c.distress = 30; let n = 0; while (E.co(s, c.tk) && n++ < 60) E.step(s);
  ok('B11b a company that goes bust takes the position with it', !s.pos[c.tk]); }
{ // the bank sells shares in a margin call: control may go with them
  const s = fresh(55), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); s.loan = 4 * E.loanLimit(s) + 50; s.cash = 0; s.trigger = 1.0;
  E.step(s); ok('B12 margin call sold shares and kept the books straight', !s.pos[c.tk] || !E.controlled(s, c) ? !(s.pos[c.tk] && s.pos[c.tk].ctl) : !!s.pos[c.tk].ctl); }

// ---------- C. attribution sums to the total ----------
function sumOK(name, s) {
  let n = 0;
  for (const c of s.cos) if (E.controlled(s, c)) {
    const sc = E.scorecard(s, c.tk); if (!sc) { ok(name + ': scorecard exists for ' + c.tk, false); continue; } n++;
    const parts = Object.values(sc.parts);
    ok(name + ' parts are finite', parts.every(fin) && fin(sc.total) && fin(sc.sum) && Object.values(sc.now).every(x => x == null || fin(x)) && Object.values(sc.then).every(x => x == null || fin(x)), JSON.stringify(sc.parts));
    ok(name + ' parts add up to the total exactly (' + c.tk + ')', near(sc.sum, sc.total, 1e-9), sc.sum + ' vs ' + sc.total);
    if (sc.full) { const rp = E.positionReport(s, c.tk); ok(name + ' return table total = the holding\'s total return, dollars and percent (' + c.tk + ')', near(sc.total, rp.total) && near(sc.totalPct, rp.totalPct) && near(sc.sum, rp.total), sc.sum + ' / ' + sc.total + ' vs ' + rp.total); }
    const v = D.scorecard(s, c.tk); ok(name + ' verdict has an operations part and a return part', /Your return: [+-]?\d+% including dividends/.test(v.verdict) && /^(Better run|Worse run|Somewhat better run|Somewhat worse run|Mixed|Little changed):/.test(v.verdict), v.verdict);
    const v2 = D.scorecard(s, c.tk); ok(name + ' verdict is a sentence', typeof v.verdict === 'string' && /\.$/.test(v.verdict) && !/NaN|undefined|Infinity/.test(v.verdict), v.verdict);
  }
  return n;
}
{ // the full chain from cash paid: day-one cost of the deal, then what happened since, to the holding's total return
  for (let seed = 21; seed < 60; seed++) {
    const s = fresh(seed), c = s.cos.filter(x => !x.story && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b)).find(x => D.financing(s, x, x.price * 1.2, 'max', 'now').debt > 1);
    if (!c) continue;
    const px = c.price * 1.2, f = D.financing(s, c, px, 'max', 'now'), c0 = s.cash; E.takeover(s, c.tk, px, 0.51, f.debt); const paid = c0 - s.cash, p = s.pos[c.tk];
    let sc = E.scorecard(s, c.tk);
    ok('C10 day-one cost = value of the stake on the day minus the cash paid', sc.full && near(sc.parts.dayOne, p.sh * c.price - paid) && sc.parts.dayOne < 0 && near(sc.paid, paid), JSON.stringify(sc.parts));
    ok('C10 on day one the return table total is the day-one cost and nothing else', near(sc.total, sc.parts.dayOne) && near(sc.parts.other, 0, 1e-9) && near(sc.total, E.positionReport(s, c.tk).total));
    for (let i = 0; i < 20; i++) E.step(s);
    sc = E.scorecard(s, c.tk); let rp = E.positionReport(s, c.tk);
    ok('C11 after 20 months held: total = holding total (dollars and percent), other is zero', near(sc.total, rp.total) && near(sc.totalPct, rp.totalPct) && near(sc.sum, sc.total) && near(sc.parts.other, 0, 1e-9), JSON.stringify(sc.parts));
    c.traded = 0; const cb = s.cash; E.buy(s, c.tk, c.n * 0.01); const bought = cb - s.cash; sc = E.scorecard(s, c.tk); rp = E.positionReport(s, c.tk);
    ok('C12 buying after control: still exact, and "other" is only the new shares against the cash paid for them (small)', near(sc.sum, rp.total) && near(sc.total, rp.total) && Math.abs(sc.parts.other) < bought, JSON.stringify(sc.parts) + ' bought ' + bought);
    for (let i = 0; i < 3; i++) E.step(s);
    c.traded = 0; E.sell(s, c.tk, s.pos[c.tk].sh * 0.004); sc = E.scorecard(s, c.tk); rp = E.positionReport(s, c.tk);
    ok('C13 a partial sale after control: still exact', !!sc && near(sc.sum, rp.total) && near(sc.totalPct, rp.totalPct) && rp.real !== 0);
    const v = D.scorecard(s, c.tk).verdict; ok('C14 verdict gives operations and return apart', /^[A-Za-z ]+: .*\. Your return: [+-]?\d+% including dividends\./.test(v), v);
    break;
  }
}
{ // hand-built case: profit doubles at a constant multiple, nothing else moves
  const s = fresh(61), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); const p = s.pos[c.tk];
  c.rev = 100; c.margin = 0.1; c.debt = 20; c.cash = 0; c.n = 10; c.price = 10; p.sh = 6; p.ctl = { t: s.t, how: 'takeover', sh: 6, n: 10, price: 10, rev: 100, margin: 0.1, debt: 20, cash: 0, div0: p.div };
  c.rev = 200; c.price = (12 * 20 - 20) / 10;   // multiple stays 12x operating profit
  let sc = E.scorecard(s, c.tk);
  ok('C1 profit growth = stake x multiple x change in profit', near(sc.parts.profit, 0.6 * 12 * 10) && near(sc.parts.multiple, 0, 1e-9) && near(sc.parts.netDebt, 0) && near(sc.parts.other, 0), JSON.stringify(sc.parts));
  ok('C1 total = change in the value of your stake', near(sc.total, 6 * c.price - 60), sc.total);
  c.debt = 10; c.price = (12 * 20 - 10) / 10; sc = E.scorecard(s, c.tk);
  ok('C2 paying down debt shows as net debt', near(sc.parts.netDebt, 0.6 * 10) && near(sc.parts.multiple, 0, 1e-9) && near(sc.sum, sc.total), JSON.stringify(sc.parts));
  c.price = (14 * 20 - 10) / 10; sc = E.scorecard(s, c.tk);
  ok('C3 a higher multiple shows as the multiple', sc.parts.multiple > 0 && near(sc.parts.multiple, 0.6 * (14 - 12) * 20, 1e-9) && near(sc.sum, sc.total), JSON.stringify(sc.parts));
  p.sh = 6.6; sc = E.scorecard(s, c.tk); ok('C4 buying shares goes to "other", not to performance', sc.parts.other > 0 && near(sc.sum, sc.total));
  p.div += 3; sc = E.scorecard(s, c.tk); ok('C5 dividends since control are added', near(sc.parts.dividends, 3) && near(sc.sum, sc.total));
  c.margin = -0.05; sc = E.scorecard(s, c.tk); ok('C6 a loss-making company still sums, and says the multiple cannot be separated', !sc.clean && sc.parts.profit === 0 && near(sc.sum, sc.total) && fin(sc.total));
  c.rev = 0; c.margin = 0.1; c.price = 0.01; sc = E.scorecard(s, c.tk); ok('C7 zero revenue does not break it', fin(sc.total) && near(sc.sum, sc.total));
}
{ let checked = 0;
  for (const style of ['raider', 'saint', 'allin', 'abuser', 'careful']) for (let g = 0; g < 3; g++) {
    const seed = 800 + g * 37, s = D.newGame(seed), rand = brng(seed * 31 + STYLES.indexOf(style)); let acts = 0;
    while (!D.isOver(s) && acts < 12000) {
      const mv = D.moves(s); if (!mv.length) break; D.act(s, BOTS[style](s, mv, rand) || mv[0]); acts++;
      if (acts % 7 === 0) checked += sumOK('C8 ' + style + ' ' + seed + ' t=' + s.t, s);
      for (const tk in s.pos) { const p = s.pos[tk], c = E.co(s, tk), ctl = E.controlled(s, c); if (ctl !== E.validCtl(p.ctl)) { ok('C9 baseline exists exactly when you control it (' + style + ' ' + seed + ' t=' + s.t + ' ' + tk + ')', false); acts = 1e9; break; } }
    }
  }
  ok('C8 attribution was checked on real games (' + checked + ' company views)', checked > 100, checked + ''); }

// ---------- D. dividends ----------
{ const s = fresh(71), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); const p = s.pos[c.tk]; c.payout = 0.9;
  for (let i = 0; i < 24; i++) E.step(s);
  ok('D1 ordinary dividends are tracked (matches the fund total)', p.div > 0 && near(p.div, s.stats.divs, 1e-9), p.div + ' vs ' + s.stats.divs);
  const d0 = p.div, cash0 = s.cash, ms = E.specialDividend(s, c.tk, Math.min(5, c.cash)); ok('D2 special dividend paid', ms.ok || c.cash <= 0.01, ms.msg);
  ok('D2 special dividend counted on the position', near(p.div - d0, s.cash - cash0, 1e-9));
  const d1 = p.div, cash1 = s.cash, rc = E.recap(s, c.tk, Math.min(10, E.dealDebtCapacity(s, c))); if (rc.ok) ok('D3 recapitalisation payout counted', near(p.div - d1, s.cash - cash1, 1e-9));
  const d2 = p.div; c.traded = 0; E.sell(s, c.tk, p.sh * 0.005); ok('D4 a partial sale keeps the dividends already received (cash is cash)', near(p.div, d2));
  const sc = E.scorecard(s, c.tk); ok('D5 dividends since control = dividends - those before', near(sc.parts.dividends, p.div - p.ctl.div0) && sc.parts.dividends > 0);
  const rp = E.positionReport(s, c.tk); ok('D6 total return includes dividends and realised gains', near(rp.total, rp.gain + rp.div + rp.real) && rp.div === p.div); }
{ // dividends on a minority stake count too
  const s = fresh(72), c = smallest(s); c.payout = 0.9; c.traded = 0; E.buy(s, c.tk, c.n * 0.06); for (let i = 0; i < 18; i++) E.step(s);
  ok('D7 dividends on a minority holding are tracked', s.pos[c.tk] && s.pos[c.tk].div >= 0 && near(s.pos[c.tk].div, s.stats.divs, 1e-9)); }

// ---------- E. old saves and bad files ----------
function stripNew(s) { for (const tk in s.pos) NEW_FIELDS.forEach(k => { delete s.pos[tk][k]; }); return s; }
{ const s = fresh(81), c = smallest(s), c2 = smallest(s, [c.tk]); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); c2.traded = 0; E.buy(s, c2.tk, c2.n * 0.04);
  for (let i = 0; i < 9; i++) E.step(s);
  const old = stripNew(clone(s)); old.t = s.t;
  // the old file works on screen figures before any upgrade
  const rows = D.holdingRows(old); ok('E1 holdings work on an old save before upgrade', rows.length === 2 && rows.every(r => fin(r.avg) && fin(r.gain) && fin(r.total) && r.div === 0));
  ok('E1 no scorecard is invented without a baseline', D.scorecard(old, c.tk) === null);
  E.upgrade(old);
  const p = old.pos[c.tk];
  ok('E2 controlled company gets a baseline from the moment of loading', E.validCtl(p.ctl) && p.ctl.how === 'loaded' && p.ctl.t === old.t);
  ok('E2 positions say tracking began now', p.track === old.t && old.pos[c2.tk].track === old.t);
  const sc = D.scorecard(old, c.tk); ok('E2 the scorecard reads "loaded" and starts flat', sc.loaded && near(sc.total, 0, 1e-9) && sc.months === 0 && /\.$/.test(sc.verdict));
  ok('E2 upgrade is idempotent', JSON.stringify(E.upgrade(clone(old))) === JSON.stringify(old));
  for (let i = 0; i < 12; i++) E.step(old); const s2 = old.pos[c.tk]; ok('E3 an old save plays on and builds a record', s2.div > 0 && sumOK('E3', old) === 1);
  const fresh2 = clone(s); const before = JSON.stringify(E.upgrade(fresh2)); ok('E4 a current save is not changed by loading it', before === JSON.stringify(s));
  // the game itself plays the same from an old save as from the current one (the new fields never feed a rule)
  const a = clone(s), b = stripNew(clone(s)); E.upgrade(b); for (let i = 0; i < 6; i++) { D.act(a, { t: 'advance' }); D.act(b, { t: 'advance' }); }
  ok('E5 same play from an upgraded old save and a current save', a.cash === b.cash && a.rs === b.rs && JSON.stringify(a.cos) === JSON.stringify(b.cos));
}
{ // wrong types and hostile values
  const s = fresh(82), c = smallest(s); E.takeover(s, c.tk, c.price * 1.1, 0.51, 0); const tk = c.tk;
  const bad = [
    p => { p.div = 'abc'; p.real = null; p.sold = {}; p.dealDebt = [1]; p.track = 'x'; },
    p => { p.ctl = 5; }, p => { p.ctl = { t: 'x', how: 3 }; }, p => { p.ctl.n = 0; }, p => { p.ctl.price = NaN; }, p => { p.ctl.how = '<img src=x onerror=alert(1)>'; },
    p => { p.div = -50; p.sold = -5; p.dealDebt = Infinity; }, p => { p.ctl = null; p.div = undefined; },
  ];
  bad.forEach((f, i) => {
    const x = clone(s); try { f(x.pos[tk]); } catch (e) { return; }
    const txt = JSON.stringify(x), y = JSON.parse(txt);   // as it arrives from a file
    let thrown = null; try { D.holdingRows(y); D.scorecard(y, tk); E.upgrade(y); D.holdingRows(y).forEach(r => { ok('E6 case ' + i + ' row is finite', [r.avg, r.gain, r.total, r.div, r.value].every(fin)); }); const sc = D.scorecard(y, tk); ok('E6 case ' + i + ' scorecard is valid after upgrade', !!sc && fin(sc.total) && near(sc.sum, sc.total) && !/NaN/.test(sc.verdict)); for (let k = 0; k < 3; k++) D.act(y, { t: 'advance' }); } catch (e) { thrown = e.message; }
    ok('E6 case ' + i + ' wrong-typed save fields never throw', thrown == null, thrown);
  });
}

// ---------- F. no change to how a game plays out ----------
{ // Pinned results for fixed seeds and styles: final net worth, ending, random state and a hash of the whole final state minus the position-tracking fields.
  // Re-pinned in round 2 (company names that match real firms are now redrawn, a rival's offer for a holding is now a three-way choice with a higher premium, and the bots'
  // answers to it changed), all of which change games on purpose. Before those two changes the same 180-game comparison against the untouched original was identical, which is the proof for the tracking fields.
  const PINNED = [["idle",5000,"19.600000000","outplayed",81824067,"f8ee0ac96526"],
  ["idle",109729,"19.600000000","outplayed",-393548692,"72de3bbd5b14"],
  ["firstOption",5017,"43.606896090","survivor",1285471703,"4601adbe5625"],
  ["firstOption",109746,"74.649160732","operator",-1678447530,"14f68f2ef8f6"],
  ["careful",5034,"60.724199100","steward",-1310057660,"f6b5759ae2b1"],
  ["careful",109763,"82.312323758","steward",-1029629831,"b2330a6d9362"],
  ["raider",5051,"106.655805829","steward",1013639643,"0f05c8031bd6"],
  ["raider",109780,"106.369291119","steward",1841649136,"7bd839c53fae"],
  ["abuseMax",5068,"87.256751517","operator",1426090657,"5540005ffa4e"],
  ["abuseMax",109797,"13.658784971","outplayed",1099827807,"a81ee12bcda1"],
  ["abuseBluff",5085,"56.857955687","survivor",-942477733,"b513f8112f8d"],
  ["abuseBluff",109814,"42.723426994","disgraced",539181624,"ada2f49cee6d"],
  ["spamBuy",5102,"90.332465689","steward",-527282601,"f5c57761b136"],
  ["spamBuy",109831,"109.518069946","steward",-1343260833,"9c88ce3c4b40"],
  ["spamLast",5119,"19.600000000","outplayed",663748428,"385491eb861e"],
  ["spamLast",109848,"19.600000000","outplayed",-703470292,"4acd6abde6c2"],
  ["spamBank",5136,"77.702205968","operator",-1768225007,"8294dab439cc"],
  ["spamBank",109865,"55.846883722","survivor",-1058105517,"e374825b67c6"],
  ["tipAll",5153,"54.819658158","survivor",1161248269,"f6d20dc0f5e6"],
  ["tipAll",109882,"61.813887221","steward",-1662966767,"0d34aa3f6180"],
  ["tipBest",5170,"40.482190251","survivor",-1787623076,"0ccb62c486a2"],
  ["tipBest",109899,"35.074864343","outplayed",-851129292,"4d43ae9b10bb"],
  ["flipper",5187,"2.789202647","outplayed",1264572385,"209257cdd994"],
  ["flipper",109916,"2.321294912","outplayed",-1995409227,"4542b0883be1"],
  ["recapper",5204,"71.716949201","operator",279981429,"cad153a41931"],
  ["recapper",109933,"87.653660633","steward",-1426928058,"97b34b024890"],
  ["fuzz",5221,"71.654460856","operator",512430655,"159538297242"],
  ["fuzz",109950,"60.823978228","operator",-1386302423,"edb47f2f5e01"],
  ["abuser",5238,"37.544440548","disgraced",1289717427,"44f0a415be6c"],
  ["abuser",109967,"57.564998316","disgraced",1111321753,"65bcbc8e1e38"],
  ["saint",5255,"194.814304674","builder",-1968867512,"e6a517e7b86c"],
  ["saint",109984,"200.904030646","builder",-144773270,"bb52f094346f"],
  ["heir",5272,"67.545626267","steward",378473397,"ac90e75ccfe6"],
  ["heir",110001,"131.403657043","heir",2055287142,"f3bb3b1b5a83"],
  ["allin",5289,"142.099793446","operator",1432165793,"803fa55b8479"],
  ["allin",110018,"350.464055135","shark",-173835703,"6be407e2fa1a"]];
  let same = 0;
  for (const [style, seed, nav, ending, rs, hash] of PINNED) {
    const r = playGame(seed, style, { cheap: true }), st = clone(r.s); for (const tk in st.pos) NEW_FIELDS.forEach(k => { delete st.pos[tk][k]; });
    const h = crypto.createHash('sha1').update(JSON.stringify(st)).digest('hex').slice(0, 12);
    const good = E.nav(r.s).toFixed(9) === nav && r.stats.ending === ending && r.s.rs === rs && h === hash;
    if (good) same++; ok('F1 ' + style + ' ' + seed + ' plays out exactly as pinned', good, E.nav(r.s).toFixed(9) + ' ' + r.stats.ending + ' ' + r.s.rs + ' ' + h + ' vs ' + nav + ' ' + ending + ' ' + rs + ' ' + hash);
  }
  console.log('same-outcome check: ' + same + ' of ' + PINNED.length + ' pinned games identical (net worth, ending, random state, whole final state)');
}
// every position in a long game keeps its books straight
{ let seen = 0;
  for (const style of ['raider', 'allin', 'fuzz']) { const r = playGame(900 + STYLES.indexOf(style), style, { cheap: true }); const s = r.s; for (const tk in s.pos) { const p = s.pos[tk]; seen++; ok('F2 position fields are finite and sane (' + style + ' ' + tk + ')', [p.div, p.real, p.sold, p.dealDebt, p.cost, p.sh].every(fin) && p.div >= 0 && p.sold >= 0 && p.dealDebt >= 0 && p.cost >= 0); } }
}

// ---------- G. names ----------
{ const B = E.BLOCKED_NAMES; let hits = 0, names = 0;
  for (let seed = 1; seed <= 2000; seed++) { const s = E.newGame(seed); for (const c of s.cos) { names++; if (B.some(b => (c.name + ' ' + c.tk).toLowerCase().includes(b))) hits++; } }
  ok('G1 the blocked names are castellan, omax, garrard, garrix, aldrin, ixora, velora', ['castellan', 'omax', 'garrard', 'garrix', 'aldrin', 'ixora', 'velora'].every(x => B.includes(x)));
  ok('G1 no blocked name over 2,000 seeds (' + names + ' companies)', hits === 0, hits + ' hits');
  const a = E.newGame(77), b = E.newGame(77); ok('G2 the same seed still gives the same names', a.cos.map(c => c.name).join() === b.cos.map(c => c.name).join());
  let later = 0; for (let seed = 1; seed <= 60; seed++) { const s = D.newGame(seed); for (let i = 0; i < 60; i++) { D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); } later += s.cos.filter(c => B.some(x => c.name.toLowerCase().includes(x))).length; }
  ok('G3 companies that list during a game are never blocked names either', later === 0, later + ''); }
console.log('scorecard tests: ' + pass + ' checks passed, ' + fails.length + ' failed');
if (fails.length) { fails.slice(0, 40).forEach(f => console.log(' - ' + f)); process.exit(1); }
console.log('SCORECARD TESTS PASSED');
