/* The Deal Table: screen layer. Reads the state, draws it, sends moves to Desk.act. No game rules live here. */
(function () {
  'use strict';
  const E = window.Engine, D = window.Desk;
  const SAVE_KEY = 'dealtable.save.v3';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const AUTO_MS = 900;        // a quiet desk lets time run after this pause
  const BEAT_MS = 220;        // input lock after a move, so a double press does not skip a result
  let G = null;
  const ui = { emp: null, empFull: false, hold: null, sel: null, overlay: null, seenLog: 0, navShown: null, auto: null, last: '', lastKind: '', lock: 0, queue: [], dir: null, tab: 'market', q: '', sector: 'ALL', sort: 'mcap', pick: null, startNav: 0, sceneNav: 0, inboxOpen: false, saveWarn: false, copySave: false };

  // ---------- helpers ----------
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"'`]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]));
  const fm = D.money;
  const pct = (x, d) => (x * 100).toFixed(d == null ? 0 : d) + '%';
  const spct = (x, d) => '<span class="' + (x > 0.0005 ? 'up' : x < -0.0005 ? 'down' : 'dim') + '">' + (x > 0 ? '+' : '') + pct(x, d == null ? 0 : d) + '</span>';
  const fin = x => typeof x === 'number' && isFinite(x);
  const nn = x => (fin(x) ? x : 0);
  const sfm = x => (!fin(x) || Math.abs(x) < 0.00049 ? '$0' : (x > 0 ? '+' : '') + fm(x));     // signed money
  const px2 = x => (fin(x) ? x : 0).toFixed(2);
  const gcls = x => (x > 0.0005 ? 'up' : x < -0.0005 ? 'down' : 'dim');
  const sgain = (x, p) => '<span class="' + gcls(x) + '">' + sfm(x) + ' (' + (p > 0.0005 ? '+' : '') + pct(fin(p) ? p : 0, Math.abs(p) < 0.1 ? 1 : 0) + ')</span>';
  const when = t => 'Year ' + (1 + Math.floor(t / 12)) + ' · ' + MONTHS[t % 12];
  const hue = name => { let h = 7; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360; return h; };
  const initials = name => name.replace(/^(the|an|a) /i, '').split(/[\s-]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const face = (name, cls) => '<span class="face ' + (cls || '') + '" style="--h:' + hue(name) + '">' + esc(initials(name)) + '</span>';
  const months = n => n + (n === 1 ? ' month' : ' months');
  const KIND = { tip: ['Tip', 'tip'], scan: ['Shortlist', 'deal'], knight: ['Founder', 'deal'], distress: ['Distressed', 'deal'], rival: ['Rival', 'rival'], bankCall: ['Bank', 'bank'], margin: ['Margin', 'warn'], review: ['Review', 'own'], tape: ['Markets', 'info'], staff: ['Staff', 'own'], launch: ['Launch', 'own'], lenders: ['Lenders', 'warn'], buyer: ['Legal', 'own'], story: ['Story', 'story'], chapter: ['Chapter', 'story'] };
  const lab = t => { const i = String(t).indexOf('|'); return i < 0 ? '<b>' + esc(t) + '</b>' : '<b>' + esc(t.slice(0, i)) + '</b><em>' + esc(t.slice(i + 1)) + '</em>'; };
  const plain = t => String(t).split('|')[0];
  // The small "i": one component for every explanation. Opens on hover, on keyboard focus and on tap; Escape, blur or moving away closes it.
  // It is a real button next to the thing it explains (never inside another button), so pressing it never plays a card. The text is escaped.
  const info = (text, about) => '<button type="button" class="i" aria-label="About ' + esc(about || 'this') + '" aria-description="' + esc(text) + '" data-tip="' + esc(text) + '">i</button>';
  // "Label|first sentence. More." -> the label and first sentence stay on screen, the rest sits behind an i
  const SENTENCE = /(?<=[.!?])\s+(?=[A-Z("'$])/;
  function choice(t, why) {
    const i = String(t).indexOf('|'), label = i < 0 ? String(t) : t.slice(0, i), sub = i < 0 ? '' : t.slice(i + 1), parts = sub.split(SENTENCE), rest = parts.slice(1).join(' ');
    return { html: '<b>' + esc(label) + '</b>' + (parts[0] ? '<em>' + esc(parts[0]) + '</em>' : '') + (why ? '<em class="why"> (' + esc(why) + ')</em>' : ''), tip: rest, label: label };
  }
  // share prices always read as two decimals; a company in distress may trade below 1.00 and is labelled
  const px = c => c.price.toFixed(2) + (c.distress > 0 ? ' <i class="dtag" title="The company is in distress: it cannot cover its interest" data-info="The company is in distress: it cannot cover its interest">distressed</i>' : '');

  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); ui.saveWarn = false; } catch (e) { ui.saveWarn = true; } }
  // The stored game, parsed but not yet trusted: adopt() checks it and draws it before anything is kept.
  function load() {
    try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { if (raw.length > D.SAVE.MAX_CHARS) return { why: 'the stored game is too large' }; return { s: JSON.parse(raw) }; } }
    catch (e) { return { why: 'the stored game is unreadable' }; }
    return null;
  }
  // Put a game that came from storage or a file on screen. The game you are playing stays safe until the new one has been checked and has drawn properly; only then is it saved.
  // Answers null on success, or the reason it was refused.
  function adopt(obj) {
    const why = D.validateSave(obj); if (why) return why;
    const prev = G, keep = { seen: ui.seenLog, nav: ui.navShown, overlay: ui.overlay, sel: ui.sel, pick: ui.pick, dir: ui.dir, hold: ui.hold };
    try {
      G = D.Story.upgrade(E.upgrade(obj)); ui.overlay = null; ui.sel = null; ui.pick = null; ui.dir = null; ui.hold = null; ui.seenLog = G.desk.logN; ui.navShown = E.nav(G);
      render(); D.moves(G);
    } catch (e) {
      G = prev; Object.assign(ui, { seenLog: keep.seen, navShown: keep.nav, overlay: keep.overlay, sel: keep.sel, pick: keep.pick, dir: keep.dir, hold: keep.hold });
      if (G) { try { render(); } catch (e2) { /* the previous game drew before, so this is not expected */ } }
      return 'it would not draw (' + String(e && e.message).slice(0, 60) + ')';
    }
    save(); return null;
  }
  function newGame(seed) {
    clearTimeout(ui.auto); ui.auto = null;
    G = D.newGame(seed || ((Date.now() % 2147483647) | 0) || 1);
    ui.sel = null; ui.overlay = null; ui.seenLog = G.desk.logN; ui.navShown = E.nav(G); ui.last = ''; ui.dir = null; ui.pick = null;
    save(); render();
  }

  // ---------- feedback ----------
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $('toast'); if (!msg) return; t.textContent = msg; t.className = 'show ' + (kind || '') + (G && G.desk && G.desk.mode === 'meeting' ? ' top' : '');   // in a meeting the toast sits at the top so it never covers the cards
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3800);
  }
  function tweenNav() {
    const target = E.nav(G), from = ui.navShown == null ? target : ui.navShown;
    ui.navShown = target; const el = $('navnum'); if (!el) return;
    if (Math.abs(target - from) < 0.005) { el.textContent = fm(target); return; }
    const t0 = performance.now(), dur = 600;
    el.parentNode.classList.remove('gain', 'loss'); void el.parentNode.offsetWidth; el.parentNode.classList.add(target > from ? 'gain' : 'loss');
    const chip = $('navchip'); if (chip) { chip.textContent = (target > from ? '+' : '') + fm(target - from); chip.className = 'navchip show ' + (target > from ? 'up' : 'down'); }
    (function f(now) { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fm(from + (target - from) * e); if (k < 1) requestAnimationFrame(f); else el.textContent = fm(target); })(t0);
  }

  // ---------- moves ----------
  function move(m, quiet) {
    if (!G) return null;
    const nav0 = E.nav(G), mode0 = G.desk.mode;
    const r = D.act(G, m);
    if (!r.ok) { toast(r.msg, 'err'); return r; }
    if (m.t !== 'close' && !quiet && r.msg) { ui.last = r.msg; ui.lastKind = r.good ? 'good' : r.bad ? 'bad' : ''; }
    if (m.t === 'card' || m.t === 'advance' || m.t === 'close') ui.sel = null;
    if (m.t === 'duel' || m.t === 'meet') ui.pick = null;
    ui.lock = performance.now() + BEAT_MS;
    save(); render();
    if (m.t === 'advance' && r.months) { /* quiet: the new card or log line tells the story */ }
    const sceneLines = G.desk.scene && Array.isArray(G.desk.scene.lines) ? G.desk.scene.lines.slice(-3) : [];
    if (r.msg && m.t !== 'close' && m.t !== 'advance' && !sceneLines.some(l => l.includes(r.msg))) toast(r.msg, r.good ? 'good' : r.bad ? 'bad' : 'ok');   // a line already in the dialogue box is not shown twice
    const fresh = G.desk.log.slice(-(G.desk.logN - ui.seenLog)); ui.seenLog = G.desk.logN;
    if (m.t === 'advance') { const worst = fresh.filter(x => x.k === 'bad').pop() || fresh.filter(x => x.k === 'good').pop(); if (worst) toast(worst.text, worst.k === 'bad' ? 'bad' : 'good'); }
    if (mode0 === 'desk' && G.desk.mode === 'desk') { /* fine */ }
    tweenNav();
    return r;
  }
  function buffered(fn) { if (performance.now() < ui.lock) { ui.queue.push(fn); setTimeout(flush, ui.lock - performance.now() + 5); } else fn(); }
  function flush() { if (performance.now() < ui.lock) { setTimeout(flush, 30); return; } const q = ui.queue.splice(0, 1); if (q.length) { q[0](); if (ui.queue.length) setTimeout(flush, BEAT_MS + 10); } }

  // ---------- top bar ----------
  function renderTop() {
    const n = E.nav(G), lim = E.loanLimit(G), gr = D.grade(G), goal = Math.min(1, Math.max(0, n / D.GOAL));
        $('top').innerHTML =
      '<div class="brand">THE DEAL TABLE</div>' +
      '<div class="clock"><b>' + when(G.t) + '</b><span class="bar"><i style="width:' + Math.min(100, G.t / E.CAMPAIGN_MONTHS * 100) + '%"></i></span><span class="dim">' + esc(G.t) + ' / ' + E.CAMPAIGN_MONTHS + '</span></div>' +
      '<div class="stat big' + '"><span>Net worth</span><span class="nw"><b id="navnum">' + fm(ui.navShown == null ? n : ui.navShown) + '</b><i id="navchip" class="navchip"></i></span></div>' +
      '<div class="stat"><span>Cash</span><b>' + fm(G.cash) + '</b></div>' +
      '<div class="stat"><span>Loan / limit</span><b class="' + (G.loan > lim * 0.85 && G.loan > 0.05 ? 'down' : '') + '">' + fm(G.loan) + ' / ' + fm(lim) + '</b></div>' +
      '<div class="stat goal"><span>Goal ' + fm(D.GOAL) + ' &middot; ' + esc(gr.title) + '</span><span class="bar amber"><i style="width:' + goal * 100 + '%"></i></span></div>' +
      '<div class="grow"></div>' +
      (ui.saveWarn ? '<span class="savewarn">Not saving ' + info('Your browser is blocking local storage. Download a save file from Menu to keep this run.', 'saving') + '</span>' : '') + '<button data-act="overlay" data-o="market" title="Key: M">Market</button><button data-act="overlay" data-o="empire" title="Key: Y">Empire</button><button data-act="overlay" data-o="ledger" title="Key: L">Ledger</button><button data-act="overlay" data-o="menu">Menu</button>';
  }

  function renderGoal() {
    const S = D.Story, ch = G.desk.ch, g = S.goal(G, ch), cp = S.chapterOf(G, ch);
    $('goalbar').innerHTML = '<span class="chap"><b>Chapter ' + (ch + 1) + ' of ' + S.CHAPTERS.length + '</b> ' + esc(cp.title) + ' <span class="dim">' + esc(cp.years) + '</span></span><span class="goaltext">Goal: ' + esc(g.text) + '</span>' +
      g.items.map(i => '<span class="gitem ' + (i.ok ? 'ok' : '') + '">' + (i.ok ? '&#10003; ' : '&#9675; ') + esc(i.label) + ' <b>' + esc(i.have) + '</b></span>').join('');
  }

  // ---------- inbox ----------
  function renderInbox() {
    const d = G.desk, over = D.isOver(G), el = $('inbox');
    if (!d.inbox.length) ui.inboxOpen = false;
    let tiles = '';
    const cur = currentCard();
    d.inbox.forEach(c => {
      const k = KIND[c.kind] || ['', 'info'], left = c.due - G.t;
      tiles += '<button class="tile ' + k[1] + (cur && cur.id === c.id && d.mode === 'desk' ? ' on' : '') + '" data-act="sel" data-id="' + c.id + '">' + face(c.from) +
        '<span class="tt"><b>' + esc(c.title) + '</b><span class="dim">' + esc(c.from) + '</span></span><span class="due' + (left <= 1 ? ' hot' : '') + '">' + (left <= 0 ? 'now' : left + 'm') + '</span></button>';
    });
    const runBtn = d.mode === 'desk' && !over ? '<button class="go" data-act="advance" title="Key: Space">' + (d.inbox.length ? 'Let time run &rarr;' : 'Run time &rarr;') + '<kbd>Space</kbd></button>' : '';
    let h = '<h3>Inbox <span class="count">' + d.inbox.length + '</span></h3>';
    h += '<div class="inboxbar phone-only">' +
      '<button type="button" class="inbox-toggle" data-act="toggleinbox" aria-expanded="' + (ui.inboxOpen ? 'true' : 'false') + '">Inbox <span class="count">' + d.inbox.length + '</span>' + (d.inbox.length ? ' <span class="chev">&#9662;</span>' : '') + '</button>' +
      '<div class="inboxbtns">' + runBtn + '</div></div>';
    if (!d.inbox.length) h += '<p class="empty dim">Nothing waiting. Time moves on its own until something needs you.</p>';
    h += '<div class="inbox-list">' + tiles + '</div>';
    h += '<div class="inboxbtns">' + runBtn + '</div>' + (d.inbox.length && d.mode === 'desk' ? '<p class="hint dim">Cards you ignore lapse at their deadline. Number keys pick an answer.</p>' : '');
    el.classList.toggle('open', !!ui.inboxOpen);
    el.innerHTML = h;
  }
  function renderBottomNav() {
    const nav = $('bottomnav'); if (!nav) return;
    const cur = ui.overlay || 'desk';
    const items = [
      ['desk', 'Desk'],
      ['holding', 'Holdings'],
      ['market', 'Market'],
      ['empire', 'Empire'],
      ['ledger', 'Ledger']
    ];
    nav.innerHTML = items.map(([id, label]) => {
      const on = cur === id;
      return '<button type="button" class="' + (on ? 'active' : '') + '" data-act="nav" data-to="' + id + '"' + (on ? ' aria-current="page"' : '') + '>' + label + '</button>';
    }).join('');
  }
  function currentCard() {
    const d = G.desk; if (!d.inbox.length) return null;
    return d.inbox.find(c => c.id === ui.sel) || d.inbox[0];
  }

  // ---------- stage ----------
  function renderStage() {
    const d = G.desk, el = $('stage');
    if (D.isOver(G)) { el.innerHTML = stageEnding(); return; }
    if (d.mode === 'duel') el.innerHTML = stageDuel();
    else if (d.mode === 'meeting') el.innerHTML = stageMeeting();
    else if (d.mode === 'bank') el.innerHTML = stageBank();
    else if (d.mode === 'sceneEnd') el.innerHTML = stageEnd();
    else if (d.inbox.length) el.innerHTML = stageCard(currentCard());
    else el.innerHTML = stageQuiet();
  }
  function reactLine() { const sc = G.desk.scene; if (ui.last && sc && Array.isArray(sc.lines) && sc.lines.slice(-2).some(l => String(l).includes(ui.last))) return ''; return ui.last ? '<div class="react ' + ui.lastKind + '">' + esc(ui.last) + '</div>' : ''; }
  function coach(text) { return '<div class="coach">' + esc(text) + '</div>'; }

  function stageQuiet() {
    return '<div class="quiet">' + reactLine() + '<div class="qline"><span class="dots"><i></i><i></i><i></i></span> Time passes. The phone is quiet.</div><p class="dim">' + esc(headline()) + '</p><button class="go" data-act="advance">Skip the wait <kbd>Space</kbd></button></div>';
  }
  function headline() {
    const n = G.news[0]; return n ? n.text : 'Markets are ' + E.REG[G.reg].name.toLowerCase() + '.';
  }

  function stageCard(c) {
    const k = KIND[c.kind] || ['', 'info'], left = c.due - G.t, tgt = c.tk ? E.co(G, c.tk) : null;
    let facts = '';
    if (tgt) {
      const x = E.metrics(G, tgt);
      facts = '<div class="facts"><span>' + esc(tgt.tk) + ' <b>' + px(tgt) + '</b></span><span>12m ' + spct(x.m12) + '</span><span>Market cap <b>' + fm(x.mcap) + '</b></span>' + '<span>Debt <b>' + fm(tgt.debt) + '</b></span>' + (c.kind !== 'tip' && c.kind !== 'review' ? '<span>Board <b>' + E.boardStance(G, tgt).toLowerCase() + '</b></span>' : '') + '</div>';
    }
    let trust = '';
    if (c.kind === 'tip') {
      const r = G.desk.brokers[c.data.broker], n = r.right + r.half + r.wrong;
      trust = '<div class="trust">Track record of ' + esc(D.BROKERS.find(b => b.id === c.data.broker).short) + ': ' + (n ? '<b class="up">' + esc(r.right) + ' right</b>, ' + esc(r.half) + ' half, <b class="down">' + esc(r.wrong) + ' wrong</b>' : '<span class="dim">no history with you yet</span>') + '</div>';
    }
    const opts = c.opts.map((o, i) => {
      const why = D.cardCan(G, c, o[0]), ch = choice(o[1], why);
      return '<div class="cw"><button class="opt' + (why ? ' off' : '') + '" data-act="card" data-id="' + esc(c.id) + '" data-o="' + esc(o[0]) + '" ' + (why ? 'title="' + esc(why) + '" aria-disabled="true"' : '') + '><kbd>' + (i + 1) + '</kbd><span>' + ch.html + '</span></button>' + (ch.tip ? info(ch.tip, ch.label) : '') + '</div>';
    }).join('');
    return '<article class="memo ' + k[1] + '">' + reactLine() +
      '<header>' + face(c.from, 'lg') + '<div><h2>' + esc(c.title) + (c.coach ? ' ' + info(c.coach, 'the advice on this card') : '') + '</h2><div class="dim">' + esc(c.from) + (c.who ? ' &middot; ' + esc(D.Story.CAST[c.who].role) : '') + ' &middot; ' + (left <= 0 ? '<b class="down">answer now</b>' : 'lapses in ' + months(left)) + '</div></div></header>' +
      '<p class="body">' + esc(c.text) + '</p>' + facts + trust + '<div class="opts">' + opts + '</div></article>';
  }

  // how you pay: all now, half later, or a favour. Each button says what it costs and what it risks before you press it.
  function payRow(sc, kind) {
    const c = E.co(G, sc.tk); if (!c) return '';
    const base = kind === 'meet' ? (c.undist > 0 ? c.undist : c.price) * (1 + (sc.stage === 'setPrice' ? D.T.MEET_PREM[0] : sc.prem + (sc.priceSteps || 0) * D.T.MEET_PRICE_STEP)) : null;
    const bk = D.favourBacker(G), nm = bk ? D.Story.SHORT[bk] : null;
    const need = pay => D.financing(G, c, kind === 'meet' ? (sc.stage === 'setPrice' ? base : D.meetPx(G, sc, c)) : sc.P * 1.03, sc.debtMode, pay);
    const mk = (pay, label) => {
      const f = need(pay), ok = (pay !== 'favour' || bk) && f.own <= G.cash + 1e-9 || pay === sc.pay;
      const sub = pay === 'now' ? fm(f.own) + ' now' : (bk || pay === 'later') ? fm(f.own) + ' now, owe ' + fm(f.owed * (1 + (pay === 'later' ? D.T.DEFER_FEE : D.T.FAVOUR_FEE))) + ' in ' + (pay === 'later' ? D.T.DEFER_MONTHS : D.T.FAVOUR_MONTHS) + ' mo' : 'needs a friend';
      return '<button class="opt dl pay' + (pay === sc.pay ? ' sel' : '') + (ok ? '' : ' off') + '" data-act="' + kind + '" data-a="pay" data-v="' + pay + '" ' + (ok ? '' : 'aria-disabled="true"') + '><span><b>' + label + '</b><em>' + esc(sub) + '</em></span></button>';
    };
    const tip = 'Pay now leaves nothing owed. Half later and a favour borrow the rest at a fee: miss the date and you break your word' + (nm ? ' and ' + nm + ' stops speaking to you' : ' and the sellers take shares back') + '.';
    return '<div class="payrow"><span class="paylab">How you pay ' + info(tip, 'paying later') + '</span>' + mk('now', 'Pay now') + mk('later', 'Half later') + mk('favour', bk ? 'Favour: ' + nm : 'Favour') + '</div>';
  }

  // ----- duel -----
  // price labels on the duel line: each takes the first free row near the one it prefers, so two close prices never sit on top of each other
  const LABEL_ROWS = [8, 72, 94, 116, 138, -14], LINE_PX = 540, CHAR_PX = 6.8, LABEL_PAD = 18;
  function priceMarks(list, lo, hi) {
    const taken = LABEL_ROWS.map(() => []); let deepest = 0;
    const html = list.map(m => {
      const x = Math.max(0, Math.min(100, (m.v - lo) / (hi - lo) * 100)), half = (m.label.length * CHAR_PX + LABEL_PAD) / 2, at = x / 100 * LINE_PX;
      const free = r => taken[r].every(t => Math.abs(t.at - at) >= t.half + half);
      const order = (m.above ? [0, 5, 1, 2, 3, 4] : [1, 2, 3, 4, 0, 5]), row = order.find(free), r = row === undefined ? 4 : row;
      taken[r].push({ at: at, half: half }); deepest = Math.max(deepest, LABEL_ROWS[r]);
      return '<div class="mk ' + m.cls + '" style="left:' + x + '%"><i></i><span style="top:' + LABEL_ROWS[r] + 'px">' + esc(m.label) + '</span></div>';
    }).join('');
    return { html: html, height: Math.max(72, deepest) + 26 };
  }
  function stageDuel() {
    const sc = G.desk.scene, c = E.co(G, sc.tk), prof = D.RIVAL[sc.rival];
    if (!c) return '<div class="quiet">The target is gone.</div>';
    const cap = D.maxPx(G, c, sc.debtMode), lo = Math.min(c.price, sc.est) * 0.9, hi = Math.max(cap, sc.P, sc.est * 1.3) * 1.04;
    const f = (px, mode) => D.financing(G, c, px, mode || sc.debtMode);
    const nextOwn = f(sc.P * 1.03).own, can = p => sc.P * (1 + p) <= cap * (1 + 1e-9);
    const over = x => { const o = x / sc.est - 1; return (o >= 0 ? '+' : '') + pct(o); };
    const btn = (key, id, label, sub, ok, cls, tip) => '<div class="cw"><button class="opt dl ' + (cls || '') + (ok ? '' : ' off') + '" data-act="duel" data-a="' + id + '" ' + (ok ? '' : 'aria-disabled="true"') + (tip ? ' data-info="' + esc(tip) + '"' : '') + '><kbd>' + key + '</kbd><span><b>' + label + '</b><em>' + sub + '</em></span></button></div>';
    const finalAt = (sc.P * 1.15 * 1.03).toFixed(2), movesTip = 'Last and best jumps 15% and ends the duel if they are below ' + finalAt + '. A bluff fails if they hold more, and they remember. A probe buys a rumour that can be wrong.';
    const lines = sc.lines.slice(-3).map((l, i, a) => '<p class="' + (i === a.length - 1 ? 'new' : '') + '">' + esc(l) + '</p>').join('');
    const rounds = Array.from({ length: sc.maxRounds }, (_, i) => '<i class="' + (i < sc.round - 1 ? 'used' : i === sc.round - 1 ? 'now' : '') + '"></i>').join('');
    const marks = [{ v: sc.est, cls: 'fair', label: 'Advisers’ fair value ' + sc.est.toFixed(2), above: true }];
    if (sc.bid) marks.push({ v: sc.bid, cls: 'mine', label: 'You ' + sc.bid.toFixed(2), above: true });
    marks.push({ v: sc.P, cls: 'rival', label: D.Story.SHORT[D.Story.RIVKEY[sc.rival]] + ' ' + sc.P.toFixed(2) }, { v: c.price, cls: 'mkt', label: 'Market ' + c.price.toFixed(2) }, { v: cap, cls: 'cap', label: 'Your ceiling ' + cap.toFixed(2) });
    if (sc.hint) marks.push({ v: sc.hint, cls: 'hint', label: 'Rumoured top ' + sc.hint.toFixed(2) });
    const line = priceMarks(marks, lo, hi);
    const band = '<div class="band" style="left:' + Math.max(0, (sc.est * 0.9 - lo) / (hi - lo) * 100) + '%;width:' + Math.min(100, (sc.est * 0.2) / (hi - lo) * 100) + '%"></div>';
    const mem = (sc.why && sc.why.length) ? '<div class="memory"><b>They remember</b>' + sc.why.map(w => '<p>' + esc(w) + '</p>').join('') + '</div>' : '';
    return '<section class="scene duel">' + reactLine() +
      '<header>' + face(sc.rival, 'lg') + '<div><h2>Bidding duel: ' + esc(c.name) + (sc.coach && sc.round === 1 ? ' ' + info(sc.coach, 'the advice on this duel') : '') + '</h2><div class="dim">against ' + esc(sc.rival) + ' ' + info(prof.tag, sc.rival) + '</div></div><div class="rounds" title="Rounds">' + rounds + '</div></header>' +
      '<div class="ladder" style="height:' + line.height + 'px">' + band + '<div class="axis"></div>' + line.html + '</div>' +
      '<div class="duelnums"><div><span>Their bid</span><b>' + sc.P.toFixed(2) + '</b><em>' + over(sc.P) + ' vs advisers</em></div><div><span>Cash for a 3% top</span><b>' + fm(nextOwn) + '</b><em>of ' + fm(G.cash) + '</em></div><div><span>Deal debt</span><b>' + esc(sc.debtMode) + '</b><button class="mini" data-act="duel" data-a="debt" data-v="' + (sc.debtMode === 'max' ? 'half' : sc.debtMode === 'half' ? 'none' : 'max') + '" data-info="Deal debt is borrowed by the company, so you pay less cash. It is the company&#39;s debt, not yours, and it lowers the share price."><kbd>D</kbd> change</button></div></div>' + payRow(sc, 'duel') +
      mem + '<div class="dialog">' + lines + '</div>' +
      '<div class="cardshead">Moves ' + info(movesTip, 'the moves') + '</div><div class="opts grid">' +
      btn('1', 'r3', 'Raise 3%', '&rarr; ' + (sc.P * 1.03).toFixed(2), can(0.03)) + btn('2', 'r6', 'Raise 6%', '&rarr; ' + (sc.P * 1.06).toFixed(2), can(0.06)) + btn('3', 'r10', 'Raise 10%', '&rarr; ' + (sc.P * 1.10).toFixed(2), can(0.10)) +
      btn('F', 'final', 'Last and best', '&rarr; ' + (sc.P * 1.15).toFixed(2), can(0.15), 'strong', 'A jump of 15%. It ends the duel at once if they are below ' + finalAt + '.') +
      btn('B', 'bluff', 'Bluff', 'Bid ' + (sc.P * 1.03).toFixed(2) + '. Risky', can(0.03), '', 'Bid and say it is final. It fails if they hold more, and they remember.') +
      btn('P', 'probe', 'Probe (' + esc(sc.probes) + ' left)', fm(D.T.PROBE_COST) + ' and a round', sc.probes > 0 && G.cash >= D.T.PROBE_COST, '', 'Pay for a rumour of their ceiling. The rumour can be wrong.') +
      btn('W', 'walk', 'Walk away', 'No cost', true, 'soft', E.shares(G, sc.tk) > 0 ? 'Your shares are paid at their price.' : 'They take the company.') + '</div></section>';
  }

  // ----- meeting -----
  function stageMeeting() {
    const sc = G.desk.scene, c = E.co(G, sc.tk); if (!c) return '<div class="quiet">The target is gone.</div>';
    const votes = D.meetVotes(sc), left = nn(sc.actions);
    const px = D.meetPx(G, sc, c), f = D.financing(G, c, px, sc.debtMode);
    const head = '<header>' + face(c.name, 'lg') + '<div><h2>Board meeting: ' + esc(c.name) + (sc.coach && left === D.T.MEET_ACTIONS ? ' ' + info(sc.coach, 'the advice on this meeting') : '') + '</h2><div class="dim">' + esc(sc.kind === 'knight' ? 'A friendly room: the founder asked you in' : sc.kind === 'distress' ? 'A desperate board' : 'A cold approach') + ' &middot; ' + esc(E.SEC[c.sec] ? E.SEC[c.sec].name : '') + '</div></div>' +
      '<div class="moves"><div class="rounds" title="Moves left">' + Array.from({ length: D.T.MEET_ACTIONS }, (_, i) => '<i class="' + (i < D.T.MEET_ACTIONS - left ? 'used' : '') + '"></i>').join('') + '</div><span class="mt"><span class="movetext' + (left === 1 ? ' last' : '') + '">' + moveText(sc) + '</span>' + info(MOVES_TIP, 'moves and votes') + '</span></div></header>';
    if (sc.stage === 'setPrice') {
      const base = c.undist > 0 ? c.undist : c.price;
      const prems = D.T.MEET_PREM.map((v, i) => { const p2 = base * (1 + v), own = D.financing(G, c, p2, sc.debtMode).own, ok = own <= G.cash; return '<button class="opt dl' + (ok ? '' : ' off') + '" data-act="meet" data-a="prem" data-v="' + v + '" ' + (ok ? '' : 'aria-disabled="true"') + '><kbd>' + (i + 1) + '</kbd><span><b>' + p2.toFixed(2) + ' a share</b><em>' + pct(v) + ' over. ' + (ok ? fm(own) + ' of your cash' : 'too much') + '</em></span></button>'; }).join('');
      return '<section class="scene meet">' + reactLine() + head + memBox(sc) + '<p class="body">Five directors, three votes needed. What do you offer?</p>' + payRow(sc, 'meet') + '<div class="opts grid">' + prems +
        '<button class="opt dl soft" data-act="meet" data-a="leave"><kbd>X</kbd><span><b>Leave</b><em>No offer, no cost</em></span></button></div></section>';
    }
    const CARE = { price: 'Price', jobs: 'Jobs', name: 'The name', growth: 'Growth', safety: 'Safety', cash: 'Cash' };
    const dirs = sc.dirs.map((x, i) => {
      const mood = D.moodOf(x.lean), n = cardsOn(x), pos = Math.max(0, Math.min(100, (nn(x.lean) + 3) / 6 * 100));
      return '<button class="dir' + (ui.dir === i ? ' sel' : '') + '" data-act="dir" data-i="' + i + '"><b>' + esc(x.name) + '</b><span class="role">' + esc(x.role) + '</span><span class="mood">' + esc(mood) + '</span><span class="meter"><i style="left:' + pos + '%"></i></span>' +
        '<span class="care">' + (x.known ? 'Cares: ' + esc(CARE[x.care] || x.care) : '') + (n ? (x.known ? ' &middot; ' : '') + n + (n === 1 ? ' card' : ' cards') : '') + '</span>' + (x.tag ? '<span class="grudge">' + esc(x.tag) + '</span>' : '') + '<kbd>' + (i + 1) + '</kbd></button>';
    }).join('');
    const sel = ui.dir, dsel = sel != null ? sc.dirs[sel] : null, first = dsel ? dsel.name.split(' ')[0] : '';
    const keys = { price: 'P', jobs: 'J', name: 'N', growth: 'G', safety: 'S', cash: 'C', threat: 'T', record: 'R' };
    const args = D.ARGKEYS.map(k => {
      const why = k === 'price' ? (left > 0 ? null : 'no moves left') : (sel == null ? 'pick a director first' : left <= 0 ? 'no moves left' : null);
      const match = !!(dsel && dsel.known && dsel.care === k);
      return '<button class="arg' + (why ? ' off' : '') + (match ? ' match' : '') + '" data-act="arg" data-k="' + k + '" data-info="' + esc(CARD_TIP[k]) + '" ' + (why ? 'title="' + esc(why) + '" aria-disabled="true"' : '') + '><kbd>' + keys[k] + '</kbd><span><b>' + esc(CARD_NAME[k]) + '</b>' + (CARD_TAG[k] ? '<em' + (CARD_TAG[k] === 'Promise' ? ' class="promise"' : '') + '>' + esc(CARD_TAG[k]) + '</em>' : '') + '</span></button>';
    }).join('');
    const lines = sc.lines.slice(-1).map(l => '<p class="new">' + esc(l) + '</p>').join('');
    const debtNext = sc.debtMode === 'max' ? 'half' : sc.debtMode === 'half' ? 'none' : 'max';
    return '<section class="scene meet">' + reactLine() + head + memBox(sc) +
      '<div class="offerbar"><span>Offer <b>' + px.toFixed(2) + '</b> (' + pct(sc.prem + (sc.priceSteps || 0) * D.T.MEET_PRICE_STEP) + ' over)</span><span>Cash <b>' + fm(f.own) + '</b></span><span>Debt <b>' + fm(f.debt) + '</b> <button class="mini" data-act="meet" data-a="debt" data-v="' + debtNext + '" title="' + esc(DEBT_TIP) + '">' + esc(sc.debtMode) + '</button></span>' +
      '<span class="tally' + (votes >= 3 ? ' ready' : '') + '"><b>' + votes + ' of 5</b> votes. Need 3' + '</span></div>' +
      payRow(sc, 'meet') + '<div class="dirs">' + dirs + '</div><div class="dialog">' + lines + '</div>' +
      '<div class="argbar"><div class="cw"><button class="opt dl' + (dsel && !dsel.known && left > 0 ? '' : ' off') + '" data-act="listen"><kbd>L</kbd><span><b>Listen' + (dsel ? ' to ' + esc(first) : '') + '</b><em>1 move</em></span></button></div>' +
      '<button class="opt dl strong heavy" data-act="meet" data-a="vote"><kbd>V</kbd><span><b>Call the vote</b></span></button><button class="opt dl soft" data-act="meet" data-a="leave"><kbd>X</kbd><span><b>Leave</b></span></button></div>' +
      '<div class="cardshead">Cards ' + info(CARDS_ALL, 'the eight cards') + '</div><div class="args">' + args + '</div></section>';
  }

  // what a move is, in words (desk.js meetMove): a listen and a card each cost one move; a second card on the same director works at half strength
  const moveText = sc => nn(sc.actions) === 1 ? 'Last move, then the vote' : nn(sc.actions) + ' moves left';
  const MOVES_TIP = 'Listening and each card cost 1 move; listening plays no card. A second card on one director is half strength. With three votes, call it: more cards can lose one.';
  const LISTEN_TIP = 'Learn what they care about, and warm them a little. It plays no card.';
  const VOTES_TIP = 'You have the votes. Call it now, or spend moves at your own risk: a card can lose a director as well as win one.';
  const DEBT_TIP = 'Free, costs no move, wins no votes. Deal debt is the company\'s, not yours. The Half debt card does win votes.';
  const CARD_NAME = { price: 'Raise offer 4%', jobs: 'No layoffs', name: 'Keep the name', growth: 'Growth capital', safety: 'Half debt', cash: 'Fat dividend', threat: 'Hostile hint', record: 'Your record' };
  const CARD_TAG = { price: 'Costs cash', jobs: 'Promise', name: 'Promise', growth: 'Promise', safety: 'More cash in', cash: 'Payout 80%', threat: '', record: '' };
  const CARD_TIP = {
    price: 'Lifts all five directors, not just the one selected. Your offer rises 4% and costs cash.',
    jobs: 'A promise that binds only if you win: no layoffs for 24 months. Cutting costs there breaks it and costs reputation.',
    name: 'A promise that binds only if you win: do not sell for 24 months. Selling early costs reputation.',
    growth: 'A promise that binds only if you win: invest within 24 months or lose 5 reputation.',
    safety: 'Caps the deal debt at half, so more of your own cash goes in. Not a promise.',
    cash: 'Not a promise, but if you win the payout is set to 80%.',
    threat: 'No promise. Wins over greedy directors, insults the proud.',
    record: 'No promise. Worth more as your reputation grows.',
  };
  // for touch, where nothing hovers: the card area's i lists them all
  const CARDS_ALL = 'Raise offer: lifts all five, costs cash. No layoffs, Keep the name, Growth capital: promises, binding only if you win. Half debt: more cash in. Fat dividend: payout 80%. Hostile hint, Your record: no promise.';
  const cardsOn = x => (Array.isArray(x.played) ? x.played.length : fin(x.talked) ? x.talked : 0);
  function memBox(sc) { return sc.why && sc.why.length ? '<div class="memory"><b>' + (sc.bran ? 'Her board remembers' : 'They remember') + '</b>' + sc.why.map(w => '<p>' + esc(w) + '</p>').join('') + '</div>' : ''; }
  // ----- bank -----
  function stageBank() {
    const sc = G.desk.scene, ok = a => !sc.done && sc.round <= sc.maxRounds && D.moves(G).some(m => m.t === 'bank' && m.a === a);
    const lines = sc.lines.slice(-3).map((l, i, a) => '<p class="' + (i === a.length - 1 ? 'new' : '') + '">' + esc(l) + '</p>').join('');
    const mood = D.bankMood(sc), pat = Array.from({ length: 3 }, (_, i) => '<i class="' + (i < sc.patience ? 'on' : '') + '"></i>').join('');
    const btn = (key, id, label, sub) => '<button class="opt dl' + (ok(id) ? '' : ' off') + '" data-act="bank" data-a="' + id + '" ' + (ok(id) ? '' : 'aria-disabled="true"') + '><kbd>' + key + '</kbd><span><b>' + label + '</b><em>' + sub + '</em></span></button>';
    return '<section class="scene bank">' + reactLine() + '<header>' + face('Teodor Quist', 'lg') + '<div><h2>Facility talks' + (sc.coach && sc.round === 1 ? ' ' + info(sc.coach, 'the advice on this meeting') : '') + '</h2><div class="dim">Teodor Quist, Aldane Bank &middot; ' + esc(mood).toLowerCase() + '</div></div><div class="patience" title="Banker patience">' + pat + '</div></header>' +
      '<div class="termsheet"><div><span>Amount</span><b>' + fm(sc.amt) + '</b></div><div><span>Rate</span><b>base + ' + (sc.adj * 100).toFixed(1) + ' pts</b></div><div><span>Forced sale at ' + info('A forced sale happens when your loan passes this share of your limit. A tight covenant is cheaper, a loose one dearer. About ' + pct(E.loanRate(G) - (G.loanAdj || 0) + sc.adj, 1) + ' a year all in; ' + fm(sc.room) + ' of room.', 'the terms') + '</span><b>' + Math.round(sc.trig * 100) + '%</b></div><div><span>Fee</span><b>' + fm(sc.amt * sc.fee) + '</b></div></div>' +
      memBox(sc) + '<div class="dialog">' + lines + '</div>' +
      '<div class="opts grid">' + btn('1', 'rate', 'Ask for a lower rate', 'Half a point off. May fail.') + btn('2', 'more', 'Ask for more money', 'A quarter more. May fail.') + btn('3', 'loose', 'Ask for a looser covenant', '+0.4 pts. May fail.') + btn('4', 'tighten', 'Offer a tighter covenant', 'Always works. -0.4 pts.') +
      '<button class="opt dl strong heavy" data-act="bank" data-a="accept"><kbd>A</kbd><span><b>Sign</b><em>' + fm(sc.amt) + ', fee ' + fm(sc.amt * sc.fee) + '</em></span></button><button class="opt dl" data-act="bank" data-a="half"><kbd>H</kbd><span><b>Sign for half</b><em>' + fm(sc.amt * D.T.BANK_HALF) + ', no fee</em></span></button><button class="opt dl soft" data-act="bank" data-a="walk"><kbd>W</kbd><span><b>Walk away</b><em>No cost</em></span></button></div></section>';
  }

  // ----- scene end & ending -----
  function stageEnd() {
    const sc = G.desk.scene, r = sc.result || { res: 'left', msg: '' };
    const won = r.res === 'won', stamp = won ? (sc.type === 'bank' ? 'SIGNED' : 'DEAL WON') : r.res === 'walked' ? 'WALKED' : r.res === 'left' ? 'LEFT' : r.res === 'pulled' ? 'PULLED' : 'LOST';
    const cls = won ? 'won' : r.res === 'walked' || r.res === 'left' ? 'flat' : 'lost';
    let facts = '';
    if (won && sc.type !== 'bank') {
      const c = E.co(G, sc.tk);
      facts = '<div class="facts big"><span>Paid <b>' + r.px.toFixed(2) + '</b> a share</span><span class="' + (r.over > 0.15 ? 'down' : 'up') + '">' + (r.over >= 0 ? '+' : '') + pct(r.over) + ' vs true fair value</span><span>Your cash <b>' + fm(r.own) + '</b></span><span>Deal debt <b>' + fm(r.debt) + '</b></span>' + (c ? '<span>You own <b>' + pct(E.stake(G, c)) + '</b></span>' : '') + '</div>';
    }
    return '<section class="scene end ' + cls + '"><div class="stamp">' + stamp + '</div><p class="body">' + esc(r.msg) + '</p>' + facts + '<ul class="dialog">' + sc.lines.slice(-4).map(l => '<li>' + esc(l) + '</li>').join('') + '</ul><button class="go" data-act="close">Continue <kbd>Enter</kbd></button></section>';
  }
  function stageEnding() {
    const S = D.Story, g = D.grade(G), n = E.nav(G), st = G.desk.stats, e = G.desk.ending || S.endingOf(G), tone = e.tone;
    const stamp = e.id === 'wiped' ? 'BANKRUPT' : g.won ? 'GOAL MET' : 'FINAL';
    const goalLine = e.id === 'wiped' ? 'The bank called the loan and there was nothing left to sell.' : g.won ? 'You beat the ' + fm(D.GOAL) + ' goal.' : 'The goal was ' + fm(D.GOAL) + '. You finished ' + fm(D.GOAL - n) + ' short.';
    const chap = S.CHAPTERS.map((c, i) => { const cm = S.chapterOf(G, i); return '<li class="' + (e.goals[i] ? 'ok' : 'miss') + '"><b>' + (e.goals[i] ? '&#10003;' : '&#10007;') + '</b> ' + esc(cm.title) + '<span class="dim"> ' + esc(cm.years) + '</span></li>'; }).join('');
    const ppl = e.people.map(p => '<div class="person ' + (p.rel >= 1 ? 'warm' : p.rel <= -1 ? 'cold' : '') + '">' + face(p.name) + '<div><b>' + esc(p.name) + '</b> <span class="mood2">' + esc(p.mood) + '</span><br><span class="dim">' + esc(p.line) + '</span></div></div>').join('');
    const decs = e.decisions.length ? e.decisions.map(x => '<li><span class="dim">' + when(x.t) + '</span> ' + esc(x.text) + '</li>').join('') : '<li class="dim">You made no decision that anyone will remember.</li>';
    return '<section class="scene ending ' + (g.won ? 'won' : e.id === 'wiped' || e.id === 'disgraced' ? 'lost' : 'flat') + '"><div class="stamp">' + stamp + '</div><h2>' + esc(e.title) + '</h2><p class="body">' + esc(e.blurb) + '</p>' + (e.epilogue ? '<p class="body epilogue">' + esc(e.epilogue) + '</p>' : '') +
      '<div class="final"><b>' + fm(n) + '</b><span>from $20.0M &middot; ' + g.mult.toFixed(1) + 'x &middot; market index ' + spct(G.idx / 1000 - 1) + '</span></div><p class="dim">' + esc(goalLine) + '</p>' +
      '<div class="story-sum"><h3>The story you wrote</h3><div class="sum-cols"><div><h4>Chapters</h4><ul class="chaps">' + chap + '</ul><h4>The decisions that mattered</h4><ul class="decs">' + decs + '</ul></div><div><h4>What they think of you</h4><div class="people">' + ppl + '</div></div></div></div>' +
      '<div class="facts big"><span>Duels <b>' + esc(st.duelsWon) + ' won</b> / ' + esc(st.duelsLost) + ' lost</span><span>Boards <b>' + esc(st.meetWon) + ' won</b> / ' + esc(st.meetLost) + ' lost</span><span>Promises <b>' + esc(st.vowsKept || 0) + ' kept</b> / ' + esc(st.vowsBroken) + ' broken</span><span>Bluffs <b>' + esc(st.bluffsWon) + ' worked</b> / ' + esc(st.bluffsLost) + ' failed</span><span>Margin calls <b>' + esc(G.stats.marginCalls) + '</b></span></div>' +
      '<canvas id="endchart" class="chart"></canvas><button class="go" data-act="restart">Play again <kbd>Enter</kbd></button></section>';
  }

  // ---------- side ----------
  function renderSide() {
    const d = G.desk, rows = D.holdingRows(G);
    let h = '<h3>Holdings ' + info('Avg is your average price per share, fees included. Gain is against what you paid. Click a row for the detail.', 'holdings') + '</h3>';
    if (!rows.length) h += '<p class="dim empty">You hold nothing yet. Tips and shortlists will put you in the game.</p>';
    else {
      h += '<div class="holdlist">' + rows.map(r =>
        '<button class="hold" data-act="holding" data-tk="' + esc(r.tk) + '" title="' + esc(r.name) + '"><span class="h1"><b>' + esc(r.tk) + '</b>' + (r.controlled ? '<span class="ctl">control</span>' : '') + '<span class="dim">' + pct(r.stake, r.stake < 0.1 ? 1 : 0) + '</span><span class="grow"></span><span class="hv">' + fm(r.value) + '</span></span>' +
        (r.offer ? '<span class="h3 offertag">Offer pays in ' + months(nn(r.offer.months)) + '</span>' : '') +
        '<span class="h2"><span>paid ' + px2(r.avg) + ' &middot; now ' + px2(r.price) + '</span><span class="grow"></span>' + sgain(r.gain, r.gainPct) + '</span></button>').join('') + '</div>';
      const T = rows.reduce((a, r) => ({ v: a.v + r.value, c: a.c + r.cost }), { v: 0, c: 0 }), tg = T.v - T.c;
      h += '<div class="holdtot"><span>All ' + rows.length + '</span><span><b>' + fm(T.v) + '</b></span>' + sgain(tg, T.c > 0 ? tg / T.c : 0) + '</div><button class="mini holdall" data-act="holdings" title="Key: H">Table <kbd>H</kbd></button>';
    }
    h += '<h3>The cast</h3>' + D.Story.relations(G).map(r => '<div class="crow" title="' + esc(r.role) + '"><span>' + esc(r.short) + '</span><span class="rbar"><i class="' + (nn(r.rel) > 0 ? 'p' : nn(r.rel) < 0 ? 'n' : '') + '" style="width:' + Math.abs(nn(r.rel)) / 6 * 50 + '%;' + (nn(r.rel) < 0 ? 'right:50%' : 'left:50%') + '"></i></span><span class="dim">' + esc(r.mood.replace('is ', '').replace(/\byour?\b/, '').replace(' of', '').trim() || 'neutral') + '</span></div>').join('') + '<div class="crow"><span>Regulator</span><span class="rbar"><i class="n" style="left:0;width:' + Math.min(100, d.heat) + '%"></i></span><span class="dim">' + Math.round(d.heat) + '</span></div>';
    h += '<h3>Trust ledger</h3>';
    D.BROKERS.forEach(b => { const r = d.brokers[b.id], n = nn(r.right) + nn(r.half) + nn(r.wrong); h += '<div class="trow"><span>' + esc(b.short) + '</span><span class="tbar">' + (n ? '<i class="r" style="flex:' + nn(r.right) + '"></i><i class="h" style="flex:' + nn(r.half) + '"></i><i class="w" style="flex:' + nn(r.wrong) + '"></i>' : '<i class="n" style="flex:1"></i>') + '</span><span class="dim">' + (n ? nn(r.right) + '/' + n : '?') + '</span></div>'; });
    h += '<h3>Desk log</h3><ul class="log">' + d.log.slice(-7).reverse().map(l => '<li class="' + l.k + '">' + esc(l.text) + '</li>').join('') + '</ul>';
    h += '<div class="sidebtns"><button data-act="bankcall">Call the bank</button></div>';
    $('side').innerHTML = h;
  }

  // ---------- overlays ----------
  function renderOverlay() {
    const o = $('overlay');
    if (!ui.overlay) { o.hidden = true; o.innerHTML = ''; return; }
    o.hidden = false;
    let body = '';
    if (ui.overlay === 'market') body = ovMarket(); else if (ui.overlay === 'empire') body = ovEmpire(); else if (ui.overlay === 'ledger') body = ovLedger(); else if (ui.overlay === 'holding') body = ovHolding(); else body = ovMenu();
    o.innerHTML = '<div class="sheet"><button class="close" data-act="overlay" data-o="">Close <kbd>Esc</kbd></button>' + body + '</div>';
    if (ui.overlay === 'ledger') requestAnimationFrame(() => drawLine($('chart'), [{ data: G.navHist, color: '#f2b84b', log: true, fmt: fm }]));
  }
  function ovMarket() {
    const q = ui.q.trim().toLowerCase();
    let list = G.cos.filter(c => (ui.sector === 'ALL' || c.sec === ui.sector) && (!q || c.tk.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))).map(c => ({ c: c, x: E.metrics(G, c) }));
    const key = { mcap: o => o.x.mcap, m12: o => -o.x.m12, pe: o => o.x.pe == null ? 1e9 : o.x.pe, price: o => -o.c.price, tk: o => o.c.tk, stake: o => -o.x.stake }[ui.sort] || (o => o.x.mcap);
    list.sort((a, b) => { const A = key(a), B = key(b); return typeof A === 'string' ? A.localeCompare(B) : A - B; });
    const th = (k, l) => '<th data-act="sort" data-k="' + k + '" class="' + (ui.sort === k ? 'on' : '') + '">' + l + '</th>';
    const rows = list.slice(0, 40).map(o => '<tr data-act="pick" data-tk="' + esc(o.c.tk) + '" class="' + (ui.pick === o.c.tk ? 'on' : '') + '"><td><b>' + esc(o.c.tk) + '</b></td><td>' + esc(o.c.name) + '</td><td>' + esc(o.c.sec) + '</td><td class="r">' + px(o.c) + '</td><td class="r">' + spct(o.x.m12) + '</td><td class="r">' + fm(o.x.mcap) + '</td><td class="r">' + (o.x.pe ? o.x.pe.toFixed(1) : '-') + '</td><td>' + E.boardStance(G, o.c) + '</td><td class="r">' + (o.x.stake > 0 ? pct(o.x.stake, 1) : '') + '</td></tr>').join('');
    let act = '<div class="pickbar dim">Pick a row to trade or approach the board.</div>';
    if (ui.pick && E.co(G, ui.pick)) {
      const c = E.co(G, ui.pick), why = D.approachBlock(G, c.tk), held = E.shares(G, c.tk) > 0;
      act = '<div class="pickbar"><b>' + esc(c.name) + '</b> ' + px(c) + '<button data-act="buy" data-f="0.1">Buy 10% of cash</button><button data-act="buy" data-f="0.5">Buy half</button>' + (held ? '<button data-act="sell" data-f="0.5">Sell half</button><button data-act="sell" data-f="1">Sell all</button>' : '') + '<button class="go" data-act="approach" ' + (why ? 'title="' + esc(why) + '" aria-disabled="true"' : '') + '>Approach the board' + (why ? ' (' + esc(why) + ')' : '') + '</button></div>';
    }
    return '<h2>Market</h2><div class="filters"><input id="mq" placeholder="Search" value="' + esc(ui.q) + '"><select id="msec"><option value="ALL">All sectors</option>' + E.SECTORS.map(s => '<option value="' + s.id + '"' + (ui.sector === s.id ? ' selected' : '') + '>' + s.name + '</option>').join('') + '</select></div>' + act +
      '<div class="tablewrap"><table><thead><tr>' + th('tk', 'Ticker') + '<th>Company</th><th>Sector</th>' + th('price', 'Price') + th('m12', '12m') + th('mcap', 'Mkt cap') + th('pe', 'P/E') + '<th>Board</th>' + th('stake', 'You') + '</tr></thead><tbody>' + rows + '</tbody></table></div><p class="dim">Showing 40 of ' + list.length + ' ' + info('Market buying stops at 30%. Past that you need a board meeting.', 'buying limits') + '</p>';
  }
  const HOW = { takeover: 'Takeover', duel: 'Bidding duel', board: 'Board vote', tender: 'Tender offer', market: 'Market buying', merger: 'Merger', loaded: 'Save loaded', control: 'Control gained' };
  function trackLine(sc) {
    return sc.loaded ? 'Tracking since ' + when(sc.since) + ' (the month this save was loaded; older history was not kept).' : (HOW[sc.how] || 'Control gained') + ', ' + when(sc.since) + (sc.months > 0 ? ', ' + months(sc.months) + ' ago.' : ', this month.');
  }
  function scoreTable(sc) {
    const T = sc.then, N = sc.now, lev = x => (x == null ? 'n/a' : x.toFixed(1) + 'x');
    const row = (label, a, b, chg, cls, tip) => '<tr><td>' + label + (tip ? ' ' + info(tip, label) : '') + '</td><td class="r">' + a + '</td><td class="r">' + b + '</td><td class="r ' + cls + '">' + chg + '</td></tr>';
    const dm = (N.margin - T.margin) * 100, dl = T.lev != null && N.lev != null ? N.lev - T.lev : null;
    return '<table class="sctable"><thead><tr><th></th><th class="r">' + (sc.loaded ? 'At load' : 'Then') + '</th><th class="r">Now</th><th class="r">Change</th></tr></thead><tbody>' +
      row('Operating profit', fm(T.ebit), fm(N.ebit), sfm(N.ebit - T.ebit), gcls(N.ebit - T.ebit), 'Revenue times margin. The model has no depreciation, so this is not EBITDA.') +
      row('Margin', pct(T.margin, 1), pct(N.margin, 1), (dm > 0.05 ? '+' : '') + dm.toFixed(1) + ' pts', gcls(dm / 100)) +
      row('Revenue', fm(T.rev), fm(N.rev), sfm(N.rev - T.rev), gcls(N.rev - T.rev)) +
      row('Debt', fm(T.debt), fm(N.debt), sfm(N.debt - T.debt), gcls(T.debt - N.debt)) +
      row('Cash', fm(T.cash), fm(N.cash), sfm(N.cash - T.cash), gcls(N.cash - T.cash)) +
      row('Net debt / operating profit', lev(T.lev), lev(N.lev), dl == null ? '' : (dl > 0.05 ? '+' : '') + dl.toFixed(1) + 'x', dl == null ? 'dim' : gcls(-dl), 'Debt minus cash, over operating profit. Lower is safer.') +
      row('Value of your stake', fm(T.value), fm(N.value), sfm(N.value - T.value), gcls(N.value - T.value)) + '</tbody></table>';
  }
  function attribTable(sc) {
    const P = sc.parts, row = (label, v) => '<tr><td>' + label + '</td><td class="r ' + gcls(v) + '">' + sfm(v) + '</td></tr>';
    const taken = ['takeover', 'duel', 'board', 'tender'].includes(sc.how);
    const tip = sc.full ? 'Read down from the cash you paid. The deal costs you on day one; then profit, the multiple and debt move your stake. Total equals the holding\'s return.' : 'Profit, the multiple the market pays and net debt move your stake; dividends are cash paid to you.';
    return '<table class="sctable attr"><thead><tr><th>Where the return came from ' + info(tip + (sc.clean ? '' : ' Operating profit was zero or negative at one end, so profit growth and the multiple cannot be told apart.'), 'the return split') + '</th><th class="r">' + (sc.full ? 'From cash paid' : 'Since tracking') + '</th></tr></thead><tbody>' +
      (sc.full ? row(taken ? 'Day-one cost of the deal: premium and deal debt' : 'Result before this baseline', P.dayOne) : '') +
      row('Profit growth', P.profit) + row('Multiple the market pays', P.multiple) + row('Change in net debt', P.netDebt) + row('Dividends since control', P.dividends) + row('Other', P.other) +
      '<tr class="tot"><td>Total return</td><td class="r ' + gcls(sc.total) + '"><b>' + sfm(sc.total) + '</b> <span class="dim">(' + (sc.totalPct > 0.0005 ? '+' : '') + pct(fin(sc.totalPct) ? sc.totalPct : 0, 1) + ')</span></td></tr></tbody></table>';
  }
  function ovEmpire() {
    const mine = G.cos.filter(c => E.controlled(G, c));
    if (!mine.length) return '<h2>Empire</h2><p class="dim">You control nothing yet. Win a board or a duel and the company shows up here.</p>';
    const open = mine.find(c => c.tk === ui.emp) || mine[0];
    return '<h2>Empire</h2>' + mine.map(c => {
      const sc = D.scorecard(G, c.tk), v = G.desk.vows.filter(w => w.tk === c.tk && w.until > G.t);
      if (c !== open) {
        const rp = E.positionReport(G, c.tk);
        return '<button class="emprow" data-act="emp" data-tk="' + esc(c.tk) + '" aria-expanded="false"><b>' + esc(c.name) + '</b><span class="dim">' + pct(E.stake(G, c)) + ' stake</span><span class="grow"></span>' + (rp ? sgain(rp.total, rp.totalPct) : '') + '<span class="chev">&#9656;</span></button>';
      }
      const x = E.metrics(G, c), lr = G.desk.lastReview[c.tk];
      const head = '<div class="emphead"><h3>' + esc(c.name) + ' <span class="dim">' + esc(c.tk) + ' &middot; ' + esc(E.SEC[c.sec] ? E.SEC[c.sec].name : '') + ' &middot; ' + pct(x.stake) + ' stake</span></h3></div>';
      if (!sc) return '<div class="empire">' + head + '<p class="dim">No baseline recorded for this company yet.</p></div>';
      const dProfit = sc.then.ebit > 1e-6 ? sc.now.ebit / sc.then.ebit - 1 : null;
      const three = '<div class="three"><div><span>Your return</span><b class="' + gcls(sc.total) + '">' + sfm(sc.total) + ' (' + (sc.totalPct > 0.0005 ? '+' : '') + pct(fin(sc.totalPct) ? sc.totalPct : 0, 0) + ')</b></div>' +
        '<div><span>Operating profit</span><b>' + fm(sc.then.ebit) + ' &rarr; ' + fm(sc.now.ebit) + '</b>' + (dProfit == null ? '' : '<i class="' + gcls(dProfit) + '">' + (dProfit > 0 ? '+' : '') + Math.round(dProfit * 100) + '%</i>') + '</div>' +
        '<div><span>Net debt / profit</span><b>' + (sc.then.lev == null ? 'n/a' : sc.then.lev.toFixed(1) + 'x') + ' &rarr; ' + (sc.now.lev == null ? 'n/a' : sc.now.lev.toFixed(1) + 'x') + '</b></div></div>';
      const more = ui.empFull ? '<div class="scorecard"><div class="scl">' + scoreTable(sc) + '</div><div class="scr">' + attribTable(sc) + '</div></div><p class="dim sub">' + esc(trackLine(sc)) + ' Next review in ' + months(Math.max(1, D.T.REVIEW_EVERY - (G.t - (lr == null ? G.t : lr)))) + '.</p>' : '';
      return '<div class="empire">' + head + '<p class="verdict">' + esc(sc.verdict) + '</p>' + three + (v.length ? '<div class="vows">Your word: ' + v.map(w => esc(w.kind) + ' until ' + when(w.until)).join(', ') + '</div>' : '') +
        '<button class="mini" data-act="empfull" aria-expanded="' + (ui.empFull ? 'true' : 'false') + '">' + (ui.empFull ? 'Hide the detail' : 'Show the detail') + '</button>' + more + '</div>';
    }).join('');
  }
  // one holding in full, or (no ticker) every holding in a table
  function ovHolding() {
    const r = ui.hold ? E.positionReport(G, ui.hold) : null;
    if (!r) {
      const rows = D.holdingRows(G);
      if (!rows.length) return '<h2>Holdings</h2><p class="dim">You hold nothing yet.</p>';
      const body = rows.map(r => '<tr tabindex="0" data-act="holding" data-tk="' + esc(r.tk) + '"><td><b>' + esc(r.tk) + '</b></td><td>' + (r.controlled ? '<span class="ctl">control</span>' : '') + '</td><td class="r">' + pct(r.stake, 1) + '</td><td class="r">' + px2(r.avg) + '</td><td class="r">' + px2(r.price) + '</td><td class="r">' + fm(r.value) + '</td><td class="r">' + fm(r.cost) + '</td><td class="r"><span class="' + gcls(r.gain) + '">' + sfm(r.gain) + '</span></td><td class="r"><span class="' + gcls(r.gain) + '">' + (r.gainPct > 0.0005 ? '+' : '') + pct(fin(r.gainPct) ? r.gainPct : 0, 1) + '</span></td><td class="r">' + fm(r.div) + '</td></tr>').join('');
      return '<h2>Holdings</h2><div class="tablewrap"><table><thead><tr><th>Ticker</th><th></th><th class="r">Stake</th><th class="r">Avg paid</th><th class="r">Price now</th><th class="r">Value</th><th class="r">Cost</th><th class="r">Gain / loss</th><th class="r">Gain %</th><th class="r">Dividends</th></tr></thead><tbody>' + body + '</tbody></table></div>';
    }
    const line = (k, v, note) => '<tr><td>' + k + (note ? ' ' + info(note, k) : '') + '</td><td class="r"><b>' + v + '</b></td></tr>';
    const cashIn = r.dealDebt > 0 ? line('Your cash in', fm(r.cost)) + line('Deal debt on the company', fm(r.dealDebt), 'Loaded on the company when you took it. The company owes it, not you, so it is not in your cost or average price.') : line('Total cost', fm(r.cost), 'What you paid for the shares you hold now, fees included.');
    return '<h2>' + esc(r.name) + ' <span class="dim">' + esc(r.tk) + '</span>' + (r.controlled ? ' <span class="ctl">control</span>' : '') + '</h2><button class="mini" data-act="holdings">&larr; All holdings</button>' +
      '<table class="sctable hold-detail"><tbody>' + (r.offer ? line('Offer pending', 'pays in ' + months(nn(r.offer.months)), r.offer.rival + ' offers ' + px2(r.offer.px) + ' a share. It pays in full, or the bid collapses (' + Math.round(nn(r.offer.p) * 100) + '% risk) and you keep the shares.') : '') + line('Stake', pct(r.stake, 1)) + line('Shares', E.fmtSh(r.sh)) + cashIn + line('Average price paid', px2(r.avg)) + line('Price now', px2(r.price)) + line('Value now', fm(r.value)) +
      line('Unrealised gain', '<span class="' + gcls(r.gain) + '">' + sfm(r.gain) + ' (' + (r.gainPct > 0.0005 ? '+' : '') + pct(fin(r.gainPct) ? r.gainPct : 0, 1) + ')</span>') +
      line('Dividends received', fm(r.div)) +
      (r.real !== 0 || r.invested > r.cost ? line('Gain on shares already sold', '<span class="' + gcls(r.real) + '">' + sfm(r.real) + '</span>') : '') +
      line('Total return including dividends', '<span class="' + gcls(r.total) + '">' + sfm(r.total) + ' (' + (r.totalPct > 0.0005 ? '+' : '') + pct(fin(r.totalPct) ? r.totalPct : 0, 1) + ')</span>', 'Unrealised gain + gain on shares sold + dividends, against everything you put in.') + '</tbody></table>' +
      (r.since != null ? '<p class="dim">Tracking since ' + when(r.since) + ': dividends and sales before that were not recorded in this save.</p>' : '') +
      (r.controlled ? '<p><button data-act="overlay" data-o="empire">Scorecard in Empire <kbd>Y</kbd></button></p>' : '');
  }
  function ovLedger() {
    const d = G.desk, st = d.stats;
    const br = D.BROKERS.map(b => { const r = d.brokers[b.id], n = nn(r.right) + nn(r.half) + nn(r.wrong); return '<tr><td><b>' + esc(b.name) + '</b><br><span class="dim">' + esc(b.firm) + '</span></td><td class="r">' + nn(r.right) + '</td><td class="r">' + nn(r.half) + '</td><td class="r">' + nn(r.wrong) + '</td><td class="r">' + nn(r.follows) + '</td><td>' + (n < 2 ? '<span class="dim">too early to say</span>' : nn(r.right) / n >= 0.6 ? '<b class="up">dependable</b>' : nn(r.wrong) / n >= 0.4 ? '<b class="down">unreliable</b>' : 'mixed') + '</td></tr>'; }).join('');
    const rv = D.RIVALS.map(n => { const r = d.rivals[n]; return '<tr><td><b>' + esc(n) + '</b><br><span class="dim">' + esc(D.RIVAL[n].tag) + '</span></td><td class="r">' + r.met + '</td><td class="r">' + r.beaten + '</td><td class="r">' + r.lost + '</td><td>' + (r.wary > 0 ? 'wary of your bluffs (' + r.wary + ')' : '') + '</td></tr>'; }).join('');
    const trustRows = D.BROKERS.map(b => { const r = d.brokers[b.id], n = nn(r.right) + nn(r.half) + nn(r.wrong); return '<div class="trow"><span>' + esc(b.short) + '</span><span class="tbar">' + (n ? '<i class="r" style="flex:' + nn(r.right) + '"></i><i class="h" style="flex:' + nn(r.half) + '"></i><i class="w" style="flex:' + nn(r.wrong) + '"></i>' : '<i class="n" style="flex:1"></i>') + '</span><span class="dim">' + (n ? nn(r.right) + '/' + n : '?') + '</span></div>'; }).join('');
    const logRows = d.log.slice(-7).reverse().map(l => '<li class="' + l.k + '">' + esc(l.text) + '</li>').join('');
    const phoneSide = '<div class="phone-side"><h3>Trust ledger</h3>' + trustRows + '<h3>Desk log</h3><ul class="log">' + logRows + '</ul><div class="sidebtns"><button data-act="bankcall">Call the bank</button></div></div>';
    return '<h2>Ledger</h2><canvas id="chart" class="chart"></canvas><h3>Brokers</h3><div class="tablewrap"><table><thead><tr><th>Source</th><th>Right</th><th>Half</th><th>Wrong</th><th>Followed</th><th>Verdict</th></tr></thead><tbody>' + br + '</tbody></table></div>' +
      '<h3>Rivals</h3><div class="tablewrap"><table><thead><tr><th>Raider</th><th>Met</th><th>Beaten</th><th>Lost to</th><th>Notes</th></tr></thead><tbody>' + rv + '</tbody></table></div>' +
      '<h3>The cast</h3><div class="tablewrap"><table><thead><tr><th>Person</th><th>Role</th><th>Feeling</th></tr></thead><tbody>' + D.Story.relations(G).map(r => '<tr><td><b>' + esc(r.name) + '</b></td><td class="dim">' + esc(r.role) + '</td><td>' + esc(r.mood) + ' (' + (nn(r.rel) > 0 ? '+' : '') + nn(r.rel) + ')</td></tr>').join('') + '</tbody></table></div>' +
      '<h3>Scorecard</h3><div class="facts big"><span>Duels <b>' + esc(st.duelsWon) + '</b>/' + (st.duelsWon + esc(st.duelsLost)) + '</span><span>Boards <b>' + esc(st.meetWon) + '</b>/' + (st.meetWon + esc(st.meetLost)) + '</span><span>Bank deals <b>' + esc(st.bankDeals) + '</b></span><span>Margin calls <b>' + esc(G.stats.marginCalls) + '</b></span><span>Words kept <b>' + esc(st.vowsKept || 0) + '</b>, broken <b>' + esc(st.vowsBroken) + '</b></span><span>Reputation <b>' + Math.round(G.rep) + '</b></span><span>Cards lapsed <b>' + esc(st.expired) + '</b></span></div>' + phoneSide;
  }
  function ovMenu() {
    return '<h2>Menu</h2><div class="menu"><button data-act="restart">New game</button><button class="phone-only" data-act="bankcall">Call the bank</button><button data-act="download">Download save file</button><label class="filebtn">Load save file<input type="file" id="loadfile" accept=".json"></label></div>' + (ui.copySave ? '<textarea class="copybox" readonly aria-label="Save data">' + esc(JSON.stringify(G)) + '</textarea>' : '') +
      '<h3>Keys</h3><p class="keys"><kbd>Space</kbd> let time run / continue &nbsp; <kbd>1</kbd>-<kbd>9</kbd> choose &nbsp; <kbd>J</kbd><kbd>K</kbd> move through the inbox &nbsp; <kbd>M</kbd> market &nbsp; <kbd>Y</kbd> empire &nbsp; <kbd>L</kbd> ledger &nbsp; <kbd>H</kbd> holdings &nbsp; <kbd>Esc</kbd> close.<br>Duel: <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> raise, <kbd>F</kbd> last and best, <kbd>B</kbd> bluff, <kbd>P</kbd> probe, <kbd>W</kbd> walk, <kbd>D</kbd> debt. Meeting: <kbd>1</kbd>-<kbd>5</kbd> director, <kbd>L</kbd> listen, <kbd>P J N G S C T R</kbd> arguments, <kbd>V</kbd> vote, <kbd>X</kbd> leave.</p><p class="dim">Seed ' + esc(G.seed) + '. The game saves after every move.</p>';
  }
  function drawLine(canvas, sets) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    canvas.width = w * dpr; canvas.height = h * dpr; const g = canvas.getContext('2d'); g.scale(dpr, dpr);
    let lo = Infinity, hi = -Infinity, n = 0; sets.forEach(s => { s.data.forEach(v => { if (v < lo) lo = v; if (v > hi) hi = v; }); n = Math.max(n, s.data.length); });
    if (n < 2) return;
    const f = v => Math.log(Math.max(v, 0.01)), a = f(lo), b = f(hi) === a ? a + 1 : f(hi);
    g.strokeStyle = '#2d3744'; g.beginPath(); g.moveTo(0, h - 0.5); g.lineTo(w, h - 0.5); g.stroke();
    sets.forEach(s => { g.strokeStyle = s.color; g.lineWidth = 2; g.beginPath(); s.data.forEach((v, i) => { const x = i / (n - 1) * (w - 2) + 1, y = h - 4 - (f(v) - a) / (b - a) * (h - 22); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); });
    g.fillStyle = '#9aa7b6'; g.font = '11px ui-monospace, Menlo, monospace'; g.fillText(fm(hi), 4, 12); g.fillText(fm(lo), 4, h - 8);
  }

  // ---------- render ----------
  function render() {
    closeTipSafe(); renderTop(); renderGoal(); renderInbox(); renderStage(); renderSide(); renderOverlay(); renderBottomNav();
    const ec = $('endchart'); if (ec) requestAnimationFrame(() => drawLine(ec, [{ data: G.navHist, color: '#f2b84b', log: true }]));
    document.body.dataset.mode = D.isOver(G) ? 'over' : G.desk.mode;
    scheduleAuto();
  }
  function scheduleAuto() {
    clearTimeout(ui.auto); ui.auto = null;
    const d = G.desk;
    if (D.isOver(G) || ui.overlay || d.mode !== 'desk' || d.inbox.length) return;
    ui.auto = setTimeout(() => { ui.auto = null; if (!ui.overlay && G.desk.mode === 'desk' && !G.desk.inbox.length && !D.isOver(G)) move({ t: 'advance' }, true); }, AUTO_MS);
  }

  // ---------- events ----------
  const closeTipSafe = () => { try { closeTip(); } catch (e) { /* the panel is not built yet on the first draw */ } };
  // ---------- the i panel: one shared element, placed so it never covers what it explains and never leaves the screen ----------
  let tipFor = null, tipPinned = false;
  function closeTip() { const t = $('tip'); if (tipFor) tipFor.removeAttribute('aria-describedby'); tipFor = null; tipPinned = false; if (t) t.hidden = true; }
  // show the panel for an anchor (an i, or a card that explains itself); ref is the element the panel must not cover
  function showTip(anchor, text, ref) {
    const t = $('tip'); if (!t || !text) return;
    if (tipFor && tipFor !== anchor) tipFor.removeAttribute('aria-describedby');
    t.textContent = text; t.hidden = false; tipFor = anchor; anchor.setAttribute('aria-describedby', 'tip');
    const vw = window.innerWidth, vh = window.innerHeight, nav = $('bottomnav'), navH = nav && nav.offsetHeight ? nav.offsetHeight : 0, maxY = vh - navH - 8;
    const r = (ref || anchor.closest('.cw') || anchor.parentElement || anchor).getBoundingClientRect(), b = anchor.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    let top = r.bottom + 6; if (top + h > maxY) top = r.top - h - 6; if (top < 8) top = Math.max(8, Math.min(maxY - h, b.bottom + 6));
    t.style.left = Math.max(8, Math.min(vw - w - 8, b.left - 12)) + 'px'; t.style.top = Math.max(8, Math.min(maxY - h, top)) + 'px';
  }
  const openTip = btn => showTip(btn, btn.dataset.tip, null);
  // a card or move that explains itself: the panel follows the one you hover or focus
  const cardOf = ev => ev.target.closest && ev.target.closest('[data-info]');
  document.addEventListener('mouseover', ev => { const a = cardOf(ev); if (a && !tipPinned) showTip(a, a.dataset.info, a); });
  document.addEventListener('mouseout', ev => { const a = cardOf(ev); if (a && !tipPinned && document.activeElement !== a) closeTip(); });
  document.addEventListener('focusin', ev => { const a = cardOf(ev); if (a) showTip(a, a.dataset.info, a); });
  document.addEventListener('focusout', ev => { const a = cardOf(ev); if (a) closeTip(); });
  document.addEventListener('mouseover', ev => { const b = ev.target.closest && ev.target.closest('.i'); if (b && !tipPinned) openTip(b); });
  document.addEventListener('mouseout', ev => { const b = ev.target.closest && ev.target.closest('.i'); if (b && !tipPinned && document.activeElement !== b) closeTip(); });
  document.addEventListener('focusin', ev => { const b = ev.target.closest && ev.target.closest('.i'); if (b) openTip(b); });
  document.addEventListener('focusout', ev => { const b = ev.target.closest && ev.target.closest('.i'); if (b && !tipPinned) closeTip(); });
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('.i');
    if (b) { ev.preventDefault(); ev.stopPropagation(); if (tipFor === b && tipPinned) closeTip(); else { openTip(b); tipPinned = true; } return; }   // tap: open and stay until the next tap, Escape or blur
    if (tipFor) { const wasPinned = tipPinned; closeTip(); if (wasPinned) { ev.preventDefault(); ev.stopPropagation(); } }
  }, true);
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]'); if (!el || el.getAttribute('aria-disabled') === 'true') { if (el && el.getAttribute('aria-disabled') === 'true' && el.title) toast(el.title, 'err'); return; }
    const a = el.dataset.act;
    // a click that waited out the input lock may now point at a card that was answered a moment ago (a double click): drop it, never show an error for it
    const ds = Object.assign({}, el.dataset);
    buffered(() => { if (staleClick(a, ds)) return; act(a, ds); });
  });
  // true when a queued click can no longer do anything: its card is answered, or the scene it belonged to has ended
  function staleClick(a, ds) {
    const d = G.desk;
    if (a === 'card') return d.mode !== 'desk' || !d.inbox.some(c => c.id === +ds.id);
    if (a === 'close') return d.mode !== 'sceneEnd';
    if (a === 'duel') return d.mode !== 'duel';
    if (a === 'meet' && ds.a === 'prem') return d.mode !== 'meeting' || !d.scene || d.scene.stage !== 'setPrice';   // the price was already chosen
    if (a === 'meet' || a === 'dir' || a === 'listen' || a === 'arg') return d.mode !== 'meeting';
    if (a === 'bank') return d.mode !== 'bank';
    return false;
  }
  function act(a, ds) {
    const sc = G.desk.scene;
    switch (a) {
      case 'sel': ui.sel = +ds.id; ui.inboxOpen = false; render(); break;
      case 'toggleinbox': ui.inboxOpen = !ui.inboxOpen; renderInbox(); break;
      case 'nav': ui.copySave = false; if (ds.to === 'desk') ui.overlay = null; else if (ds.to === 'holding') { ui.hold = null; ui.overlay = 'holding'; } else ui.overlay = ds.to; render(); break;
      case 'advance': move({ t: 'advance' }); break;
      case 'card': move({ t: 'card', id: +ds.id, o: ds.o }); break;
      case 'duel': {
        const map = { r3: { a: 'raise', pct: 0.03 }, r6: { a: 'raise', pct: 0.06 }, r10: { a: 'raise', pct: 0.1 }, final: { a: 'final' }, bluff: { a: 'bluff' }, probe: { a: 'probe' }, walk: { a: 'walk' }, debt: { a: 'debt', v: ds.v }, pay: { a: 'pay', v: ds.v } };
        move(Object.assign({ t: 'duel' }, map[ds.a])); break;
      }
      case 'meet': move({ t: 'meet', a: ds.a, v: ds.v != null && ds.v !== '' && !isNaN(+ds.v) ? +ds.v : ds.v }); break;
      case 'dir': ui.dir = +ds.i; render(); break;
      case 'listen': if (ui.dir == null) { toast('Pick a director first.', 'err'); break; } move({ t: 'meet', a: 'listen', dir: ui.dir }); break;
      case 'arg': if (ds.k === 'price') move({ t: 'meet', a: 'argue', dir: 0, arg: 'price' }); else if (ui.dir == null) toast('Pick a director first.', 'err'); else move({ t: 'meet', a: 'argue', dir: ui.dir, arg: ds.k }); break;
      case 'bank': move({ t: 'bank', a: ds.a }); break;
      case 'bankcall': { ui.overlay = null; const r = move({ t: 'bank' }); if (!r || !r.ok) render(); break; }
      case 'close': move({ t: 'close' }); break;
      case 'overlay': ui.copySave = false; ui.overlay = ds.o || null; render(); break;
      case 'emp': ui.emp = ds.tk; ui.empFull = false; renderOverlay(); break;
      case 'empfull': ui.empFull = !ui.empFull; renderOverlay(); break;
      case 'holding': ui.hold = ds.tk; ui.overlay = 'holding'; render(); break;
      case 'holdings': ui.hold = null; ui.overlay = 'holding'; render(); break;
      case 'sort': ui.sort = ds.k; renderOverlay(); break;
      case 'pick': ui.pick = ds.tk; renderOverlay(); break;
      case 'buy': { const r = move({ t: 'buy', tk: ui.pick, amt: G.cash * +ds.f }); break; }
      case 'sell': move({ t: 'sell', tk: ui.pick, frac: +ds.f }); break;
      case 'approach': { ui.overlay = null; const r = move({ t: 'approach', tk: ui.pick }); if (!r || !r.ok) { ui.overlay = 'market'; render(); } break; }
      case 'restart': if (D.isOver(G) || confirm('Start a new game? The current one is lost.')) { newGame(); } break;
      case 'download': {
        const text = JSON.stringify(G);
        const b = new Blob([text], { type: 'application/json' });
        if (window.navigator && window.navigator.standalone && typeof File !== 'undefined' && navigator.canShare) {
          try {
            const f = new File([b], 'dealtable-save.json', { type: 'application/json' });
            if (navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: 'The Deal Table save' }).catch(() => { ui.copySave = true; renderOverlay(); }); break; }
          } catch (e) { /* fall through to download */ }
        }
        try {
          const u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'dealtable-save.json'; l.click(); URL.revokeObjectURL(u);
        } catch (e) { ui.copySave = true; renderOverlay(); }
        break;
      }
    }
  }
  document.addEventListener('input', ev => { if (ev.target.id === 'mq') { ui.q = ev.target.value; const p = ev.target.selectionStart; renderOverlay(); const n = $('mq'); if (n) { n.focus(); n.setSelectionRange(p, p); } } });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'msec') { ui.sector = ev.target.value; renderOverlay(); }
    if (ev.target.id === 'loadfile' && ev.target.files[0]) {
      const file = ev.target.files[0], refuse = why => toast('That save was not loaded: ' + why + '. Your current game is untouched.', 'err');
      if (file.size > D.SAVE.MAX_CHARS) { refuse('the file is too large'); ev.target.value = ''; return; }
      const fr = new FileReader();
      fr.onload = () => { let obj; try { obj = JSON.parse(fr.result); } catch (e) { refuse('it is not a readable save file'); return; } const why = adopt(obj); if (why) refuse(why); else toast('Save loaded.', 'ok'); };
      fr.onerror = () => refuse('the file could not be read');
      fr.readAsText(file); ev.target.value = '';
    }
  });
  document.addEventListener('keydown', ev => {
    if (!G || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const tag = ev.target.tagName; if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { if (ev.key === 'Escape') ev.target.blur(); return; }
    const k = ev.key, K = k.length === 1 ? k.toUpperCase() : k, d = G.desk;
    if (k === 'Escape') { if (tipFor) { closeTip(); return; } if (ui.overlay) { ui.overlay = null; render(); } return; }
    if ((k === 'Enter' || k === ' ') && ev.target.matches && ev.target.matches('tr[data-act]')) { ev.preventDefault(); ev.target.click(); return; }
    if ((k === 'Enter' || k === ' ') && ev.target.closest && ev.target.closest('[data-act=holding], [data-act=holdings]')) return;   // a focused holding row opens, it does not advance time
    if (ui.overlay) return;
    const key = () => { ev.preventDefault(); };
    if (D.isOver(G)) { if (k === 'Enter') { key(); act('restart', {}); } return; }
    if (K === 'M') { ui.overlay = 'market'; render(); return; } if (K === 'Y') { ui.overlay = 'empire'; render(); return; } if (K === 'H') { ui.hold = null; ui.overlay = 'holding'; render(); return; } if (K === 'L' && d.mode === 'desk') { ui.overlay = 'ledger'; render(); return; }
    buffered(() => {
      if (D.isOver(G)) return;   // a key that waited out the input lock and the campaign ended meanwhile
      if (d.mode === 'sceneEnd') { if (k === ' ' || k === 'Enter') { key(); move({ t: 'close' }); } return; }
      if (d.mode === 'duel') {
        const m = { '1': 'r3', '2': 'r6', '3': 'r10', F: 'final', B: 'bluff', P: 'probe', W: 'walk' }[K]; if (m) { key(); act('duel', { a: m }); }
        if (K === 'D') { key(); const sc = d.scene; act('duel', { a: 'debt', v: sc.debtMode === 'max' ? 'half' : sc.debtMode === 'half' ? 'none' : 'max' }); } return;
      }
      if (d.mode === 'meeting') {
        const sc = d.scene;
        if (sc.stage === 'setPrice') { const i = +k; if (i >= 1 && i <= D.T.MEET_PREM.length) { key(); move({ t: 'meet', a: 'prem', v: D.T.MEET_PREM[i - 1] }); } else if (K === 'X') move({ t: 'meet', a: 'leave' }); return; }
        if (/^[1-5]$/.test(k)) { key(); ui.dir = +k - 1; render(); return; }
        const ak = { P: 'price', J: 'jobs', N: 'name', G: 'growth', S: 'safety', C: 'cash', T: 'threat', R: 'record' }[K];
        if (K === 'L') { key(); act('listen', {}); } else if (K === 'V') { key(); move({ t: 'meet', a: 'vote' }); } else if (K === 'X') { key(); move({ t: 'meet', a: 'leave' }); } else if (ak) { key(); act('arg', { k: ak }); } return;
      }
      if (d.mode === 'bank') {
        const m = { '1': 'rate', '2': 'more', '3': 'loose', '4': 'tighten', A: 'accept', H: 'half', W: 'walk' }[K]; if (m) { key(); move({ t: 'bank', a: m }); } return;
      }
      // desk
      if (k === ' ' || k === 'Enter') { key(); const c = d.inbox.length ? null : 1; move({ t: 'advance' }); return; }
      if (K === 'J' || k === 'ArrowDown') { key(); cycle(1); return; } if (K === 'K' || k === 'ArrowUp') { key(); cycle(-1); return; }
      if (/^[1-9]$/.test(k)) { const c = currentCard(); if (c && c.opts[+k - 1]) { key(); move({ t: 'card', id: c.id, o: c.opts[+k - 1][0] }); } }
    });
  });
  function cycle(dir) { const d = G.desk; if (!d.inbox.length) return; const cur = currentCard(), i = d.inbox.indexOf(cur); ui.sel = d.inbox[(i + dir + d.inbox.length) % d.inbox.length].id; render(); }

  // ---------- boot ----------
  window.addEventListener('error', e => { console.error('Unhandled error:', e.message); });
  { // a stored game that cannot be loaded is thrown away, never allowed to lock the game out
    const stored = load(); let why = stored && stored.why;
    if (stored && stored.s) { why = adopt(stored.s); }
    if (!stored || why) { G = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage may be blocked */ } newGame(); if (why) toast('Your saved game could not be loaded (' + why + '). A new game has started.', 'err'); }
  }

  // ---------- offline service worker (http/https only; silent on file://) ----------
  (function initSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    let refreshing = false;
    function showUpdate(worker) {
      const bar = $('updatebar'); if (!bar || !worker) return;
      bar.hidden = false;
      bar.innerHTML = '<span>New version ready.</span><button type="button" class="upbtn" id="sw-update">Update</button><button type="button" class="upx" id="sw-dismiss" aria-label="Dismiss">&times;</button>';
      const up = $('sw-update'), dx = $('sw-dismiss');
      if (up) up.addEventListener('click', () => { up.disabled = true; worker.postMessage({ type: 'SKIP_WAITING' }); });
      if (dx) dx.addEventListener('click', () => { bar.hidden = true; });
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(reg => {
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
        });
      });
    }).catch(() => { /* keep quiet if registration is unavailable */ });
  })();
  window.__dealtable = { get state() { return G; }, newGame: newGame, move: move };
})();
