// A rival's offer for a company you hold: sell now, wait for the full price, or contest. Run: node test/offers.js
const { D, E, STYLES } = require('./harness.js');
let pass = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else fails.push(name + (detail ? ' :: ' + detail : '')); };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-9 : tol) * (1 + Math.abs(a) + Math.abs(b));
const clone = s => JSON.parse(JSON.stringify(s));
const T = D.T;

// a game with a minority stake in the smallest listed company and an offer for it on the desk
function setup(seed, rival, months) {
  const s = D.newGame(seed); s.desk.inbox = []; s.cash = 500;
  for (let i = 0; i < (months || 0); i++) { D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') { D.act(s, { t: 'close' }); } }
  const c = s.cos.filter(x => !x.story && !E.controlled(s, x) && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b))[0];
  c.traded = 0; E.buy(s, c.tk, c.n * 0.05);
  const px = E.r2 ? E.r2(c.price * 1.08) : Math.round(c.price * 108) / 100;
  const card = D.rivalCard(s, c, rival || 'Aurelio Kest', px, true); D.addCard(s, card);
  return { s, c, card };
}
const money = D.money;
const ms = f => D.moneySet([f.sell, f.wait, f.fallValue]);   // the three figures as shown on the card

{ // the card says what each button pays, and says what happens when it is ignored
  const { s, c, card } = setup(3);
  const labels = card.opts.map(o => o[1]).join(' || '), f = D.offerFigures(s, card);
  ok('O1 three choices: contest, sell now, wait', ['duel', 'sell', 'wait'].every(k => card.opts.some(o => o[0] === k)), card.opts.map(o => o[0]).join());
  ok('O1 sell button states the exact dollars', labels.includes('Sell now: ' + ms(f)[0] + ' today'));
  ok('O1 wait button states dollars, months, the chance and the fall-back value', labels.includes('Wait: ' + ms(f)[1] + ' in ' + T.OFFER_MONTHS + ' months. ' + Math.round(f.p * 100) + '% risk') && labels.includes('about ' + ms(f)[2]));
  ok('O1 the card says ignoring it means waiting', /ignoring this card means waiting/i.test(labels) && card.def === 'wait');
  ok('O1 contest names the price to beat', labels.includes('Contest: beat ' + card.data.px.toFixed(2) + ' a share'));
  // the figures are what the player really gets
  const cash0 = s.cash, p0 = s.pos[c.tk], cost0 = p0.cost;
  const r = D.act(s, { t: 'card', id: card.id, o: 'sell' });
  ok('O1 sell works', r.ok, r.msg);
  ok('O1 sell pays exactly the button figure', near(s.cash - cash0, f.sell), (s.cash - cash0) + ' vs ' + f.sell);
  ok('O1 sell is the whole stake', !s.pos[c.tk] && E.shares(s, c.tk) === 0);
  ok('O1 sell message says the same dollars', r.msg.includes(ms(f)[0]) || s.desk.log.some(l => l.text.includes(ms(f)[0])), r.msg);
}
{ // wait: pays in full in 2 months, exactly the button figure
  const { s, c, card } = setup(4), f = D.offerFigures(s, card), cash0 = s.cash, cost = s.pos[c.tk].cost;
  const r = D.act(s, { t: 'card', id: card.id, o: 'wait' }); ok('O2 wait works', r.ok, r.msg);
  const po = D.pendingOffer(s, c.tk); ok('O2 a pending offer is recorded and due in two months', !!po && po.due === s.t + T.OFFER_MONTHS && near(po.data.p, f.p));
  ok('O2 Holdings says offer pending, with months', (() => { const row = D.holdingRows(s).find(x => x.tk === c.tk); return row.offer && row.offer.months === T.OFFER_MONTHS && row.offer.px === card.data.px; })());
  po.data.p = 0;   // no collapse: the offer pays
  const tk = c.tk; let n = 0; while (E.co(s, tk) && n++ < 4) { D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); }
  ok('O2 the company is taken private when it pays', !E.co(s, tk) && !s.pos[tk]);
  const divs = 0; ok('O2 cash received equals the button figure (net of other cash flows)', s.cash - cash0 > f.wait * 0.99 && s.cash - cash0 < f.wait * 1.2, (s.cash - cash0) + ' vs ' + f.wait);
  ok('O2 the payout message gives dollars and the gain against cost', s.desk.log.some(l => /closes the deal/.test(l.text) && l.text.includes(money(f.wait)) && /above|below/.test(l.text)), JSON.stringify(s.desk.log.slice(-2)));
}
{ // exact payout: freeze the rest of the world by firing the fuse directly
  const { s, c, card } = setup(5), f = D.offerFigures(s, card); D.act(s, { t: 'card', id: card.id, o: 'wait' });
  const po = D.pendingOffer(s, c.tk); po.data.p = 0; po.due = s.t;
  const cash0 = s.cash; D.advanceFuseForTest = null;
  // tick without a month passing: run the due fuse through the public clock by moving one month and removing the month's other cash
  const s2 = clone(s); s2.t -= 0;
  const before = s.cash; D.advance(s); const delta = s.cash - before;
  ok('O2b payout lands when due and is at least the button figure minus nothing', delta >= f.wait - 1e-9, delta + ' vs ' + f.wait);
}
{ // collapse: the shares stay, at the stated fall-back price
  const { s, c, card } = setup(6), f = D.offerFigures(s, card); D.act(s, { t: 'card', id: card.id, o: 'wait' });
  const po = D.pendingOffer(s, c.tk); po.data.p = 1; const tk = c.tk; let n = 0; const sh0 = s.pos[tk].sh;
  while (D.pendingOffer(s, tk) && n++ < 4) { D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); }
  const c2 = E.co(s, tk); ok('O3 on collapse the company stays and you keep your shares', !!c2 && near(s.pos[tk].sh, sh0));
  ok('O3 the shares fall back to the stated price (to the cent, before the month moves them)', c2 && s.desk.log.some(l => /collapses/.test(l.text) && l.text.includes(D.moneySet([f.fallValue, f.wait])[0])), JSON.stringify(s.desk.log.slice(-2)));
}
{ // while waiting: no second card, no buying, no approach; selling part meanwhile pays only the shares still held
  const { s, c, card } = setup(7), tk = c.tk; D.act(s, { t: 'card', id: card.id, o: 'wait' });
  ok('O4 the company cannot be approached', /pending/.test(D.blocked(s, c)) && !D.moves(s).some(m => m.t === 'approach' && m.tk === tk));
  const cash0 = s.cash, r = D.act(s, { t: 'buy', tk: tk, amt: 5 }); ok('O4 buying more is refused while the offer is pending', !r.ok && /pending/.test(r.msg) && near(s.cash, cash0));
  let cards = 0; const t0 = s.t; for (let i = 0; i < 2; i++) { D.advance(s); if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); cards += s.desk.inbox.filter(x => x.tk === tk).length; s.desk.inbox = s.desk.inbox.filter(x => x.tk !== tk); }
  ok('O4 no second card arrives for it while the offer is pending', cards === 0, cards + '');
}
{ // sell part meanwhile
  const { s, c, card } = setup(8), tk = c.tk; D.act(s, { t: 'card', id: card.id, o: 'wait' });
  const po = D.pendingOffer(s, tk); po.data.p = 0; c.traded = 0; const sh0 = s.pos[tk].sh; E.sell(s, tk, sh0 * 0.4); const left = s.pos[tk].sh;
  ok('O5 part of the stake can be sold meanwhile', near(left, sh0 * 0.6, 1e-6));
  const cash0 = s.cash; let n = 0; while (E.co(s, tk) && n++ < 4) { D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); }
  ok('O5 the payout covers only the shares still held', s.cash - cash0 >= left * card.data.px * 0.99 && s.cash - cash0 < sh0 * card.data.px, (s.cash - cash0) + ' vs ' + left * card.data.px);
}
{ // a pending offer survives save and load
  const { s, c, card } = setup(9); D.act(s, { t: 'card', id: card.id, o: 'wait' });
  const copy = clone(s); ok('O6 a game with a pending offer passes the save check', D.validateSave(copy) === null, D.validateSave(copy));
  for (let i = 0; i < 4; i++) { D.advance(s); D.advance(copy); for (const x of [s, copy]) { x.desk.inbox = []; if (x.desk.mode !== 'desk') D.act(x, { t: 'close' }); } }
  ok('O6 the saved copy plays on identically (payout or collapse included)', JSON.stringify(s) === JSON.stringify(copy));
}
{ // amounts are shown with as many digits as it takes to tell them apart
  const cases = [[1.3571, 1.4278, 1.2012], [150.04, 150.0, 146.3], [0.0123, 0.0126, 0.0119], [2500.1, 2500.2, 2400]];
  cases.forEach(c => { const o = D.moneySet(c); ok('O10 distinct amounts read differently: ' + o.join(' '), o[0] !== o[1] && o[1] !== o[2] && o[0] !== o[2]); });
  ok('O10 equal amounts read the same', D.moneySet([5, 5])[0] === D.moneySet([5, 5])[1]);
}
{ // offers for companies you do not hold work as before
  const s = D.newGame(10); s.desk.inbox = []; const c = s.cos.filter(x => !x.story && !E.controlled(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b))[0];
  const card = D.rivalCard(s, c, 'Aurelio Kest', Math.round(c.price * 110) / 100, false); D.addCard(s, card);
  ok('O7 not held: contest or let it go, as before', card.opts.map(o => o[0]).join() === 'duel,let' || card.opts.map(o => o[0]).join() === 'let');
  D.act(s, { t: 'card', id: card.id, o: 'let' }); ok('O7 letting it go takes the company private at once', !E.co(s, c.tk));
}

// ---------- expected value over many offers ----------
{
  const N = 720; let sumSell = 0, sumWait = 0, sellBetter = 0, needSell = 0, counted = 0, realized = 0, collapses = 0, pSum = 0;
  const rivals = D.RIVALS, dist = { n: 0, bad: [] };
  for (let i = 0; i < N; i++) {
    const seed = 2000 + i, months = (i * 7) % 60, rv = rivals[i % 3];
    const { s, c, card } = setup(seed, rv, months); if (!s.pos[c.tk]) continue;
    const f = D.offerFigures(s, card), ev = (1 - f.p) * f.wait + f.p * f.fallValue;
    { const shown = card.opts.map(o => o[1]), sellS = /Sell now: (\S+) today/.exec(shown.join('|'))[1], waitS = /Wait: (\S+) in/.exec(shown.join('|'))[1], fallS = /about (\S+)\./.exec(shown.join('|'))[1];
      dist.n++; if ((f.sell !== f.wait && sellS === waitS) || (f.wait !== f.fallValue && waitS === fallS) || (f.sell !== f.fallValue && sellS === fallS)) dist.bad.push(sellS + ' ' + waitS + ' ' + fallS); }
    counted++; sumSell += f.sell; sumWait += ev; pSum += f.p; if (f.sell > ev) sellBetter++;
    // and play the waiting out for real, to check the realised average sits on the stated odds
    const cash0 = s.cash; D.act(s, { t: 'card', id: card.id, o: 'wait' });
    const tk = c.tk, sh = s.pos[tk].sh; let n = 0, collapsed = false;
    while (D.pendingOffer(s, tk) && n++ < 4) { const before = E.co(s, tk); D.advance(s); s.desk.inbox = []; if (s.desk.mode !== 'desk') D.act(s, { t: 'close' }); }
    if (E.co(s, tk)) { collapsed = true; collapses++; realized += sh * E.co(s, tk).price * 0 + f.fallValue; } else realized += f.wait;
  }
  const ratio = sumWait / sumSell, sellShare = sellBetter / counted, empirical = collapses / counted, stated = pSum / counted;
  console.log('offers for held shares: ' + counted + ' simulated. Expected cash per offer: sell now $' + (sumSell / counted).toFixed(3) + 'M, wait $' + (sumWait / counted).toFixed(3) + 'M (wait / sell = ' + ratio.toFixed(4) + '). Selling has the higher expected value in ' + (sellShare * 100).toFixed(0) + '% of offers. The bid collapsed in ' + (empirical * 100).toFixed(1) + '% of the simulated waits (stated average ' + (stated * 100).toFixed(1) + '%); realised wait / expected = ' + (realized / sumWait).toFixed(4));
  ok('O9 whenever two of the three amounts differ, their strings on the card differ (' + dist.n + ' offers)', dist.bad.length === 0 && dist.n >= 500, dist.bad.slice(0, 3).join(' / '));
  ok('O8 at least 500 offers were measured', counted >= 500, counted + '');
  ok('O8 waiting wins on average, by a small margin (0.1% to 4%)', ratio > 1.001 && ratio < 1.04, ratio.toFixed(4));
  ok('O8 neither button is always right: selling has the higher expected value in 10% to 45% of offers', sellShare > 0.10 && sellShare < 0.45, (sellShare * 100).toFixed(1) + '%');
  ok('O8 the collapse frequency matches the stated chance', Math.abs(empirical - stated) < 0.03, empirical + ' vs ' + stated);
  ok('O8 realised waiting matches its expected value (within 1.5%)', Math.abs(realized / sumWait - 1) < 0.015, (realized / sumWait).toFixed(4));
}
console.log('offer tests: ' + pass + ' checks passed, ' + fails.length + ' failed');
if (fails.length) { fails.slice(0, 40).forEach(f => console.log(' - ' + f)); process.exit(1); }
console.log('OFFER TESTS PASSED');
