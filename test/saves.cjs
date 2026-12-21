// Hostile and damaged save files. Run: node test/saves.cjs   (the browser part needs Playwright, like test/play.cjs)
// Node part: the validator accepts every real game state and refuses damaged ones. Browser part: a real page loads hostile files,
// nothing runs, nothing hangs, the game you were playing is kept, and the menu still works after a reload.
const fs = require('fs'), os = require('os'), path = require('path');
const { playGame, BOTS, STYLES, brng, D, E } = require('./harness.js');
let pass = 0; const fails = [];
const ok = (name, cond, detail) => { if (cond) pass++; else fails.push(name + (detail ? ' :: ' + detail : '')); };
const clone = s => JSON.parse(JSON.stringify(s));
const PWN = '"><img src=x onerror="window.__pwn=1"><svg onload="window.__pwn=1">\'`';
const NEWF = ['div', 'real', 'sold', 'dealDebt', 'track', 'ctl'];

// ---------- node part ----------
function midGame(seed, style, stopAt) {
  const s = D.newGame(seed), rand = brng(seed * 31 + STYLES.indexOf(style)); let acts = 0;
  while (!D.isOver(s) && acts < 12000) { const mv = D.moves(s); if (!mv.length) break; D.act(s, BOTS[style](s, mv, rand) || mv[0]); acts++; if (stopAt(s, acts)) break; }
  return s;
}
{ // every real state is accepted, in every mode, and so is a save from before the scorecard existed
  let n = 0, modes = {};
  for (const style of STYLES) for (const seed of [11, 12]) {
    const s = D.newGame(seed), rand = brng(seed * 31 + STYLES.indexOf(style)); let acts = 0;
    while (!D.isOver(s) && acts < 12000) {
      const mv = D.moves(s); if (!mv.length) break; D.act(s, BOTS[style](s, mv, rand) || mv[0]); acts++;
      if (acts % 20 === 0) { const c = clone(s), why = D.validateSave(c); n++; modes[s.desk.mode] = (modes[s.desk.mode] || 0) + 1; ok('N1 real state accepted (' + style + ' ' + seed + ' act ' + acts + ')', why === null, why); for (const tk in c.pos) NEWF.forEach(k => { delete c.pos[tk][k]; }); if (acts % 60 === 0) ok('N1 save from before the scorecard accepted', D.validateSave(c) === null, D.validateSave(c)); }
    }
  }
  console.log('validator accepted ' + n + ' real states, by mode ' + JSON.stringify(modes));
  ok('N1 every mode was seen', ['desk', 'duel', 'meeting', 'bank', 'sceneEnd'].every(m => modes[m] > 0), JSON.stringify(modes));
}
const base = () => clone(midGame(5, 'raider', (s, a) => a > 40 && s.t >= 30 && s.desk.mode === 'desk'));
const ATTACKS = {
  'script in a broker record': s => { s.desk.brokers.marge.right = '<img src=x onerror="window.__pwn=1">'; },
  'script in a card id': s => { s.desk.inbox[0].id = '1"><img src=x onerror="window.__pwn=1">'; },
  'duel with no scene (locks the game)': s => { s.desk.mode = 'duel'; s.desk.scene = null; },
  'duel with two hundred million rounds (hangs)': s => { s.desk.mode = 'duel'; s.desk.scene = { type: 'duel', tk: s.cos[0].tk, rival: 'Aurelio Kest', P: 2, W: 3, F: 2, est: 2, round: 1, maxRounds: 2e8, probes: 2, tells: [], debtMode: 'max', pay: 'now', bid: 0, done: false, lines: [], why: [] }; },
  'scene type that does not match the mode': s => { s.desk.mode = 'meeting'; s.desk.scene = { type: 'bank', done: false, lines: [] }; },
  'unknown mode': s => { s.desk.mode = '<b>x</b>'; },
  'number that is not finite': s => { s.cash = Infinity; },
  'string where a number belongs': s => { s.cash = '1'; },
  'huge string': s => { s.news[0] = { t: 0, k: 'info', text: 'x'.repeat(100000) }; },
  'huge list': s => { s.navHist = new Array(100000).fill(1); },
  'deep nesting': s => { let o = {}; const root = o; for (let i = 0; i < 200; i++) { o.a = {}; o = o.a; } s.desk.extra = root; },
  'a position in a company that is not there': s => { s.pos.NOPE = { sh: 1, cost: 1, peak: 1, top: false }; },
  'no companies': s => { s.cos = []; },
  'chapter out of range': s => { s.desk.ch = 99; },
  'wrong version': s => { s.v = 2; },
  'not an object': s => null,
};
// text that ends up behind the small i, in a card, a scene, an offer and a pending offer
const HOSTILE_I = {
  'script in a card coach note and its choice text': s => { const c = s.desk.inbox[0]; c.coach = PWN; c.opts[0][1] = 'Label|First sentence. ' + PWN; c.title = PWN; },
  'script in a rival offer for a company you hold': s => { const c = s.cos.filter(x => !x.story && !E.controlled(s, x) && !s.pos[x.tk] && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b))[0]; s.cash = Math.max(s.cash, 50); c.traded = 0; E.buy(s, c.tk, c.n * 0.04); c.name = PWN; const card = D.rivalCard(s, c, 'Aurelio Kest', Math.round(c.price * 112) / 100, true); card.opts.forEach(o => { o[1] = o[1] + ' ' + PWN; }); D.addCard(s, card); },
  'script in a pending offer': s => { const c = s.cos.filter(x => !x.story && !E.controlled(s, x) && !s.pos[x.tk] && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b))[0]; s.cash = Math.max(s.cash, 50); c.traded = 0; E.buy(s, c.tk, c.n * 0.04); const card = D.rivalCard(s, c, 'Aurelio Kest', Math.round(c.price * 112) / 100, true); D.addCard(s, card); D.act(s, { t: 'card', id: card.id, o: 'wait' }); D.pendingOffer(s, c.tk).data.rival = PWN; },
  'script in a meeting coach note and director names': s => { s.cash = 400; const c = s.cos.filter(x => !x.story && !E.controlled(s, x) && !D.blocked(s, x))[0]; D.startMeeting(s, c.tk, 'approach'); s.desk.scene.coach = PWN; s.desk.scene.dirs.forEach(x => { x.name = PWN; x.role = PWN; x.tag = PWN; }); },
  'script in a duel coach note and rival line': s => { s.cash = 400; const c = s.cos.filter(x => !x.story && !E.controlled(s, x) && !D.blocked(s, x))[0]; D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); s.desk.scene.coach = PWN; s.desk.scene.lines.push(PWN); },
  'script in a bank scene': s => { const c = s.cos.filter(x => !x.story && !E.controlled(s, x))[0]; s.cash = 300; c.traded = 0; E.buy(s, c.tk, c.n * 0.05); D.startBank(s); if (s.desk.scene) { s.desk.scene.coach = PWN; s.desk.scene.lines.push(PWN); } },
};
for (const [name, f] of Object.entries(HOSTILE_I)) {
  const s = midGame(5, 'raider', (g, a) => a > 40 && g.t >= 30 && g.desk.mode === 'desk'); s.desk.inbox = s.desk.inbox.length ? s.desk.inbox : []; if (!s.desk.inbox.length) D.addCard(s, { kind: 'tip', tk: s.cos[0].tk, title: 't', from: 'x', due: s.t + 3, text: 'x', data: { broker: 'marge', claim: 0.1, truth: 'true', px0: 1, delay: 2, bought: 0, tipId: 'a' }, opts: [['S', 'Small|Costs about $1M. Rest.'], ['pass', 'Pass|Nothing.']] });
  f(s); const why = D.validateSave(JSON.parse(JSON.stringify(s))); ok('N4 hostile text behind the i is either refused or drawn safely (' + name + ')', why === null || typeof why === 'string');
}
for (const [name, f] of Object.entries(ATTACKS)) {
  const s = base(); let t = Date.now(); let obj = s; f(s); if (name === 'number that is not finite') obj = JSON.parse(JSON.stringify(s).replace(/"cash":[-0-9.e]+/, '"cash":1e999'));
  else if (name === 'not an object') obj = null; else obj = JSON.parse(JSON.stringify(s));
  const why = D.validateSave(obj);
  ok('N2 refused: ' + name, typeof why === 'string', String(why)); ok('N2 refused quickly: ' + name, Date.now() - t < 500);
}
ok('N3 validator never throws on junk', [undefined, 5, 'x', [], [1], {}, { cos: 1 }, { v: 3, cos: [{}], desk: {}, pos: {} }].every(j => typeof D.validateSave(j) === 'string'));

// ---------- browser part ----------
function loadPlaywright() { try { return require('playwright'); } catch (e) { return require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); } }
(async () => {
  const { chromium } = loadPlaywright();
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dealtable-saves-')), ROOT = path.resolve(__dirname, '..'), URL = 'file://' + path.join(ROOT, 'index.html');
  const write = (name, obj) => { const f = path.join(TMP, name + '.json'); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, reducedMotion: 'reduce' }), page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { errors.push('DIALOG ' + d.message()); d.dismiss(); });
  const boot = async () => { await page.goto(URL); await page.waitForSelector('#stage', { timeout: 8000 }); await page.waitForTimeout(150); };
  const probe = () => Promise.race([page.evaluate(() => ({ pwn: !!window.__pwn, injected: document.querySelectorAll('img[src="x"], svg[onload], [onerror]').length, menu: !!document.querySelector('[data-o=menu]'), stage: document.getElementById('stage').innerHTML.length, seed: window.__dealtable && window.__dealtable.state.seed })), new Promise((_, rej) => setTimeout(() => rej(new Error('PAGE HUNG')), 8000))]);
  const hoverAllI = async () => { const bad = await page.evaluate(() => { let bad = false; document.querySelectorAll('.i, .arg[data-info]').forEach(el => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); if (document.getElementById('tip').children.length) bad = true; el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); }); return bad; }); if (bad) await page.evaluate(() => { window.__tipHtml = true; }); };
  const sweepOverlays = async () => { for (const k of ['m', 'y', 'l', 'h']) { await page.keyboard.press(k); await page.waitForTimeout(40); await hoverAllI(); if (k === 'y') { const f = page.locator('[data-act=empfull]'); if (await f.count()) { await f.click(); await hoverAllI(); } } await page.keyboard.press('Escape'); } const row = page.locator('#side .hold').first(); if (await row.count()) { await row.click(); await hoverAllI(); await page.keyboard.press('Escape'); } await hoverAllI(); };
  const loadFile = async f => { await page.click('[data-o=menu]'); await page.waitForSelector('#loadfile', { state: 'attached' }); await page.setInputFiles('#loadfile', f); await page.waitForTimeout(250); };
  const check = async (name, expectRefused) => {
    let r; try { r = await probe(); await sweepOverlays(); const r2 = await probe(); r.pwn = r.pwn || r2.pwn; r.injected = Math.max(r.injected, r2.injected); } catch (e) { ok('B ' + name + ': page stays responsive', false, e.message); return null; }
    ok('B ' + name + ': the i panel only ever holds text', !(await page.evaluate(() => !!window.__tipHtml)));
    ok('B ' + name + ': no script ran', !r.pwn); ok('B ' + name + ': nothing was injected into the page', r.injected === 0, r.injected + ' elements'); ok('B ' + name + ': menu reachable', r.menu);
    return r;
  };
  const reloadOk = async name => { try { await page.reload({ timeout: 10000 }); await page.waitForSelector('#stage', { timeout: 8000 }); await page.waitForTimeout(150); } catch (e) { ok('B ' + name + ': page reloads', false, e.message); return; } const r = await check(name + ' after reload'); if (r) ok('B ' + name + ': a game is on screen after reload', r.stage > 100); };

  // 1. the proven attacks: refused, game untouched, reload fine
  await boot(); const startSeed = (await probe()).seed;
  for (const [name, f] of Object.entries(ATTACKS)) {
    if (name === 'not an object') continue;
    const s = base(); f(s); let txt = JSON.stringify(s); if (name === 'number that is not finite') txt = txt.replace(/"cash":[-0-9.e]+/, '"cash":1e999');
    await loadFile(write('atk', txt));
    const r = await check('refused ' + name); if (!r) { await boot(); continue; }
    ok('B ' + name + ': the game you were playing is kept', r.seed === startSeed, r.seed + ' vs ' + startSeed);
    ok('B ' + name + ': the refusal is explained', /not loaded/i.test(await page.evaluate(() => document.getElementById('toast').textContent)));
    await reloadOk(name);
  }
  for (const [name, f] of Object.entries(HOSTILE_I)) {
    const s = midGame(5, 'raider', (g, a) => a > 40 && g.t >= 30 && g.desk.mode === 'desk'); if (!s.desk.inbox.length) D.addCard(s, { kind: 'tip', tk: s.cos[0].tk, title: 't', from: 'x', due: s.t + 3, text: 'x', data: { broker: 'marge', claim: 0.1, truth: 'true', px0: 1, delay: 2, bought: 0, tipId: 'a' }, opts: [['S', 'Small|Costs about $1M. Rest.'], ['pass', 'Pass|Nothing.']] });
    f(s); await loadFile(write('hi', s)); await check('behind the i: ' + name); await reloadOk('behind the i: ' + name);
  }
  // 2. a bad save already in storage at start-up must not lock the game
  for (const [name, f] of [['duel without a scene', ATTACKS['duel with no scene (locks the game)']], ['broker script', ATTACKS['script in a broker record']], ['two hundred million rounds', ATTACKS['duel with two hundred million rounds (hangs)']]]) {
    const s = base(); f(s); const txt = JSON.stringify(s);
    const p2 = await ctx.newPage(); await p2.addInitScript(t => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('dealtable.save.v3', t); sessionStorage.setItem('seeded', '1'); } }, txt);
    let r; try { await p2.goto(URL); await p2.waitForSelector('#stage', { timeout: 8000 }); await p2.waitForTimeout(300); r = await Promise.race([p2.evaluate(() => ({ pwn: !!window.__pwn, menu: !!document.querySelector('[data-o=menu]'), stage: document.getElementById('stage').innerHTML.length, toast: document.getElementById('toast').textContent })), new Promise((_, rej) => setTimeout(() => rej(new Error('HUNG')), 8000))]); } catch (e) { ok('B start-up with stored ' + name + ': boots', false, e.message); await p2.close(); continue; }
    ok('B start-up with stored ' + name + ': boots into a game with the menu', r.menu && r.stage > 100 && !r.pwn); ok('B start-up with stored ' + name + ': says what happened', /could not be loaded/i.test(r.toast), r.toast);
    await p2.reload(); await p2.waitForSelector('#stage'); ok('B start-up with stored ' + name + ': next start is clean', await p2.evaluate(() => !!document.querySelector('[data-o=menu]')));
    await p2.close();
  }
  // 3. valid saves still load, including one from before the scorecard
  await boot(); {
    const good = base(), old = clone(good); for (const tk in old.pos) NEWF.forEach(k => { delete old.pos[tk][k]; });
    for (const [name, o] of [['current save', good], ['pre-scorecard save', old]]) {
      await loadFile(write('good', o)); const r = await check('valid ' + name); ok('B valid ' + name + ' loads', r && r.seed === o.seed && /Save loaded/.test(await page.evaluate(() => document.getElementById('toast').textContent)));
      await page.keyboard.press('y'); await page.waitForTimeout(80); const t = await page.evaluate(() => document.getElementById('overlay').innerText); ok('B valid ' + name + ': Empire opens with finite numbers', !/NaN|undefined|Infinity/.test(t), t.slice(0, 100)); await page.keyboard.press('Escape');
    }
  }
  // 4. a hostile string (and a hostile value in a number field) in every field of a real save, one at a time
  const real = base(), paths = [];
  (function walk(v, p, d) {
    if (v === null || d > 9) return;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') { paths.push(p); return; }
    if (Array.isArray(v)) { if (v.length) walk(v[0], p.concat(0), d + 1); return; }
    const ks = Object.keys(v), dict = ['used', 'usedTk', 'pos', 'lastReview', 'tipped', 'hw'].includes(String(p[p.length - 1])); (dict ? ks.slice(0, 2) : ks).forEach(k => walk(v[k], p.concat(k), d + 1));
  })(real, [], 0);
  const setAt = (o, p, val) => { let x = o; for (let i = 0; i < p.length - 1; i++) x = x[p[i]]; x[p[p.length - 1]] = val; };
  console.log('hostile value in each of ' + paths.length + ' field paths, one at a time');
  let accepted = 0, refused = 0;
  for (const p of paths) {
    const o = clone(real); setAt(o, p, PWN);
    await loadFile(write('fz', o));
    const r = await check('field ' + p.join('.')); if (!r) { await boot(); continue; }
    const t = await page.evaluate(() => document.getElementById('toast').textContent); if (/Save loaded/.test(t)) accepted++; else refused++;
    await page.reload(); await page.waitForSelector('#stage'); await page.waitForTimeout(80); await check('field ' + p.join('.') + ' after reload');
    if (errors.length > 40) break;
  }
  console.log('one at a time: ' + accepted + ' accepted (and drawn safely), ' + refused + ' refused');
  // 5. in bulk: every string, then every number, then every field at once
  for (const mode of ['strings', 'numbers', 'everything']) {
    const o = clone(real); for (const p of paths) { const v = p.reduce((x, k) => x[k], o); if ((mode === 'strings' && typeof v === 'string') || (mode === 'numbers' && typeof v === 'number') || mode === 'everything') setAt(o, p, PWN); }
    await loadFile(write('bulk', o)); await check('bulk ' + mode); await reloadOk('bulk ' + mode);
  }
  ok('B no page errors or dialogs were raised', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('save tests: ' + pass + ' checks passed, ' + fails.length + ' failed');
  if (fails.length) { fails.slice(0, 40).forEach(f => console.log(' - ' + f)); process.exit(1); }
  console.log('SAVE TESTS PASSED');
})().catch(e => { console.error('saves.cjs crashed:', e); process.exit(2); });
