// Bot plays full campaigns to check the engine holds together. Run: node test/sim.js
const E = require('../engine.js');
function play(seed, style) {
  const s = E.newGame(seed);
  let bad = 0;
  for (let m = 0; m < E.CAMPAIGN_MONTHS && s.over !== 'bankrupt'; m++) {
    if (style !== 'idle') {
      const list = s.cos.map(c => ({ c, x: E.metrics(s, c) })).filter(o => o.x.pe && o.x.pe > 0 && !o.c.distress).sort((a, b) => a.x.pe - b.x.pe);
      // sell what got expensive
      for (const tk of Object.keys(s.pos)) { const c = E.co(s, tk), x = E.metrics(s, c); if (!x.controlled && (!x.pe || x.pe > 22)) E.sell(s, tk, Math.min(s.pos[tk].sh, c.n * 0.07)); }
      for (const o of list.slice(0, 6)) {
        const budget = Math.min(s.cash * 0.3, E.nav(s) * 0.15);
        const q = Math.min(budget / o.c.price, o.c.n * 0.05);
        if (q > 0 && E.stake(s, o.c) < 0.2) E.buy(s, o.c.tk, q);
      }
      if (style === 'raider') {
        if (m % 6 === 0) for (const o of list.slice(0, 10)) {
          const tm = E.bidTerms(s, o.c.tk, 0.35, 0.51); const debt = E.maxDealDebt(tm);
          if (tm.cost - debt < s.cash * 0.8) { E.bid(s, o.c.tk, 0.35, 0.51, debt); break; }
        }
        for (const tk of Object.keys(s.pos)) { const c = E.co(s, tk); if (E.controlled(s, c)) { E.setPayout(s, tk, 0.8); if (m % 24 === 0) E.restructure(s, tk); } }
        const room = E.loanLimit(s) * 0.5 - s.loan; if (room > 1) E.borrow(s, room);
      }
    }
    E.step(s);
    for (const c of s.cos) if (!isFinite(c.price) || !isFinite(c.rev) || !isFinite(c.debt) || c.price <= 0) bad++;
    if (!isFinite(E.nav(s))) bad++;
  }
  return { s, bad };
}
for (const style of ['idle', 'value', 'raider']) {
  const rows = [];
  for (let seed = 1; seed <= 12; seed++) {
    const { s, bad } = play(seed * 7919, style);
    const nk = s.news.filter(n => /bankruptcy/.test(n.text)).length, priv = s.news.filter(n => /private/.test(n.text)).length;
    rows.push({ seed, months: s.t, nav: +E.nav(s).toFixed(1), idx: s.idx, over: s.over, cos: s.cos.length, bankr: nk, priv, take: s.stats.takeovers, lost: s.stats.lostBids, mc: s.stats.marginCalls, bad, save: Math.round(JSON.stringify(s).length / 1024) + 'k' });
  }
  console.log('== ' + style); console.table(rows);
}
const { s } = play(42, 'idle');
const regs = {}; s.regHist.forEach(r => regs[r] = (regs[r] || 0) + 1); console.log(regs, 'rate', s.rate.toFixed(3));
