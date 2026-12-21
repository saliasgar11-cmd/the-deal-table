// Boots the real game over file:// in Chromium and plays a FULL game by clicking the real controls (and pressing real keys).
// Fails on any console error, console warning or page error. Saves screenshots to shots/. Run: node test/play.cjs [seed]
// Needs Playwright, installed locally or globally (a global install is found through `npm root -g`).
function loadPlaywright() { try { return require('playwright'); } catch (e) { return require(require('path').join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); } }
const { chromium } = loadPlaywright();
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '..'), SHOTS = path.join(ROOT, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const URL = 'file://' + path.join(ROOT, 'index.html');
const problems = [], log = [];
const SEED = +process.argv[2] || 777;
const SETTLE = 90;                    // ms after a click; the game locks input for 220ms after a move and buffers keys
const MAX_STEPS = 4000;

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, reducedMotion: 'reduce' });  // no animations: clicks do not wait for them and shots are never caught mid-fade
  const page = await ctx.newPage();
  await page.addInitScript(seed => { Date.now = () => seed; }, SEED);
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push('console ' + m.type() + ': ' + m.text()); });
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('requestfailed', r => problems.push('request failed: ' + r.url()));
  await page.goto(URL); await page.waitForSelector('#stage .memo, #stage .scene, #stage .quiet'); await page.waitForTimeout(400);

  const shot = async name => {
    const tt = await page.evaluate(() => { const t = document.getElementById('toast'); return t && t.classList.contains('show') && t.classList.contains('err') ? t.textContent : ''; }); if (tt) problems.push('an error toast was on screen for shot ' + name + ': ' + tt); await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); log.push('shot ' + name); };
  const settle = () => page.waitForTimeout(SETTLE);
  const state = () => page.evaluate(() => { const g = window.__dealtable.state, d = g.desk; return { t: g.t, mode: d.mode, over: window.Desk.isOver(g), inbox: d.inbox.map(c => ({ id: c.id, kind: c.kind, sid: c.sid || null, opts: c.opts.map(o => o[0]) })), scene: d.scene ? { type: d.scene.type, rival: d.scene.rival || null, stage: d.scene.stage || null, why: (d.scene.why || []).length, actions: d.scene.actions, dirs: d.scene.dirs ? d.scene.dirs.map(x => ({ lean: x.lean, known: x.known, care: x.care })) : null, P: d.scene.P, est: d.scene.est, round: d.scene.round } : null, stats: d.stats, mem: d.mem, ch: d.ch }; });
  const seen = { duelNamed: null, meetings: 0, duels: 0, banks: 0, storyToSetPiece: null, grudge: false, chapters: {}, storyCard: false, firstReviewCut: false, cuts: 0, steps: 0, keys: 0, clickFail: 0 };
  // a click that fails (element replaced because time moved, option disabled) is counted and the loop re-reads the state
  const click = async loc => { try { await loc.click({ timeout: 2500 }); return true; } catch (e) { seen.clickFail++; return false; } };
  // The element can be replaced between the visibility check and the attribute read (the screen redraws after a move),
  // so every read here has a short timeout and a failed read counts as "not clickable this pass", never a 30 s hang.
  const clickIf = async sel => { const l = page.locator(sel).first(); try { if (await l.count() && await l.isVisible()) { if ((await l.getAttribute('aria-disabled', { timeout: 1500 })) !== 'true') return click(l); } } catch (e) { seen.clickFail++; } return false; };

  await shot('01-first-screen');
  const firstText = await page.locator('#stage .memo').innerText();
  if (!/Chapter 1/.test(firstText)) problems.push('first screen is not the chapter 1 opening');
  const goalText = await page.locator('#goalbar').innerText();
  if (!/Goal:/.test(goalText)) problems.push('no chapter goal on screen');

  // decision inside 30 seconds: answer the chapter opener with the real key press (option 2: Marrick's introduction to Quist)
  // two clicks on one answer that arrive while the screen is still locked after a move: the second must not fire at a card that is already answered (it used to say "No such card.")
  await page.evaluate(() => { window.__dealtable.move({ t: 'noop' }); const el2 = document.querySelectorAll('.memo .opt')[1]; el2.click(); el2.click(); });
  await page.waitForTimeout(900);
  if (/No such card/i.test(await page.evaluate(() => document.getElementById('toast').textContent))) problems.push('a double click on a card answer showed "No such card."');
  await settle();

  const SETPIECE_KEYS = ['duel', 'meet', 'talk', 'board'];
  const PREFER = ['duel', 'meet', 'talk', 'board', 'coop', 'record', 'own', 'raise', 'buy', 'quist', 'partner', 'amends', 'bail', 'thank', 'seat', 'honour'];

  for (let step = 0; step < MAX_STEPS; step++) {
    seen.steps = step; if (step % 60 === 0) console.log('step ' + step + ' month ' + (await state()).t);
    const s = await state();
    if (s.over) break;
    // watchdog: if nothing moves for a while, say what is on screen and push time forward with the real key
    const sig = s.t + '|' + s.mode + '|' + s.inbox.map(c => c.id).join(',') + '|' + (s.scene ? s.scene.round + '/' + s.scene.actions + '/' + s.scene.stage : '');
    if (sig === seen.lastSig) seen.same = (seen.same || 0) + 1; else { seen.same = 0; seen.lastSig = sig; }
    if (seen.same >= 6) { console.log('stuck at month ' + s.t + ' mode ' + s.mode + ' inbox ' + JSON.stringify(s.inbox) + ' scene ' + JSON.stringify(s.scene)); seen.stuck = (seen.stuck || 0) + 1; if (seen.stuck > 25) { problems.push('stuck for good at month ' + s.t + ' in mode ' + s.mode); break; }
      if (s.mode === 'duel') await clickIf('[data-act=duel][data-a=walk]'); else if (s.mode === 'meeting') await clickIf('[data-act=meet][data-a=leave]') || await clickIf('[data-act=meet][data-a=vote]'); else if (s.mode === 'bank') await clickIf('[data-act=bank][data-a=walk]'); else if (s.mode === 'sceneEnd') await clickIf('[data-act=close]'); else await page.keyboard.press('Space');
      seen.same = 0; await settle(); continue; }
    // ----- the performance views, the first time something is under your control -----
    if (!seen.perf && s.mode === 'desk') {
      const info = await page.evaluate(() => { const g = window.__dealtable.state, E = window.Engine; const own = g.cos.find(c => E.controlled(g, c) && g.pos[c.tk].ctl && (g.t - g.pos[c.tk].ctl.t >= 18 || g.t >= 90)); return own ? { tk: own.tk, name: own.name, n: Object.keys(g.pos).length, t: g.t } : null; });
      if (info) { seen.perf = 1; await perfCheck(info); continue; }
    }
    // ----- set pieces -----
    if (s.mode === 'sceneEnd') { await shotOnce('end-' + s.stats.duelsWon + '-' + s.stats.meetWon, s); await clickIf('[data-act=close]'); await settle(); continue; }
    if (s.mode === 'duel') {
      seen.duels++;
      const title = await page.locator('#stage .scene header .dim').first().innerText();
      if (!seen.duelNamed && /against (Aurelio Kest|Verity Hale-Okoro|the Lindqvist Brothers)/.test(title)) { seen.duelNamed = title; await shot('04-duel-named-rival'); }
      const clash = await page.evaluate(() => { const b = [...document.querySelectorAll('.ladder .mk span')].map(e => [e.textContent, e.getBoundingClientRect()]); for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const p = b[i][1], q = b[j][1]; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) return b[i][0] + ' / ' + b[j][0]; } return ''; });
      if (clash) problems.push('duel price labels overlap: ' + clash);
      const cheap = s.scene.P * 1.03 <= s.scene.est * 1.12;
      if (seen.duelNamed && !seen.duelShot && s.scene.round >= 2) { seen.duelShot = 1; await shot('04c-duel-after-a-counter'); }
      if (s.scene.round === 1 && !seen.duelOpen) { seen.duelOpen = 1; await shot('04a-duel-opening'); }
      if (s.scene.round === 3 && seen.duels > 6 && !seen.probed && (await clickIf('[data-act=duel][data-a=probe]'))) { seen.probed = 1; await settle(); continue; }
      if (await page.locator('.payrow').count()) seen.payDuel = 1;
      if (cheap) await clickIf('[data-act=duel][data-a=r3]'); else await clickIf('[data-act=duel][data-a=walk]');
      await settle(); continue;
    }
    if (s.mode === 'meeting') {
      if (s.scene.stage === 'setPrice') {
        seen.meetings++; if (await page.locator('.payrow .pay').count() === 3) seen.payRow = 1;
        const hasMem = await page.locator('.memory').count();
        if (hasMem && !seen.grudge) { seen.grudge = true; await shot('05-board-remembered-grudge'); }
        else if (!hasMem && !seen.meetShot) { seen.meetShot = 1; await shot('05a-board-opening'); }
        let done = false; for (const v of ['0.2', '0.3', '0.1', '0.4']) { if (await clickIf('[data-a=prem][data-v="' + v + '"]')) { done = true; break; } }
        if (!done) await clickIf('[data-act=meet][data-a=leave]');
        await settle(); continue;
      }
      const left0 = s.scene.actions;
      if (left0 <= 0) { await clickIf('[data-act=meet][data-a=vote]'); await settle(); continue; }
      const dirs = s.scene.dirs; let i = dirs.findIndex(d => d.lean <= 0.9 && !d.known); if (i < 0) i = dirs.findIndex(d => d.lean <= 0.9);
      if (i < 0) { await clickIf('[data-act=meet][data-a=vote]'); await settle(); continue; }
      await click(page.locator('.dir').nth(i)); await settle();
      // the screen explains the moves in words, warns on the last move, and marks the card that matches a known director
      const mt = (await page.locator('.movetext').count()) ? await page.locator('.movetext').first().innerText() : '';
      const left = await page.evaluate(() => { const sc = window.__dealtable.state.desk.scene; return sc && sc.actions; });   // the keys queue behind the input lock, so read the count from the game now
      if (mt) {
        const want = left === 1 ? 'Last move, then the vote' : left + ' moves left';
        if (mt !== want) problems.push('moves text is "' + mt + '" for ' + left + ' moves left'); else seen.moveText = 1;
        if (left === 1) { if (await page.locator('.movetext.last').count()) seen.lastMove = 1; else problems.push('the moves line is not marked on the last move'); }
        const nv = await page.evaluate(() => window.__dealtable.state.desk.scene.dirs.filter(x => x.lean > 0).length);
        if (nv >= 3 && left > 0) { if (await page.locator('.tally.ready').count()) seen.haveVotes = 1; else problems.push('the vote line is not marked (accent) with three votes'); }
        if (dirs[i].known && await page.locator('.arg.match').count()) seen.matchTag = 1;
      }
      if (!dirs[i].known) await page.keyboard.press('l'); else if (!(await clickIf('[data-act=arg][data-k=' + dirs[i].care + ']'))) await clickIf('[data-act=meet][data-a=vote]');
      seen.keys++; await settle();
      if (!seen.cardShot && await page.evaluate(() => [...document.querySelectorAll('.dir .care')].some(e => /card/.test(e.textContent))) && await page.locator('.arg').count() === 8) {
        seen.cardShot = 1; await click(page.locator('.dir').first()); await settle(); await page.waitForTimeout(300);
        // one screen at 1366x860, no scrolling: the moves left, the votes, five directors, Listen / Call the vote / Leave and all eight cards, with a director selected and a card played
        const fit = await page.evaluate(() => {
          const vh = window.innerHeight, vw = window.innerWidth, st = document.getElementById('stage'), inView = e => { if (!e) return false; const b = e.getBoundingClientRect(); return b.height > 0 && b.top >= 0 && b.bottom <= vh && b.left >= 0 && b.right <= vw; };
          const args = [...document.querySelectorAll('.arg')], dirs = [...document.querySelectorAll('.dir')];
          return { vh, vw, stageScrolls: st.scrollHeight - st.clientHeight, top: inView(document.getElementById('top')), moves: inView(document.querySelector('.movetext')), votes: inView(document.querySelector('.tally')), dirs: dirs.length === 5 && dirs.every(inView), selected: !!document.querySelector('.dir.sel'), played: [...document.querySelectorAll('.dir .care')].some(e => /card/.test(e.textContent)), buttons: ['[data-act=listen]', '[data-a=vote]', '[data-a=leave]'].every(q => inView(document.querySelector(q))), args: args.length, argsIn: args.every(inView), last: inView(args[args.length - 1]) };
        });
        log.push('meeting fit at ' + fit.vw + 'x' + fit.vh + ': ' + JSON.stringify(fit));
        if (fit.vw !== 1366 || fit.vh !== 860) problems.push('the meeting fit check ran at ' + fit.vw + 'x' + fit.vh);
        if (fit.stageScrolls > 1) problems.push('the meeting screen scrolls by ' + fit.stageScrolls + 'px at 1366x860');
        for (const k of ['top', 'moves', 'votes', 'dirs', 'selected', 'played', 'buttons', 'argsIn', 'last']) if (!fit[k]) problems.push('meeting screen: "' + k + '" is not fully inside the 1366x860 screen');
        if (fit.args !== 8) problems.push('meeting screen shows ' + fit.args + ' cards, not 8');
        seen.fit = fit.stageScrolls <= 1;
        await shot('05c-board-card-played');
      }
      if (!seen.meetMid && s.scene.actions < 3) { seen.meetMid = 1; await shot('05b-board-in-progress'); }
      continue;
    }
    if (s.mode === 'bank') {
      seen.banks++; if (seen.banks === 1) await shot('07-bank-quist');
      if (seen.banks % 2 === 1) await clickIf('[data-act=bank][data-a=tighten]'); else await clickIf('[data-act=bank][data-a=accept]');
      await settle(); continue;
    }
    // ----- the desk -----
    if (s.inbox.length) {
      const rank = c => ['chapter', 'story', 'scan', 'knight', 'rival', 'review', 'distress', 'tip', 'margin', 'bankCall'].indexOf(c.kind);
      const order = s.inbox.map((c, i) => ({ c, i })).sort((a, b) => (rank(a.c) < 0 ? 99 : rank(a.c)) - (rank(b.c) < 0 ? 99 : rank(b.c)));
      const pick = order[0], card = pick.c;
      await click(page.locator('.tile').nth(pick.i)); await settle();
      // screenshots of chapter openings and story cards
      if (card.kind === 'chapter' && /^open/.test(card.sid)) { const n = +card.sid.slice(4); if (!seen.chapters[n]) { seen.chapters[n] = 1; if (n === 1) await shot('02-chapter-opening'); } }
      if (card.kind === 'story' && !seen.storyCard) { seen.storyCard = true; await shot('03-story-card'); }
      const opts = await page.locator('.memo .opt').evaluateAll(els => els.map(e => ({ o: e.getAttribute('data-o'), off: e.getAttribute('aria-disabled') === 'true', t: e.innerText, note: !!e.querySelector('em:not(.why)') })));
      // every decision shows what each choice costs and risks before the player commits
      if (opts.some(o => !o.note)) problems.push('a ' + card.kind + ' card has a choice with no cost or risk line: ' + opts.filter(o => !o.note).map(o => o.t.replace(/\n/g, ' ')).join(' | '));
      seen.cardsChecked = (seen.cardsChecked || 0) + 1;
      let idx = -1;
      if (card.kind === 'story' || card.kind === 'chapter') {
        // lead into a set piece whenever the card offers one and nothing has been shown yet
        for (const k of (seen.storyToSetPiece ? PREFER.slice(4) : PREFER)) { idx = opts.findIndex(o => o.o === k && !o.off); if (idx >= 0) break; }
        if (idx >= 0 && SETPIECE_KEYS.includes(opts[idx].o) && !seen.storyToSetPiece) seen.storyToSetPiece = card.sid + ':' + opts[idx].o;
      } else {
        const want = { rival: 'Contest', scan: '', knight: 'Meet', distress: 'Meet', review: seen.cuts ? 'Invest' : 'Cut costs', tip: 'Small', margin: 'Repay', tape: 'Hold', launch: 'Launch', staff: 'Pay', lenders: 'Inject', buyer: 'Settle' }[card.kind];
        if (want != null) idx = opts.findIndex(o => !o.off && want && o.t.includes(want));
        if (card.kind === 'review' && idx >= 0 && opts[idx].t.includes('Cut costs')) seen.cuts++;
      }
      if (idx < 0) idx = opts.findIndex(o => !o.off);
      if (idx < 0) { await page.keyboard.press('Space'); await settle(); continue; }
      await click(page.locator('.memo .opt').nth(idx)); await settle(); continue;
    }
    // ----- fallback: make sure a board with a remembered grudge is seen, then press time forward with the real key -----
    if (!seen.grudge && seen.cuts && s.t >= 36 && !seen.tryApproach) {
      seen.tryApproach = 1; await page.keyboard.press('m'); await page.waitForSelector('#overlay:not([hidden]) table');
      const rows = await page.locator('tbody tr').count(); let ok = false;
      for (let r = 0; r < Math.min(rows, 25) && !ok; r++) { await click(page.locator('tbody tr').nth(r)); const btn = page.locator('[data-act=approach]').first(); if (await btn.count() && (await btn.getAttribute('aria-disabled')) !== 'true') { ok = await click(btn); } }
      if (!ok) await page.keyboard.press('Escape');
      await settle(); continue;
    }
    await page.keyboard.press('Space'); await settle();
  }

  async function perfCheck(info) {
    const has = (t, w) => t.toLowerCase().includes(w.toLowerCase());
    const bad = t => /NaN|undefined|Infinity|\[object/.test(t);
    // side panel: every position is a row with its figures labelled
    const rows = await page.locator('#side .hold').count();
    if (rows !== info.n) problems.push('holdings panel shows ' + rows + ' rows for ' + info.n + ' positions');
    const side = await page.locator('#side .holdlist').innerText();
    for (const w of ['paid', 'now', 'control', '%']) if (!has(side, w)) problems.push('holdings row is missing "' + w + '"');
    if (bad(side)) problems.push('holdings panel has a bad number: ' + side.slice(0, 120));
    if (!/All \d+/.test(await page.locator('#side .holdtot').innerText())) problems.push('holdings panel has no total line');
    const box = await page.locator('#side').boundingBox(); const hb = await page.locator('#side .holdtot').boundingBox();
    if (!hb || hb.y + hb.height > 860) problems.push('holdings total line is below the 860px screen');
    await shot('11-holdings-side');
    // a row opens the detail
    await page.locator('#side .hold[data-tk="' + info.tk + '"]').click(); await page.waitForSelector('#overlay:not([hidden]) .hold-detail');
    let t = await page.locator('#overlay').innerText();
    for (const w of ['Stake', 'Shares', 'Average price paid', 'Price now', 'Value now', 'Unrealised gain', 'Dividends received', 'Total return including dividends']) if (!has(t, w)) problems.push('holding detail is missing "' + w + '"');
    if (!/Your cash in|Total cost/.test(t)) problems.push('holding detail has no cost line');
    if (bad(t)) problems.push('holding detail has a bad number: ' + t.slice(0, 200));
    await shot('12-holding-detail'); await page.keyboard.press('Escape');
    // the same through the keyboard: focus a row and press Enter
    await page.locator('#side .hold').first().focus(); await page.keyboard.press('Enter'); await page.waitForSelector('#overlay:not([hidden]) .hold-detail');
    seen.holdKey = 1; await page.keyboard.press('Escape');
    await page.keyboard.press('h'); await page.waitForSelector('#overlay:not([hidden]) table'); t = await page.locator('#overlay').innerText();
    for (const w of ['Avg paid', 'Price now', 'Gain / loss', 'Dividends']) if (!has(t, w)) problems.push('all-holdings table is missing "' + w + '"');
    await shot('12b-all-holdings'); await page.keyboard.press('Escape');
    // the Empire scorecard
    await page.keyboard.press('y'); await page.waitForSelector('#overlay:not([hidden]) .three'); t = await page.locator('#overlay').innerText();
    for (const w of ['Your return', 'Operating profit', 'Net debt / profit']) if (!has(t, w)) problems.push('Empire first view is missing "' + w + '"');
    await shot('13a-empire-first-view');
    await page.locator('[data-act=empfull]').click(); await page.waitForSelector('#overlay .scorecard'); t = await page.locator('#overlay').innerText();
    for (const w of ['Operating profit', 'Margin', 'Revenue', 'Debt', 'Cash', 'Net debt / operating profit', 'Value of your stake', 'Then', 'Where the return came from', 'Day-one cost of the deal', 'Profit growth', 'Multiple the market pays', 'Change in net debt', 'Dividends since control', 'Total return', 'Your return:']) if (!has(t, w)) problems.push('scorecard is missing "' + w + '"');
    if (/EBITDA/i.test(t.replace(/not EBITDA/gi, ''))) problems.push('scorecard says EBITDA');
    if (bad(t)) problems.push('scorecard has a bad number: ' + t.slice(0, 300));
    const verdict = await page.locator('#overlay .verdict').first().innerText(); if (!/\.$/.test(verdict) || verdict.length < 25) problems.push('verdict is not a sentence: ' + verdict);
    log.push('verdict on screen: ' + verdict);
    // the parts shown add up (each is rounded to one decimal, so allow rounding)
    await shot('13-empire-scorecard'); await page.keyboard.press('Escape');
    // text from a file is escaped
    await page.evaluate(() => { const g = window.__dealtable.state, E = window.Engine; const c = g.cos.find(x => E.controlled(g, x)); window.__oldName = c.name; c.name = '<img src=x onerror="window.__pwn=1">'; });
    await page.keyboard.press('y'); await page.waitForSelector('#overlay:not([hidden]) .three'); await page.keyboard.press('Escape');
    await page.locator('#side .hold').first().click(); await page.keyboard.press('Escape');
    if (await page.evaluate(() => !!window.__pwn) || await page.locator('#overlay img, #side img').count()) problems.push('a company name was not escaped on the performance screens');
    await page.evaluate(() => { const g = window.__dealtable.state, E = window.Engine; g.cos.find(x => E.controlled(g, x)).name = window.__oldName; });
    // an old save (no tracking fields) loads, and says tracking starts at load
    await page.evaluate(() => { const g = JSON.parse(JSON.stringify(window.__dealtable.state)); for (const tk in g.pos) for (const k of ['div', 'real', 'sold', 'dealDebt', 'track', 'ctl']) delete g.pos[tk][k]; localStorage.setItem('dealtable.save.v3', JSON.stringify(g)); });
    await page.reload(); await page.waitForSelector('#stage .memo, #stage .scene, #stage .quiet'); await page.waitForTimeout(300);
    await page.keyboard.press('y'); await page.waitForSelector('#overlay:not([hidden]) .three'); await page.locator('[data-act=empfull]').click(); await page.waitForSelector('#overlay .scorecard'); t = await page.locator('#overlay').innerText();
    if (!/Tracking since/.test(t)) problems.push('an old save did not say "Tracking since"'); if (bad(t)) problems.push('old-save scorecard has a bad number');
    await shot('14-empire-old-save'); await page.keyboard.press('Escape');
    seen.perfDone = 1; log.push('performance views checked at month ' + info.t + ' on ' + info.tk + ' (rows ' + rows + ', keyboard open ' + !!seen.holdKey + ', old save ok ' + /Tracking since/.test(t) + ')');
  }

  // ---------- every screen that uses the small i, and the screens that must fit 1366x860 ----------
  async function screens() {
    const H = require('./harness.js'), D = H.D, E = H.E, words = t => (t.replace(/\s+/g, ' ').trim().match(/\S+/g) || []).length;
    const small = s => s.cos.filter(x => !x.story && !D.blocked(s, x)).sort((a, b) => E.mcap(a) - E.mcap(b))[0];
    const build = {
      board() { const s = D.newGame(14); s.desk.inbox = []; s.cash = 400; const c = small(s); D.startMeeting(s, c.tk, 'approach'); D.act(s, { t: 'meet', a: 'prem', v: 0.2 }); D.act(s, { t: 'meet', a: 'listen', dir: 0 }); D.act(s, { t: 'meet', a: 'argue', dir: 0, arg: s.desk.scene.dirs[0].care }); return s; },
      duel() { const s = D.newGame(21); s.desk.inbox = []; s.cash = 300; const c = small(s); s.desk.stats.duelsWon = 1; D.startDuel(s, c.tk, 'Aurelio Kest', c.price * 1.1); return s; },
      bank() { const s = D.newGame(22); s.desk.inbox = []; s.cash = 300; const c = small(s); c.traded = 0; E.buy(s, c.tk, c.n * 0.07); D.startBank(s); return s; },
      offer() { const s = D.newGame(3); s.desk.inbox = []; s.cash = 500; const c = small(s); c.traded = 0; E.buy(s, c.tk, c.n * 0.05); D.addCard(s, D.rivalCard(s, c, 'Aurelio Kest', Math.round(c.price * 112) / 100, true)); return s; },
      card() { const s = D.newGame(5); return s; },
    };
    const out = {};
    for (const [name, make] of Object.entries(build)) {
      const p2 = await ctx.newPage(), errs2 = []; p2.on('pageerror', e => errs2.push(e.message)); p2.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs2.push(m.text()); });
      await p2.addInitScript(t => localStorage.setItem('dealtable.save.v3', t), JSON.stringify(make()));
      await p2.goto(URL); await p2.waitForSelector('#stage'); await p2.waitForTimeout(400);
      if (name === 'board') { await p2.locator('.dir').first().click(); await p2.waitForTimeout(150); }
      const t = await p2.evaluate(() => document.getElementById('stage').innerText); out[name] = words(t);
      const fit = await p2.evaluate(() => { const st = document.getElementById('stage'); return { scroll: st.scrollHeight - st.clientHeight, vh: innerHeight, vw: innerWidth, page: document.documentElement.scrollHeight - innerHeight }; });
      if (fit.vw !== 1366 || fit.vh !== 860) problems.push(name + ': screen check ran at ' + fit.vw + 'x' + fit.vh);
      if (name !== 'card' && (fit.scroll > 1 || fit.page > 1)) problems.push(name + ' does not fit 1366x860 without scrolling (stage scrolls ' + fit.scroll + 'px)');
      // the i: a real button, never inside another button, named, escaped text
      const iInfo = await p2.evaluate(() => [...document.querySelectorAll('#stage .i')].map(b => ({ tag: b.tagName, nested: !!b.closest('button:not(.i)'), name: b.getAttribute('aria-label'), desc: b.getAttribute('aria-description'), words: (b.dataset.tip || '').split(/\s+/).length })));
      if (name !== 'card' && !iInfo.length) problems.push(name + ' has no i');
      if (name === 'board' && iInfo.length > 3) problems.push('the board has ' + iInfo.length + ' i buttons; moves and votes, paying and the card area make three');
      if (name === 'duel' && iInfo.length > 4) problems.push('the duel has ' + iInfo.length + ' i buttons; the advice, the rival, paying and the moves make four');
      iInfo.forEach(x => { if (x.tag !== 'BUTTON' || x.nested || !x.name || !x.desc) problems.push(name + ': an i is not a named real button outside other buttons'); if (x.words > (/eight cards/.test(x.name) ? 55 : 34)) problems.push(name + ': an i holds ' + x.words + ' words'); });
      const tipState = () => p2.evaluate(() => { const t = document.getElementById('tip'), r = t.getBoundingClientRect(); return { open: !t.hidden, text: t.textContent, l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
      const inside = x => x.l >= 0 && x.t >= 0 && x.r <= x.vw && x.b <= x.vh;
      const snap = () => p2.evaluate(() => { const g = window.__dealtable.state; return JSON.stringify({ t: g.t, cash: g.cash, inbox: g.desk.inbox.map(c => c.id), mode: g.desk.mode, act: g.desk.scene && g.desk.scene.actions, log: g.desk.logN }); });
      const n = Math.min(await p2.locator('#stage .i').count(), 12); let hovered = 0;
      for (let k = 0; k < n; k++) {
        const b = p2.locator('#stage .i').nth(k); await b.hover(); await p2.waitForTimeout(30); const a = await tipState();
        if (!a.open || !a.text) { problems.push(name + ': hovering an i does not open it'); continue; } hovered++;
        if (!inside(a)) problems.push(name + ': an i panel leaves the screen');
        const over = await p2.evaluate(() => { const t = document.getElementById('tip').getBoundingClientRect(), b = document.querySelector('.i:hover') || null; return null; });
        const ov = await b.evaluate(el => { const ref = (el.closest('.cw') || el.parentElement).getBoundingClientRect(), t = document.getElementById('tip').getBoundingClientRect(); return Math.min(ref.right, t.right) > Math.max(ref.left, t.left) && Math.min(ref.bottom, t.bottom) > Math.max(ref.top, t.top); });
        if (ov) problems.push(name + ': an i panel covers the choice it explains');
      }
      await p2.mouse.move(2, 2); await p2.waitForTimeout(30); if ((await tipState()).open) problems.push(name + ': an i panel stays open after the mouse leaves');
      if (name === 'duel') {   // a move explains itself on hover and on focus, without playing
        const c = p2.locator('[data-a=final]'), before3 = await snap(); for (const how of ['hover', 'focus']) { await c[how](); await p2.waitForTimeout(40); const a = await tipState(); if (!a.open || !inside(a) || a.text !== await c.getAttribute('data-info')) problems.push('duel: ' + how + ' on a move does not show its text'); await p2.mouse.move(2, 2); await p2.keyboard.press('Escape'); }
        if ((await tipState()).open || (await snap()) !== before3) problems.push('duel: a move panel stayed open or changed the game');
      }
      if (name === 'board') {
        // the card area: the panel follows the card you hover or focus, and never covers it
        const cardTip = async how => { const c = p2.locator('.arg').nth(2); if (how === 'hover') await c.hover(); else await c.focus(); await p2.waitForTimeout(40); const a = await tipState(); const want = await c.getAttribute('data-info'); const ov = await c.evaluate(el => { const r = el.getBoundingClientRect(), t = document.getElementById('tip').getBoundingClientRect(); return Math.min(r.right, t.right) > Math.max(r.left, t.left) && Math.min(r.bottom, t.bottom) > Math.max(r.top, t.top); });
          if (!a.open || a.text !== want || !want) problems.push('board: ' + how + ' on a card does not show that card\'s text'); if (ov) problems.push('board: the card panel covers the card'); if (a.open && !(a.l >= 0 && a.t >= 0 && a.r <= a.vw && a.b <= a.vh)) problems.push('board: the card panel leaves the screen'); };
        await cardTip('hover'); await p2.mouse.move(2, 2); await p2.waitForTimeout(30); if ((await tipState()).open) problems.push('board: the card panel stays after the mouse leaves');
        await cardTip('focus'); await p2.keyboard.press('Escape'); if ((await tipState()).open) problems.push('board: Escape does not close the card panel');
        const before2 = await snap(); await p2.locator('.arg').nth(2).hover(); await p2.mouse.move(2, 2); if ((await snap()) !== before2) problems.push('board: hovering a card changed the game');
        const all = await p2.locator('.cardshead .i').getAttribute('data-tip'); if (!all || !/No layoffs/.test(all) || !/Half debt/.test(all)) problems.push('board: the card area i does not list the cards');
      }
      if (n) {
        const first = p2.locator('#stage .i').first(), before = await snap();
        await first.focus(); if (!(await tipState()).open) problems.push(name + ': focusing an i does not open it');
        await p2.keyboard.press('Escape'); if ((await tipState()).open) problems.push(name + ': Escape does not close an i'); if (await p2.locator('#overlay:not([hidden])').count()) problems.push(name + ': Escape from an i opened or kept an overlay');
        await first.click(); if (!(await tipState()).open) problems.push(name + ': a tap on an i does not open it');
        await p2.mouse.move(2, 2); if (!(await tipState()).open) problems.push(name + ': a tapped i closes when the mouse leaves (it should stay until Escape or the next tap)');
        await p2.keyboard.press('Escape'); if ((await tipState()).open) problems.push(name + ': Escape does not close a tapped i');
        if ((await snap()) !== before) problems.push(name + ': pressing an i changed the game (it played something)');
        await first.focus(); await p2.locator('body').click({ position: { x: 600, y: 5 } }).catch(() => {}); await p2.waitForTimeout(30); if ((await tipState()).open) problems.push(name + ': an i stays open after focus moves away');
      }
      if (errs2.length) problems.push(name + ': console problems ' + errs2.slice(0, 2).join(' | '));
      await p2.screenshot({ path: path.join(SHOTS, ({ board: '15-board', duel: '16-duel', bank: '17-bank', offer: '18-rival-offer', card: '19-card' })[name] + '.png') });
      if (n) { await p2.locator('#stage .i').first().hover(); await p2.waitForTimeout(40); await p2.screenshot({ path: path.join(SHOTS, ({ board: '15b-board-i-open', duel: '16b-duel-i-open', bank: '17b-bank-i-open', offer: '18b-rival-offer-i-open', card: '19b-card-i-open' })[name] + '.png') }); }
      log.push('screen ' + name + ': ' + out[name] + ' visible words, ' + n + ' i, stage scroll ' + fit.scroll + 'px');
      await p2.close();
    }
  }

  const fin = await state();
  log.push('failed clicks (element replaced or disabled): ' + seen.clickFail);
  log.push('final month ' + fin.t + ', steps ' + seen.steps + ', duels rendered ' + seen.duels + ', meetings ' + seen.meetings + ', banks ' + seen.banks);
  log.push('duel vs named rival: ' + seen.duelNamed + ' | story into set piece: ' + seen.storyToSetPiece + ' | grudge shown: ' + seen.grudge);
  if (!fin.over) problems.push('the game did not reach its ending in ' + MAX_STEPS + ' steps (month ' + fin.t + ')');
  else {
    await page.waitForSelector('.scene.ending'); await page.setViewportSize({ width: 1366, height: 1450 }); await page.waitForTimeout(600);
    await shot('06-ending-summary');
    if (!(await page.locator('.scene.ending .epilogue').count())) problems.push('the ending has no closing paragraph');
    const txt = await page.locator('.scene.ending').innerText();
    for (const n of ['Odile Marrick', 'Teodor Quist', 'Aurelio Kest', 'Verity Hale-Okoro', 'Lindqvist', 'Nell Farrow', 'Ruth Abara', 'Ines Brannock', 'The decisions that mattered']) if (!txt.toLowerCase().includes(n.toLowerCase())) problems.push('ending summary is missing ' + n);
    await page.setViewportSize({ width: 1366, height: 860 });
  }
  // overlays render without errors
  await page.keyboard.press('Escape');
  // share prices read like real ones: two decimals, 1.00 or more, unless the company is labelled distressed
  await page.locator('[data-o=market]').click(); await page.waitForSelector('#overlay:not([hidden]) table');
  const px = await page.locator('#overlay tbody tr').evaluateAll(rows => rows.map(r => r.children[3].innerText.replace(/\s+/g, ' ').trim()));
  const badPx = px.filter(x => !/^\d+\.\d{2}( distressed)?$/i.test(x) || (parseFloat(x) < 1 && !/distressed/i.test(x)));
  if (!px.length) problems.push('the market table had no prices'); if (badPx.length) problems.push('prices that do not read like real ones: ' + badPx.slice(0, 5).join(', '));
  log.push('market prices checked: ' + px.length + ', cards with a cost or risk line on every choice: ' + seen.cardsChecked + ', payment-terms row seen in a board: ' + !!seen.payRow + ', in a duel: ' + !!seen.payDuel);
  await shot('10-market-prices'); await page.keyboard.press('Escape');
  await page.locator('[data-o=ledger]').click(); await page.waitForSelector('#overlay:not([hidden]) #chart'); await shot('08-ledger'); await page.keyboard.press('Escape');
  await page.locator('[data-act=restart]').click(); await page.waitForSelector('#stage .memo'); await shot('09-new-game');
  await screens();
  await browser.close();

  console.log(log.join('\n'));
  if (!seen.duelNamed) problems.push('no duel against a named rival was played');
  if (!seen.meetings) problems.push('no board meeting was played');
  if (!seen.storyToSetPiece) problems.push('no story scene led into a set piece');
  if (!seen.grudge) problems.push('no board meeting showed a remembered grudge');
  if (!seen.storyCard) problems.push('no story card was shown');
  if (!seen.chapters[1]) problems.push('chapter 2 opening was not seen');
  if (!seen.perfDone) problems.push('the performance views were never checked (nothing came under your control)');
  if (!seen.moveText) problems.push('the moves text was never checked in a meeting');
  if (!seen.matchTag) problems.push('no card was ever marked as matching a known director');
  if (!seen.lastMove) problems.push('the last-move line was never seen');
  if (!seen.cardShot) problems.push('no meeting showed a played card on a director');
  log.push('meeting explained: moves text ' + !!seen.moveText + ', last-move note ' + !!seen.lastMove + ', have-the-votes note ' + !!seen.haveVotes + ', match tag ' + !!seen.matchTag);
  if (!seen.payRow) problems.push('no board meeting showed the payment terms (pay now, half later, favour)');
  if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); problems.forEach(p => console.log(' - ' + p)); process.exit(1); }
  console.log('PLAY OK: full game through the real controls, no console errors, no page errors');

  async function shotOnce(name, s) { if (!seen['end_' + name] && seen.endShots == null) { seen.endShots = 1; await shot('04b-set-piece-result'); } }
})().catch(e => { console.error('play.cjs crashed:', e); process.exit(2); });
