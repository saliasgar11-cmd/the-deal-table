// Takeover path check: a bot that saves cash and bids for small companies, then runs them.
const E = require('../engine.js');
const rows = [];
for (let seed = 1; seed <= 10; seed++) {
  const s = E.newGame(seed * 104729); const log = {};
  const act = (k, r) => { log[k + (r.ok ? '+' : '-')] = (log[k + (r.ok ? '+' : '-')] || 0) + 1; return r; };
  for (let m = 0; m < E.CAMPAIGN_MONTHS && s.over !== 'bankrupt'; m++) {
    const small = s.cos.filter(c => !E.controlled(s, c) && c.distress === 0 && c.bidCool <= s.t).sort((a, b) => E.mcap(a) - E.mcap(b));
    for (const c of small.slice(0, 15)) {
      const prem = 0.3 + 0.1 * (m % 3), tm = E.bidTerms(s, c.tk, prem, 0.51), debt = E.maxDealDebt(tm);
      if (tm.cost - debt <= s.cash * 0.9) { act('bid', E.bid(s, c.tk, prem, 0.51, debt)); break; }
    }
    const mine = s.cos.filter(c => E.controlled(s, c));
    for (const c of mine) {
      act('payout', E.setPayout(s, c.tk, 0.9));
      if (m % 30 === 0) act('restr', E.restructure(s, c.tk));
      if (m % 40 === 7) act('invest', E.invest(s, c.tk));
      if (m % 36 === 5) act('recap', E.recap(s, c.tk, E.dealDebtCapacity(s, c) * 0.5));
      if (m % 50 === 9 && c.cash > 1) act('special', E.specialDividend(s, c.tk, c.cash * 0.5));
      if (m % 60 === 11) act('delev', E.deleverage(s, c.tk, c.cash));
      if (m % 90 === 44) { if (act('quote', E.seekBuyer(s, c.tk)).ok) act('sold', E.acceptBuyer(s, c.tk)); }
    }
    const bySec = {}; mine.forEach(c => { if (E.co(s, c.tk)) (bySec[c.sec] = bySec[c.sec] || []).push(c); });
    for (const k in bySec) if (bySec[k].length > 1) act('merge', E.merge(s, bySec[k][0].tk, bySec[k][1].tk));
    const room = E.loanLimit(s) * 0.4 - s.loan; if (room > 1) act('borrow', E.borrow(s, room));
    E.step(s);
    if (!isFinite(E.nav(s))) throw new Error('nav NaN seed ' + seed + ' m ' + m);
    for (const c of s.cos) if (!isFinite(c.price + c.rev + c.debt + c.cash + c.n) || c.debt < -1e-6 || c.cash < -1e-6) throw new Error('bad company ' + JSON.stringify(c).slice(0, 300));
    for (const tk in s.pos) { const c = E.co(s, tk); if (!c) throw new Error('orphan position ' + tk); if (s.pos[tk].sh > c.n * 1.0001) throw new Error('overowned ' + tk); }
  }
  rows.push({ seed, months: s.t, nav: +E.nav(s).toFixed(0), over: s.over, title: s.title, rep: s.rep, took: s.stats.takeovers, lost: s.stats.lostBids, mc: s.stats.marginCalls, own: s.cos.filter(c => E.controlled(s, c)).length, log: Object.entries(log).map(e => e.join('')).join(' ') });
}
console.table(rows);
