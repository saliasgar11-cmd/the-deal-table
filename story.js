/* The Deal Table: story layer. Cast, chapters, memory, scenes that arrive as inbox cards, endings.
   Pure: state in, state out, no DOM. Runs in node and the browser. desk.js hands this file its helpers (H) and calls the hooks below.
   Scenes are cards { kind:'story'|'chapter', sid, who, opts, greed, def }. A scene option can start a set piece (duel, meeting, bank talks).
   greed is 0 safe, 1 bold, 2 greedy. Only the test bots read it. */
(function (root) {
  'use strict';
  function factory(H) {
    const E = H.E, clamp = E.clamp, r2 = E.r2, money = H.money, D = s => s.desk;
    const V = (typeof require !== 'undefined' && typeof module !== 'undefined') ? (require('./voices.js'), require('./lines.js')) : root.DealVoices;

    // ---------- tuning ----------
    const CH_MONTHS = 24, CH_COUNT = 5, CRUNCH_AT = 48, STORY_GAP = 3, STORY_CHANCE = 0.6, MARRICK_UNTIL = 72;
    const DRY_SPELL_CAP = 6, SEVERE_COOLDOWN = 4, PITY_OPEN_CAP = 8;
    const MACRO_TYPES = ['crunch', 'rate_spike', 'sector_bust', 'liquidity_freeze'];
    const BUST_SECTORS = ['IND', 'IND', 'TEC', 'PRP', 'CON', 'ENR'];
    const SEC_NAMES = { TEC: 'Technology', BNK: 'Banking', ENR: 'Energy', IND: 'Industrials', CON: 'Consumer', HLT: 'Healthcare', PRP: 'Property', UTL: 'Utilities' };

    const ARCS = {
      kest_club:     { id: 'kest_club',     track: 'rival',     era: 'early', beats: ['kest-lunch', 'kest-favour', 'kest-last'] },
      kest_raid:     { id: 'kest_raid',     track: 'rival',     era: 'mid',   beats: ['kest-raid-1', 'kest-raid-2'] },
      hale_quant:    { id: 'hale_quant',    track: 'rival',     era: 'mid',   beats: ['hale-offer', 'hale-quant-2', 'hale-last'] },
      hale_accum:    { id: 'hale_accum',    track: 'rival',     era: 'early', beats: ['hale-accum-1', 'hale-accum-2'] },
      lind_rollup:   { id: 'lind_rollup',   track: 'rival',     era: 'early', beats: ['lind-roll', 'lind-fall', 'lind-after'] },
      lind_split:    { id: 'lind_split',    track: 'rival',     era: 'mid',   beats: ['lind-split-1', 'lind-split-2'] },
      marrick_path:  { id: 'marrick_path',  track: 'character', era: 'mid',   beats: ['marrick-changed', 'marrick-back'] },
      quist_line:    { id: 'quist_line',    track: 'character', era: 'early', beats: ['quist-review', 'quist-terms'] },
      farrow_press:  { id: 'farrow_press',  track: 'press_reg', era: 'early', beats: ['farrow-interview', 'farrow-layoffs', 'farrow-tip'] },
      abara_watch:   { id: 'abara_watch',   track: 'press_reg', era: 'early', beats: ['abara-review'] },
      brannock_mill: { id: 'brannock_mill', track: 'character', era: 'early', beats: ['brannock-1', 'brannock-crash', 'bran-kept', 'bran-broke'] },
      macro_storm:   { id: 'macro_storm',   track: 'macro',     era: 'mid',   beats: ['macro-warn', 'macro-hit'] },
    };
    const ARC_BEAT_OWNER = {};
    Object.keys(ARCS).forEach(aid => { ARCS[aid].beats.forEach(b => { ARC_BEAT_OWNER[b] = aid; }); });
    const HEAT_INQUIRY = 30, HEAT_HEARING = 70, HEAT_DECAY = 0.3, HEAT_TAKEOVER = 5, HEAT_SECTOR = 0.2, INQUIRY_GAP = 10;
    const REL_MIN = -6, REL_MAX = 6;

    const CAST = {
      marrick: { name: 'Odile Marrick', role: 'Your mentor' },
      quist: { name: 'Teodor Quist', role: 'Banker, Aldane Bank' },
      kest: { name: 'Aurelio Kest', role: 'Rival raider' },
      hale: { name: 'Verity Hale-Okoro', role: 'Rival, Hale Quant' },
      lind: { name: 'The Lindqvist Brothers', role: 'Rival, leveraged' },
      farrow: { name: 'Nell Farrow', role: 'Journalist, The Ledger' },
      abara: { name: 'Ruth Abara', role: 'Competition Commissioner' },
      brannock: { name: 'Ines Brannock', role: 'Founder, Brannock Steelworks' },
    };
    const KEYS = Object.keys(CAST);
    const RIVKEY = { 'Aurelio Kest': 'kest', 'Verity Hale-Okoro': 'hale', 'the Lindqvist Brothers': 'lind' };
    const SHORT = { marrick: 'Marrick', quist: 'Quist', kest: 'Kest', hale: 'Hale-Okoro', lind: 'The Lindqvists', farrow: 'Farrow', abara: 'Abara', brannock: 'Brannock' };
    const CHAPTERS = [
      { title: 'Small Change', years: 'Years 1 and 2', blurb: 'Twenty million dollars and a lot to learn.' },
      { title: 'The Boom', years: 'Years 3 and 4', blurb: 'Money is cheap and everyone is a genius.' },
      { title: 'The Crunch', years: 'Years 5 and 6', blurb: 'The credit stops. Who is still standing?' },
      { title: 'The Hostile Years', years: 'Years 7 and 8', blurb: 'Kest wants what you have. The regulator is watching.' },
      { title: 'Last Deal', years: 'Years 9 and 10', blurb: 'The press has your name. One more deal, then what you leave behind.' },
    ];
    const GOAL_NAV = 150;

    // ---------- state ----------
    function init(s) {
      const d = D(s);
      d.rel = {}; KEYS.forEach(k => { d.rel[k] = 0; }); d.rel.marrick = 1;
      d.flags = {}; d.heat = 0; d.ch = 0; d.chNav = [E.nav(s)]; d.goals = []; d.decs = []; d.coached = {}; d.used = {}; d.opened = {}; d.closed = {};
      d.ev = []; d.said = {}; d.refd = {}; d.first = {};
      d.lastStory = -9; d.lastHeadline = -99; d.lastInq = -99; d.hearing = false; d.barred = 0; d.lastCalls = 0; d.ending = null;
      d.riv = { kest: 28, hale: 24, lind: 32 }; d.lindBust = false; d.kinds = {};
      d.mem = { cuts: 0, bluffs: 0, bluffsBy: { kest: 0, hale: 0, lind: 0 }, walks: 0, recaps: 0, leaks: 0, overpaid: 0, calls: 0, sold: { hale: 0, kest: 0 }, duelsVs: { kest: 0, hale: 0, lind: 0 } };
      d.stats.vowsKept = 0;
      d.arcs = draftArcs(s);
      d.macro = draftMacro(s);
      d.chMeta = buildInitialChMeta(d.macro, d.arcs);
      d.director = { tension: 0.15, phase: 'calm', lastDecisionT: 0, lastSevereT: -99, pityOpenT: 0 };
      d.mods = { bankTight: null, rivalAggro: null, heatDrift: null, sectorHit: null };
      d.sinks = { lastCompliance: -99, lastDefence: -99, totalPaid: 0 };
    }
    function draftArcs(s) {
      const rivalPool = ['kest_club', 'kest_raid', 'hale_quant', 'hale_accum', 'lind_rollup', 'lind_split'].slice();
      const charPool = ['brannock_mill', 'marrick_path', 'quist_line'].slice();
      const pressPool = ['farrow_press', 'abara_watch'].slice();
      const take = (arr, n) => {
        const out = [];
        for (let i = 0; i < n && arr.length; i++) {
          const idx = Math.floor(E.rnd(s) * arr.length);
          out.push(arr.splice(idx, 1)[0]);
        }
        return out;
      };
      const plan = ['macro_storm'].concat(take(rivalPool, 2), take(charPool, 2), take(pressPool, 1));
      return { plan: plan, active: {}, done: {} };
    }
    function draftMacro(s) {
      const primary = MACRO_TYPES[Math.floor(E.rnd(s) * MACRO_TYPES.length)];
      const primaryAt = 32 + Math.floor(E.rnd(s) * 43); // [32, 74]
      const others = MACRO_TYPES.filter(m => m !== primary);
      const hasSec = E.rnd(s) < 0.35;
      const secondary = hasSec ? others[Math.floor(E.rnd(s) * others.length)] : null;
      const secondaryAt = hasSec ? 76 + Math.floor(E.rnd(s) * 29) : null; // [76, 104]
      const sector = BUST_SECTORS[Math.floor(E.rnd(s) * BUST_SECTORS.length)];
      return { primary: primary, primaryAt: primaryAt, foreshadowed: false, triggered: false, triggeredAt: null, secondary: secondary, secondaryAt: secondaryAt, secondaryDone: false, sector: sector };
    }
    function buildInitialChMeta(macro, arcs) {
      const plan = (arcs && arcs.plan) || [];
      const ch1Title = plan.indexOf('lind_rollup') >= 0 ? 'The Roll-Up' : macro.primary === 'rate_spike' ? 'Easy Money' : 'The Boom';
      const ch2Map = {
        crunch: { title: 'The Crunch', blurb: 'The credit stops. Who is still standing?' },
        rate_spike: { title: 'The Rate Squeeze', blurb: 'Money turns dear and covenants bite.' },
        sector_bust: { title: 'Sector Contagion', blurb: 'One industry cracks and pulls the tape down.' },
        liquidity_freeze: { title: 'The Liquidity Wall', blurb: 'Refinancing stops. Cash names the price.' },
      };
      const c2 = ch2Map[macro.primary] || ch2Map.crunch;
      const ch3Title = plan.indexOf('abara_watch') >= 0 ? 'The Inquiry' : plan.indexOf('kest_raid') >= 0 ? 'The Rival War' : 'The Hostile Years';
      return [
        { title: 'Small Change', years: 'Years 1 and 2', blurb: CHAPTERS[0].blurb, goalKey: 'ch0_start' },
        { title: ch1Title, years: 'Years 3 and 4', blurb: CHAPTERS[1].blurb, goalKey: 'ch1_grow' },
        { title: c2.title, years: 'Years 5 and 6', blurb: c2.blurb, goalKey: 'ch2_survive' },
        { title: ch3Title, years: 'Years 7 and 8', blurb: CHAPTERS[3].blurb, goalKey: 'ch3_hold' },
        { title: 'Last Deal', years: 'Years 9 and 10', blurb: CHAPTERS[4].blurb, goalKey: 'ch4_finish' },
      ];
    }
    function chapterOf(s, ch) {
      const idx = clamp(ch == null ? D(s).ch : ch, 0, CH_COUNT - 1);
      const meta = s && s.desk && Array.isArray(s.desk.chMeta) && s.desk.chMeta[idx];
      return meta && meta.title ? meta : CHAPTERS[idx];
    }
    // Deterministic upgrade for pre-update v3 saves: NEVER calls E.rnd(s) so s.rs stays untouched.
    function upgrade(s) {
      if (!s || !s.desk) return s;
      const d = D(s), seed = (s.seed >>> 0) || 1;
      if (!d.arcs || typeof d.arcs !== 'object') {
        d.arcs = { plan: ['macro_storm', 'kest_club', 'lind_rollup', 'brannock_mill', 'marrick_path', 'farrow_press'], active: {}, done: {} };
      } else {
        if (!Array.isArray(d.arcs.plan)) d.arcs.plan = ['macro_storm', 'kest_club', 'brannock_mill', 'marrick_path', 'farrow_press'];
        if (!d.arcs.active || typeof d.arcs.active !== 'object') d.arcs.active = {};
        if (!d.arcs.done || typeof d.arcs.done !== 'object') d.arcs.done = {};
      }
      if (!d.macro || typeof d.macro !== 'object') {
        const already = !!d.crunched || s.t >= CRUNCH_AT;
        d.macro = {
          primary: MACRO_TYPES[seed % MACRO_TYPES.length],
          primaryAt: already ? Math.min(s.t, CRUNCH_AT) : 32 + (seed % 43),
          foreshadowed: already,
          triggered: already,
          triggeredAt: already ? Math.min(s.t, CRUNCH_AT) : null,
          secondary: null, secondaryAt: null, secondaryDone: false,
          sector: BUST_SECTORS[seed % BUST_SECTORS.length]
        };
      }
      if (!Array.isArray(d.chMeta) || d.chMeta.length !== CH_COUNT) {
        d.chMeta = CHAPTERS.map((c, i) => ({ title: c.title, years: c.years, blurb: c.blurb, goalKey: ['ch0_start', 'ch1_grow', 'ch2_survive', 'ch3_hold', 'ch4_finish'][i] }));
      }
      if (!d.director || typeof d.director !== 'object') {
        d.director = { tension: 0.2, phase: 'calm', lastDecisionT: s.t || 0, lastSevereT: -99, pityOpenT: s.t || 0 };
      }
      if (!d.mods || typeof d.mods !== 'object') {
        d.mods = { bankTight: null, rivalAggro: null, heatDrift: null, sectorHit: null };
      }
      if (!d.sinks || typeof d.sinks !== 'object') {
        d.sinks = { lastCompliance: -99, lastDefence: -99, totalPaid: 0 };
      }
      return s;
    }
    function setMod(s, key, val) {
      const d = D(s); if (!d.mods) d.mods = { bankTight: null, rivalAggro: null, heatDrift: null, sectorHit: null };
      d.mods[key] = val;
    }
    function getMod(s, key) {
      const m = s && s.desk && s.desk.mods && s.desk.mods[key];
      return (m && typeof m.until === 'number' && s.t < m.until) ? m : null;
    }
    function pruneMods(s) {
      const d = D(s); if (!d.mods) return;
      ['bankTight', 'rivalAggro', 'heatDrift', 'sectorHit'].forEach(k => {
        if (d.mods[k] && s.t >= d.mods[k].until) d.mods[k] = null;
      });
    }
    function noteDecision(s) {
      const d = D(s); if (d.director) d.director.lastDecisionT = s.t;
    }
    function noteSevere(s) {
      const d = D(s); if (d.director) d.director.lastSevereT = s.t;
    }
    function noteFairOpening(s) {
      const d = D(s); if (d.director) d.director.pityOpenT = s.t;
    }
    function needsDecision(s) {
      const dir = s && s.desk && s.desk.director;
      return !!dir && (s.t - dir.lastDecisionT >= DRY_SPELL_CAP);
    }
    function needsPityOpening(s) {
      const dir = s && s.desk && s.desk.director;
      return !!dir && (s.t - dir.pityOpenT >= PITY_OPEN_CAP);
    }
    const has = (s, k) => !!D(s).flags[k];
    const flag = (s, k, v) => { D(s).flags[k] = v === undefined ? true : v; };
    const rel = (s, w, dv) => { const r = D(s).rel; r[w] = clamp(r[w] + dv, REL_MIN, REL_MAX); };
    const heat = (s, dv) => { D(s).heat = clamp(D(s).heat + dv, 0, 130); };
    const rep = (s, dv) => { s.rep = clamp(s.rep + dv, 0, 100); };
    const nav = s => Math.max(E.nav(s), 1);
    const r3 = x => Math.round(x * 1000) / 1000;
    const sz = (s, frac, min) => Math.max(min || 0.2, frac * nav(s));
    const dec = (s, text, w) => { const d = D(s); d.decs.push({ t: s.t, text: text, w: w }); if (d.decs.length > 60) d.decs.shift(); };
    const chOf = t => Math.min(CH_COUNT - 1, Math.floor(t / CH_MONTHS));
    const mine = s => s.cos.filter(c => E.controlled(s, c)).sort((a, b) => E.mcap(b) - E.mcap(a));
    const pay = (s, x) => { const p = Math.max(0, Math.min(x, s.cash)); s.cash -= p; return p; };
    const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
    const moodWord = r => r >= 3 ? 'trusts you' : r >= 1 ? 'likes you' : r <= -3 ? 'is your enemy' : r <= -1 ? 'is wary of you' : 'is neutral';

    // ---------- coaching: Marrick, one line the first time, gone after year 6 ----------
    const COACH = {
      tip: 'Marrick: Her record shows below. Start small until you know whose word is good.',
      scan: 'Marrick: Pick a name. Five directors, three votes. Listen to each before you argue.',
      rival: 'Marrick: Watch the tell after every counter. Overpay and the win is a loss.',
      duel: 'Marrick: Walking away is free. Pride is not.',
      meeting: 'Marrick: Listen first. A wrong argument backfires, and a promise made here is a debt.',
      bank: 'Marrick: Every line on the sheet can be bargained. Not every line is worth it.',
      review: 'Marrick: Cut it, feed it or milk it. Every choice comes back in a few months.',
      margin: 'Marrick: When the bank writes, it has already decided.',
      tape: 'Marrick: Nobody rings a bell. Decide while you still have choices.',
    };
    function coach(s, kind) {
      const d = D(s); if (s.t >= MARRICK_UNTIL || d.coached[kind] || !COACH[kind]) return null;
      d.coached[kind] = 1; return COACH[kind];
    }

    // ---------- goals ----------
    function goal(s, ch) {
      ch = ch == null ? D(s).ch : ch;
      const n = E.nav(s), own = mine(s).length, d = D(s);
      const it = (label, have, ok) => ({ label: label, have: have, ok: ok });
      let text, items;
      if (ch === 0) { text = 'Reach $25M and control a company.'; items = [it('Net worth $25M', money(n), n >= 25), it('Control a company', own + '', own >= 1)]; }
      else if (ch === 1) { text = 'Reach $40M and control a company.'; items = [it('Net worth $40M', money(n), n >= 40), it('Control a company', own + '', own >= 1)]; }
      else if (ch === 2) { const a = d.chNav[2] || 0; text = 'Come out of the crash richer than you went in.'; items = [it('Beat ' + money(a), money(n), n >= a * 1.05)]; }
      else if (ch === 3) { text = 'Reach $85M, keep a company, keep your word.'; items = [it('Net worth $85M', money(n), n >= 85), it('Control a company', own + '', own >= 1), it('No broken promises this chapter', d.stats.vowsBroken - (d.brokeAt3 || 0) + ' broken', d.stats.vowsBroken - (d.brokeAt3 || 0) === 0)]; }
      else { text = 'Reach $150M with your name intact.'; items = [it('Net worth $150M', money(n), n >= GOAL_NAV), it('Reputation 50', Math.round(s.rep) + '', s.rep >= 50)]; }
      return { text: text, items: items, pass: items.every(i => i.ok) };
    }

    // ---------- companies for the story ----------
    function startChapter(s, ch) {
      const d = D(s); d.chNav[ch] = E.nav(s);
      if (ch === 1) {
        const n = nav(s), plan = (d.arcs && d.arcs.plan) || [];
        if (plan.indexOf('brannock_mill') >= 0) {
          if (!E.co(s, 'BRAN')) E.addCompany(s, { tk: 'BRAN', name: 'Brannock Steelworks', sec: 'IND', cap: clamp(0.8 * n, 25, 120), lev: 1.2, growth: 0.02, quality: 0.7, payout: 0.4, defence: 0.28 });
        } else {
          if (!E.co(s, 'KELD')) E.addCompany(s, { tk: 'KELD', name: 'Keldon Precision', sec: 'IND', cap: clamp(0.8 * n, 25, 120), lev: 1.4, growth: 0.03, quality: 0.68, payout: 0.35, defence: 0.24 });
        }
        if (plan.indexOf('lind_rollup') >= 0) {
          if (!E.co(s, 'NORD')) E.addCompany(s, { tk: 'NORD', name: 'Nordhal Logistics', sec: 'IND', cap: clamp(0.7 * n, 20, 90), lev: 5.5, growth: 0.09, quality: 0.35, boost: 0.05, payout: 0.1, defence: 0.02 });
        } else {
          if (!E.co(s, 'VARG')) E.addCompany(s, { tk: 'VARG', name: 'Varga Shipping', sec: 'IND', cap: clamp(0.7 * n, 20, 90), lev: 4.8, growth: 0.07, quality: 0.38, boost: 0.04, payout: 0.12, defence: 0.04 });
        }
      }
      if (ch === 3) d.brokeAt3 = d.stats.vowsBroken;
    }
    function applyShock(s, kind, mild) {
      const d = D(s), dur = mild ? 4 : 7, sec = (d.macro && d.macro.sector) || 'IND';
      if (!mild) { d.dry = s.loan < 0.1 * nav(s); if (d.dry) flag(s, 'stayed_dry'); }
      if (kind === 'crunch') {
        if (s.reg !== 'CRUNCH') { s.reg = 'CRUNCH'; s.regLeft = dur; }
        if (!d.lindBust) { d.lindBust = true; d.riv.lind = Math.max(1, d.riv.lind * 0.5); }
        setMod(s, 'bankTight', { v: mild ? 0.003 : 0.005, until: s.t + dur + 1, src: 'credit_crunch' });
        setMod(s, 'rivalAggro', { v: mild ? 0.15 : 0.25, until: s.t + dur + 2, src: 'credit_crunch' });
        E.news(s, 'macro', V.pick(s, 'macro.hit.crunch'));
      } else if (kind === 'rate_spike') {
        s.reg = 'RATE'; s.regLeft = mild ? 5 : 8;
        s.rate = Math.max(s.rate, mild ? 0.060 : 0.068);
        if (!d.lindBust) { d.lindBust = true; d.riv.lind = Math.max(1, d.riv.lind * 0.55); }
        setMod(s, 'bankTight', { v: mild ? 0.004 : 0.006, until: s.t + (mild ? 6 : 10), src: 'rate_shock' });
        setMod(s, 'rivalAggro', { v: mild ? 0.15 : 0.20, until: s.t + (mild ? 8 : 10), src: 'rate_shock' });
        E.news(s, 'macro', V.pick(s, 'macro.hit.rate_spike'));
      } else if (kind === 'sector_bust') {
        s.reg = 'REC'; s.regLeft = dur;
        s.sectorShock = { sec: sec, gDelta: mild ? -0.04 : -0.06, mDelta: mild ? -0.02 : -0.03, until: s.t + (mild ? 6 : 10) };
        setMod(s, 'sectorHit', { sec: sec, v: mild ? -0.04 : -0.06, until: s.t + (mild ? 8 : 12), src: 'sector_bust' });
        setMod(s, 'bankTight', { v: mild ? 0.003 : 0.004, until: s.t + dur, src: 'sector_bust' });
        E.news(s, 'macro', V.pick(s, 'macro.hit.sector_bust', { sec: SEC_NAMES[sec] || sec }));
      } else {
        if (s.reg !== 'CRUNCH') { s.reg = 'CRUNCH'; s.regLeft = mild ? 5 : 6; }
        s.spread = Math.max(s.spread, mild ? 0.038 : 0.045);
        if (!d.lindBust) { d.lindBust = true; d.riv.lind = Math.max(1, d.riv.lind * 0.5); }
        setMod(s, 'bankTight', { v: mild ? 0.004 : 0.006, until: s.t + (mild ? 6 : 8), src: 'liquidity_freeze' });
        setMod(s, 'rivalAggro', { v: mild ? 0.20 : 0.30, until: s.t + (mild ? 7 : 10), src: 'liquidity_freeze' });
        E.news(s, 'macro', V.pick(s, 'macro.hit.liquidity_freeze'));
      }
      noteSevere(s);
    }
    function forceCrunch(s) {
      const d = D(s);
      if (!d.macro) upgrade(s);
      const m = d.macro;
      if (!m.foreshadowed && !m.triggered && s.t >= m.primaryAt - 5) {
        m.foreshadowed = true;
        const sec = m.sector || 'IND';
        E.news(s, 'macro', V.pick(s, 'macro.warn.' + m.primary, { sec: SEC_NAMES[sec] || sec }));
      }
      if (!m.triggered && s.t >= m.primaryAt) {
        const recentSevere = d.director && (s.t - d.director.lastSevereT < SEVERE_COOLDOWN);
        if (recentSevere && s.t < 74) { m.primaryAt = Math.min(74, s.t + 2); return; }
        if ((s.reg === 'CRUNCH' || s.reg === 'REC') && s.regLeft >= 4 && s.t < 70) { m.primaryAt = Math.min(74, s.t + 5); return; }
        m.triggered = true; m.triggeredAt = s.t; d.crunched = true;
        applyShock(s, m.primary, false);
        return;
      }
      if (m.secondary && !m.secondaryDone && m.secondaryAt != null && s.t >= m.secondaryAt) {
        const recentSevere = d.director && (s.t - d.director.lastSevereT < SEVERE_COOLDOWN);
        if (recentSevere && s.t < 104) { m.secondaryAt = Math.min(104, s.t + 2); return; }
        m.secondaryDone = true;
        applyShock(s, m.secondary, true);
      }
    }

    // ---------- helpers for scenes ----------
    function pickTarget(s, o) {
      o = o || {}; const taken = H.activeTk(s);
      const pool = s.cos.filter(c => !c.story && !E.controlled(s, c) && !taken[c.tk] && !c.distress && E.mcap(c) >= (o.min || 15) && E.mcap(c) <= (o.max || 1500) && !s.bids.some(b => b.tk === c.tk) && (!o.reach || H.reachable(s, c, 0.2)) && (!o.held || E.shares(s, c.tk) > 0));
      return pool.length ? E.pick(s, pool) : null;
    }
    const opt = (k, label, greed) => ({ k: k, label: label, greed: greed || 0 });
    function build(s, sid, o) {
      const d = D(s), card = {
        kind: o.kind || 'story', sid: sid, who: o.who, from: CAST[o.who].name, title: o.title, text: o.text, due: s.t + (o.dueIn || 3),
        data: o.data || {}, opts: o.opts.map(x => [x.k, x.label]), greed: {}, def: o.def || o.opts[o.opts.length - 1].k,
      };
      o.opts.forEach(x => { card.greed[x.k] = x.greed; });
      if (o.tk) card.tk = o.tk;
      return card;
    }
    const lines = a => a.filter(Boolean).join('\n');
    const say = (w, t) => SHORT[w] + ': "' + t + '"';

    // ---------- scenes ----------
    const SC = {};
    // sc.win [from, by] in months; sc.when(s); sc.make(s) -> card | null; sc.go(s, card, o) -> result; sc.can(s, card, o) -> reason | null
    const scene = (id, o) => { SC[id] = o; o.id = id; };

    // ===== chapter openers and closers =====
    scene('open0', {
      make: s => build(s, 'open0', { kind: 'chapter', who: 'marrick', title: 'Chapter 1: Small Change', dueIn: 6, def: 'alone', text: lines([
        'Rain on the café window. Odile Marrick turns a folder round so you can read it.', say('marrick', 'Twenty million. That is a deposit, not a fund.'),
        say('marrick', 'Ten years. Own something that can lose your money. Then see how far you get.')]),
      opts: [opt('co', 'Let Marrick co-invest|Cash +8% of net worth now. She wants it back with interest in three years.', 1), opt('quist', 'Take her introduction to Quist, her banker|Quist +2. Cheaper money when you ask for it.', 0), opt('alone', 'Go alone|Reputation +3. Nobody owns a piece of you.', 0)] }),
      go: (s, c, o) => {
        if (o === 'co') { s.cash += r2(0.08 * nav(s)); flag(s, 'owes_marrick'); rel(s, 'marrick', 1); H.fuse(s, s.t + 36, 'marrickDue', null, {}); dec(s, 'You took Marrick\'s money to start.', 1); return { ok: true, msg: 'Marrick wires ' + money(0.08 * nav(s)) + '. "My money, your hands."' }; }
        if (o === 'quist') { rel(s, 'quist', 2); rel(s, 'marrick', 1); flag(s, 'intro_quist'); return { ok: true, msg: 'Marrick makes the call. Quist will take yours.' }; }
        rep(s, 3); flag(s, 'independent'); return { ok: true, msg: '"Pride. Fine. I had it too at your age."' };
      },
    });
    scene('close0', {
      make: s => { const g = goal(s, 0), m = D(s).mem; return build(s, 'close0', { kind: 'chapter', who: 'marrick', title: 'Two years in', dueIn: 3, def: 'quiet', text: lines([
        'Two years. Net worth ' + money(E.nav(s)) + (mine(s).length ? ', ' + plural(mine(s).length, 'company', 'companies') + ' under your control.' : ', nothing under your control.'),
        g.pass ? say('marrick', 'You got bigger without getting stupid. Most people manage one of the two.') : say('marrick', 'You are still standing. That is not nothing. It is not enough either.'),
        m.cuts >= 1 ? say('marrick', 'You have cut people already. It gets easier. That is the problem.') : D(s).stats.vowsBroken ? say('marrick', 'You gave your word and took it back. People keep a list.') : say('marrick', 'Next comes cheap credit. Cheap credit rots judgement.'), V.consequence(s, 0)]),
      opts: [opt('book', 'Raise a side pool from friends|Cash +8% of net worth. They want a say later.', 1), opt('lawyer', 'Hire a lawyer before you need one|Costs 1% of net worth. Regulator heat falls by 10.', 0), opt('quiet', 'Take a quiet quarter|Reputation +2. Nothing else moves.', 0)] }); },
      go: (s, c, o) => {
        if (o === 'book') { s.cash += r2(0.08 * nav(s)); flag(s, 'side_pool'); heat(s, 3); return { ok: true, msg: 'The pool wires its money in.' }; }
        if (o === 'lawyer') { const p = pay(s, sz(s, 0.01, 0.2)); heat(s, -10); return { ok: true, msg: 'Counsel hired for ' + money(p) + '.' }; }
        rep(s, 2); return { ok: true, msg: 'You take a quiet quarter. Marrick approves.' };
      },
    });
    scene('open1', {
      make: s => { const room = H.loanRoom(s), d = D(s), q = d.rel.quist; return build(s, 'open1', { kind: 'chapter', who: 'quist', title: 'Chapter 2: ' + chapterOf(s, 1).title, dueIn: 5, def: 'dry', text: lines([
        q >= 2 ? 'Quist comes down to the lobby himself this time. The marble is new, and he walks you past it without a word.' : q <= -1 ? 'The receptionist at Aldane Bank asks you to sign in twice. Quist does not come down to meet you.' : 'The bank has a new lobby, marble all the way up. Quist keeps you waiting eleven minutes.',
        V.standing(s, SHORT, d.rel), say('quist', 'Rates are low. Everyone I lend to is a genius. I find that suspicious.'),
        say('quist', 'Against your book I can lend ' + money(room) + ' today. I will lend it because it is my job. I would not borrow it.'),
        V.react(s, 'quist')]),
      opts: [opt('talk', 'Open facility talks|Negotiate the terms with Quist at the table.', 2), opt('dry', 'Stay unlevered|Reputation +2. Quist is curious why.', 0)] }); },
      can: (s, c, o) => (o === 'talk' && H.loanRoom(s) < 0.5 ? 'The bank has no room to lend.' : D(s).bankBlock > s.t && o === 'talk' ? 'The bank will not talk for now.' : null),
      go: (s, c, o) => { if (o === 'talk') return H.startBank(s); rep(s, 2); flag(s, 'stayed_dry'); return { ok: true, msg: '"Interesting. The weather has not turned yet."' }; },
    });
    scene('close1', {
      make: s => build(s, 'close1', { kind: 'chapter', who: 'marrick', title: 'The party', dueIn: 3, def: 'ride', text: lines([
        'Year four. Net worth ' + money(E.nav(s)) + '. The index stands at ' + s.idx.toFixed(0) + '. Every dinner has a man who has quadrupled his money.',
        goal(s, 1).pass ? say('marrick', 'You rode it well. Ask who is still in the room when the music stops.') : say('marrick', 'You did less than the room. Be glad. The room is about to get hurt.'),
        say('marrick', 'I have seen this film. Rates turn and credit closes. I would raise cash now, before it looks wise.'), V.consequence(s, 1)]),
      opts: [opt('raise', 'Raise cash: sell a third of your listed shares|Dry powder for the crash. Reputation +2, Marrick +2.', 0), opt('ride', 'Ride it|Nothing changes. The crunch decides.', 1), opt('press', 'Press harder: borrow and buy|Cash and exposure up. A crunch could force you out.', 2)] }),
      can: (s, c, o) => (o === 'press' && H.loanRoom(s) < 1 ? 'No loan room.' : null),
      go: (s, c, o) => {
        if (o === 'raise') { let g = 0; Object.keys(s.pos).forEach(tk => { const x = E.co(s, tk); if (x && !E.controlled(s, x)) g += H.sellFrac(s, tk, 0.33); }); flag(s, 'stayed_dry'); rep(s, 2); rel(s, 'marrick', 2); dec(s, 'You sold into the boom and kept cash.', 3); return { ok: true, msg: 'You raise ' + money(g) + '. "The only time it works."' }; }
        if (o === 'press') { const room = H.loanRoom(s) * 0.9; E.borrow(s, room); const t = pickTarget(s, { min: 40, max: 1500 }); let sp = 0; if (t) sp = H.buyAmount(s, t.tk, s.cash * 0.6); flag(s, 'pressed'); rel(s, 'marrick', -1); dec(s, 'You doubled down at the top of the boom.', 4); return { ok: true, msg: 'You borrow ' + money(room) + ' and buy ' + (t ? t.name : 'nothing') + ' (' + money(sp) + ').' }; }
        return { ok: true, msg: '"Then ride. Set a number where you get off."' };
      },
    });
    scene('open2', {
      make: s => {
        const d = D(s), dry = !!d.dry;
        return build(s, 'open2', { kind: 'chapter', who: dry ? 'marrick' : 'quist', title: 'Chapter 3: ' + chapterOf(s, 2).title, dueIn: 4, def: dry ? 'wait' : 'repay', text: dry ? lines([
          'The cycle has turned. Prices are sliding and the lenders are running.', V.standing(s, SHORT, d.rel), say('marrick', 'You kept cash. Now spend it. Good companies are being sold by frightened people.'), say('marrick', 'You will be early. Everyone is. Buy anyway, in pieces.'), V.react(s, 'marrick')])
          : lines(['The cycle has turned. Quist calls before you have seen the screens.', V.standing(s, SHORT, d.rel), say('quist', 'Credit is shut. Your loan is ' + money(s.loan) + '. Your limit is now ' + money(E.loanLimit(s)) + '.'),
            d.mem.calls ? say('quist', 'My desk sold your shares once. My committee remembers. I cannot wait long.') : say('quist', 'I can wait if you give me a reason. I cannot wait long.'), V.react(s, 'quist')]),
        opts: dry ? [opt('buy', 'Buy a wounded name in pieces|Half your cash into the most beaten-down company.', 1), opt('board', 'Walk into a board and bid|A scared board hears offers. Start a meeting.', 1), opt('wait', 'Wait for the bottom|Reputation +1.', 0)]
          : [opt('repay', 'Repay from cash|Safest. Quist +1.', 0), opt('sell', 'Sell shares to cover it|Sells half your listed holdings into a falling market.', 1), opt('talk', 'Renegotiate the facility|Sit down with Quist. Your record sets the terms.', 1), opt('time', 'Ask for time|Works if Quist trusts you. If not, the bank sells for you.', 2)] });
      },
      can: (s, c, o) => { if (o === 'repay' && (s.loan <= 0.01 || s.cash < 0.1)) return 'No loan or no cash.'; if (o === 'sell' && !H.biggestListed(s)) return 'You have nothing liquid.'; if (o === 'talk' && (H.loanRoom(s) < 0.5 || D(s).bankBlock > s.t)) return 'The bank will not talk now.'; if (o === 'board') { const t = crashTarget(s); return t && !H.meetBlock(s, t) ? null : 'No board will hear you.'; } if (o === 'buy' && !crashTarget(s)) return 'Nothing to buy.'; return null; },
      go: (s, c, o) => {
        const need = Math.max(0, s.loan - 0.7 * E.loanLimit(s));
        if (o === 'repay') { const a = Math.min(s.cash, need || s.loan); E.repay(s, a); rel(s, 'quist', 1); return { ok: true, msg: 'You repay ' + money(a) + '. "I will tell my committee you were prompt."' }; }
        if (o === 'sell') { let g = 0; Object.keys(s.pos).forEach(tk => { const x = E.co(s, tk); if (x && !E.controlled(s, x)) g += H.sellFrac(s, tk, 0.5); }); E.repay(s, Math.min(s.cash, need || s.loan)); return { ok: true, msg: 'You sell ' + money(g) + ' into the fall and repay the bank.' }; }
        if (o === 'talk') return H.startBank(s);
        if (o === 'time') {
          const p = clamp(0.3 + 0.12 * D(s).rel.quist + 0.004 * s.rep - 0.15 * (D(s).mem.calls ? 1 : 0), 0.05, 0.9);
          if (E.rnd(s) < p) { rel(s, 'quist', -1); flag(s, 'got_time'); return { ok: true, msg: 'Quist: "Ninety days. Do not make me regret it. You have kept your word before."', good: true }; }
          Object.keys(s.pos).forEach(tk => { const x = E.co(s, tk); if (x && !E.controlled(s, x)) H.sellFrac(s, tk, 0.3); }); rep(s, -3); rel(s, 'quist', -2);
          return { ok: true, msg: 'Quist: "No. My desk has begun selling your shares." ' + (D(s).rel.quist < 0 ? 'He does not say why. He does not need to.' : ''), bad: true };
        }
        const t = crashTarget(s);
        if (o === 'buy') { const sp = H.buyAmount(s, t.tk, s.cash * 0.5); rel(s, 'marrick', 1); dec(s, 'You bought into the crash with the cash you had saved.', 3); return { ok: true, msg: 'You put ' + money(sp) + ' into ' + t.name + '. "In pieces, I said. But yes."' }; }
        if (o === 'board') return H.startMeeting(s, t.tk, 'distress');
        rep(s, 1); return { ok: true, msg: '"Nobody rings a bell. But fine."' };
      },
    });
    function crashTarget(s) {
      const taken = H.activeTk(s);
      const pool = s.cos.filter(c => !c.story && !E.controlled(s, c) && !taken[c.tk] && E.mcap(c) > 30 && E.mcap(c) < 1200 && !H.blocked(s, c) && H.reachable(s, c, 0.1)).sort((a, b) => E.metrics(s, a).m12 - E.metrics(s, b).m12);
      return pool[0] || null;
    }
    scene('close2', {
      make: s => { const g = goal(s, 2); return build(s, 'close2', { kind: 'chapter', who: 'hale', title: 'Who is still standing', dueIn: 3, def: 'refuse', text: lines([
        'Year six. The crunch is over. Net worth ' + money(E.nav(s)) + ' against ' + money(D(s).chNav[2]) + ' when it began.',
        'A woman you have never met waits in your lobby in a grey suit and flat shoes. Verity Hale-Okoro runs Hale Quant, a fund that does nothing it cannot measure.',
        say('hale', 'You survived. My model said sixty percent of you would not.'), g.pass ? say('hale', 'You came out ahead. That is rarer. I want to buy some of what you hold.') : say('hale', 'You came out behind. That is common. I buy from people who came out behind.'), V.consequence(s, 2)]),
      opts: [opt('sell', 'Sell her a quarter of your listed shares at 8% over|Cash now at a premium. Hale-Okoro +2. She will remember a fair price.', 1), opt('partner', 'Ask for a partnership|Reputation +4, Hale-Okoro +1. She sees everything you do.', 0), opt('refuse', 'Refuse her|Hale-Okoro -1. She says her model said you would.', 0)] }); },
      can: (s, c, o) => (o === 'sell' && !H.biggestListed(s) ? 'You hold nothing listed.' : null),
      go: (s, c, o) => {
        if (o === 'sell') { let g = 0; Object.keys(s.pos).slice().forEach(tk => { const x = E.co(s, tk), p = s.pos[tk]; if (!x || E.controlled(s, x) || !p) return; const q = p.sh * 0.25, cost0 = p.cost; g += q * x.price * 1.08; p.cost *= 0.75; p.sh -= q; E.trackSale(p, cost0, q * x.price * 1.08); }); s.cash += g; rel(s, 'hale', 2); flag(s, 'sold_hale'); D(s).mem.sold.hale++; dec(s, 'You sold Hale-Okoro a slice of your book at a premium.', 2); return { ok: true, msg: 'Hale-Okoro pays ' + money(g) + '. "A fair price. I like a fair price."' }; }
        if (o === 'partner') { rel(s, 'hale', 1); rep(s, 4); flag(s, 'hale_partner'); return { ok: true, msg: '"A partnership. My model gave that thirty percent."' }; }
        rel(s, 'hale', -1); flag(s, 'hale_refused'); return { ok: true, msg: '"Understood. My model says you will want me later."' };
      },
    });
    scene('open3', {
      make: s => {
        const held = pickTarget(s, { min: 30, held: true, reach: true }), t = held || pickTarget(s, { min: 30, reach: true });
        if (!t) return build(s, 'open3', { kind: 'chapter', who: 'kest', title: 'Chapter 4: ' + chapterOf(s, 3).title, dueIn: 4, def: 'ignore', text: lines(['A bouquet arrives. The card says only: "I am coming for everything."', V.standing(s, SHORT, D(s).rel), say('kest', 'I used to like you. It costs me nothing to retire the feeling.'), say('marrick', 'I am stepping back from here on. You know what I would say.')]), opts: [opt('ignore', 'Keep your head down|Nothing changes.', 0)] });
        const px = r2(t.price * 1.18);
        return build(s, 'open3', { kind: 'chapter', who: 'kest', tk: t.tk, title: 'Chapter 4: ' + chapterOf(s, 3).title, dueIn: 4, def: 'sell', data: { px: px, held: E.shares(s, t.tk) > 0 }, text: lines([
          'A bouquet arrives. The card says only: "I am coming for everything."',
          say('kest', t.name + ' first. I have tabled ' + px.toFixed(2) + ' a share.' + (E.shares(s, t.tk) > 0 ? ' You hold ' + Math.round(E.stake(s, t) * 100) + '% of it. Sell to me, or stop me.' : ' Stop me if you want it more.')),
          V.standing(s, SHORT, D(s).rel),
          V.react(s, 'kest') || (has(s, 'club_kest') ? say('kest', 'We were partners. I am reminding you of the balance.') : say('kest', 'I used to like you. It costs me nothing to retire the feeling.')),
          say('marrick', 'I am stepping back from here on. You know what I would say.')]),
        opts: [opt('duel', 'Outbid him: bidding duel|Contest the offer round by round.', 2), opt('leak', 'Leak his backers to Farrow|' + Math.round(clamp(0.45 + 0.003 * (s.rep - 50), 0.35, 0.65) * 100) + '% chance his bid collapses (scales with reputation). Heat +4, heat drift. Kest -3.', 2), opt('sell', 'Sell to him at his price|You are paid out. Kest grows. Kest +1.', 0)] });
      },
      can: (s, c, o) => { if (o === 'duel') { const t = E.co(s, c.tk); if (!t || H.blocked(s, t)) return 'You cannot bid for it.'; if (H.maxPx(s, t, 'max') < c.data.px * 1.03) return 'You cannot afford to top him.'; } if (o === 'leak' && D(s).mem.leaks >= 3) return 'Farrow has caught on.'; return null; },
      go: (s, c, o) => {
        flag(s, 'kest_war'); const t = E.co(s, c.tk);
        if (o === 'duel') { t.undist = t.undist > 0 ? t.undist : t.price; t.price = r2(c.data.px * 0.96); return H.startDuel(s, c.tk, 'Aurelio Kest', c.data.px); }
        if (o === 'leak') { rel(s, 'kest', -3); heat(s, 4); setMod(s, 'heatDrift', { v: 0.7, until: s.t + 10, src: 'press_leak' }); D(s).mem.leaks++; rel(s, 'farrow', 1); dec(s, 'You leaked Kest\'s backers to the press.', 3);
          const pCollapse = clamp(0.45 + 0.003 * (s.rep - 50), 0.35, 0.65);
          if (E.rnd(s) < pCollapse) { if (t) t.price = r2(t.price * 0.93); D(s).riv.kest *= 0.85; return { ok: true, msg: 'Farrow: "His backers are nervous." The bid collapses.', good: true }; }
          if (t) { const got = E.rivalTakesPrivate(s, c.tk, 'Aurelio Kest', c.data.px); return { ok: true, msg: 'The leak does not land. Kest takes the company. You are paid ' + money(got) + '.', bad: true }; } return { ok: true, msg: 'The leak does not land.' }; }
        if (o === 'ignore') return { ok: true, msg: 'Kest shrugs. He has time.' };
        if (t) { const got = E.rivalTakesPrivate(s, c.tk, 'Aurelio Kest', c.data.px); D(s).riv.kest *= 1.1; rel(s, 'kest', 1); D(s).mem.sold.kest++; dec(s, 'You let Kest have ' + t.name + '.', 2); return { ok: true, msg: 'Kest: "You are paid ' + money(got) + ' and out of my way."' }; }
        return { ok: true, msg: 'Kest takes it.' };
      },
    });
    scene('close3', {
      make: s => { const g = goal(s, 3); return build(s, 'close3', { kind: 'chapter', who: 'quist', title: 'Year eight', dueIn: 3, def: 'image', text: lines([
        'Year eight. Net worth ' + money(E.nav(s)) + '. You control ' + plural(mine(s).length, 'company', 'companies') + '.',
        g.pass ? say('quist', 'My bank keeps a portrait in the lobby for clients like you. Please do not make me take it down.') : say('quist', 'You did not do what you set out to do. Nobody does. But you are still here.'),
        D(s).stats.vowsBroken > (D(s).brokeAt3 || 0) ? say('quist', 'I hear you broke your word this chapter. I price that now.') : 'Kest\'s fund is now worth about ' + money(D(s).riv.kest) + '.', V.consequence(s, 3)]),
      opts: [opt('counsel', 'Hire a general counsel|Costs 1% of net worth. Heat -15.', 0), opt('image', 'Hire an image firm|Costs 1% of net worth. Reputation +5.', 0), opt('line', 'Take the line: borrow 40% of the room|Cash now. More exposed.', 2)] }); },
      can: (s, c, o) => (o === 'line' && H.loanRoom(s) < 1 ? 'No loan room.' : null),
      go: (s, c, o) => {
        if (o === 'counsel') { pay(s, sz(s, 0.01, 0.2)); heat(s, -15); return { ok: true, msg: '"The best lawyer is the one you hire before you need him."' }; }
        if (o === 'image') { pay(s, sz(s, 0.01, 0.2)); rep(s, 5); return { ok: true, msg: '"Reputation is a loan too. Repay it on time."' }; }
        E.borrow(s, H.loanRoom(s) * 0.4); return { ok: true, msg: '"The last time somebody said forty percent, I bought a boat."' };
      },
    });
    function profile(s) {
      const d = D(s), st = d.stats, m = d.mem;
      if (st.vowsBroken >= 1) return { harsh: true, head: 'THE WORD OF A RAIDER', why: 'broken promises' };
      if (m.cuts >= 3) return { harsh: true, head: 'THE COST OF WINNING', why: 'layoffs' };
      if (m.leaks >= 2) return { harsh: true, head: 'WHO FEEDS THE LEDGER?', why: 'leaks' };
      if (st.vowsKept >= 2) return { harsh: false, head: 'THE MAN WHO KEEPS HIS WORD', why: 'kept promises' };
      return { harsh: false, head: 'THE QUIET ONE', why: 'a clean record' };
    }
    scene('open4', {
      make: s => { const p = profile(s); return build(s, 'open4', { kind: 'chapter', who: 'farrow', title: 'Chapter 5: Last Deal', dueIn: 4, def: 'quiet', data: { harsh: p.harsh }, text: lines([
        'Nell Farrow\'s profile runs eight pages. Everyone in the lobby holds a copy. The headline: "' + p.head + '".',
        p.harsh ? say('farrow', 'It is hard on you. It is built on ' + p.why + '. I had facts and I used them.') : say('farrow', 'It is warmer than you deserve and less than you want. It is built on ' + p.why + '.'),
        V.standing(s, SHORT, D(s).rel), p.harsh ? 'Your reputation takes a blow.' : 'Your reputation rises.']),
      opts: [opt('thank', 'Call her and thank her|Farrow +1.', 0), opt('attack', 'Attack it in public|Reputation -2 more. Farrow -3.', 2), opt('quiet', 'Say nothing and get back to work|Nothing else moves.', 0)] }); },
      go: (s, c, o) => {
        D(s).lastHeadline = s.t; rep(s, c.data.harsh ? -8 : 5); if (c.data.harsh) rel(s, 'farrow', -1); else rel(s, 'farrow', 1);
        dec(s, 'The Ledger profiled you: ' + (c.data.harsh ? 'a hard piece' : 'a warm piece') + '.', c.data.harsh ? 3 : 2);
        if (o === 'thank') { rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "A fair piece. Do not make it unfair."' }; }
        if (o === 'attack') { rep(s, -2); rel(s, 'farrow', -3); return { ok: true, msg: 'Farrow: "I will quote you on that."', bad: true }; }
        return { ok: true, msg: 'You put the copy in a drawer.' };
      },
    });
    scene('close4', {
      make: s => { const g = goal(s, 4); return build(s, 'close4', { kind: 'chapter', who: 'marrick', title: 'What it says next to the number', dueIn: 2, def: 'go', text: lines([
        'Year ten is almost here. Net worth ' + money(E.nav(s)) + '. The goal was ' + money(GOAL_NAV) + '.',
        g.pass ? say('marrick', 'You did it. I will not say more. You would not believe me anyway.') : say('marrick', 'It was a life. It was your life.'),
        say('marrick', 'What do you want written next to the number?'), V.consequence(s, 4)]),
      opts: [opt('clean', 'Pay down every debt and sit still|Reputation +2. Safe.', 0), opt('hand', 'Hand the fund to the people who built it with you|Reputation +6.', 0), opt('go', 'Keep going|Nothing changes.', 1)] }); },
      go: (s, c, o) => {
        if (o === 'clean') { E.repay(s, Math.min(s.cash, s.loan)); rep(s, 2); return { ok: true, msg: '"That is what I would do."' }; }
        if (o === 'hand') { rep(s, 6); flag(s, 'handed_over'); dec(s, 'You handed the fund to the people who built it with you.', 3); return { ok: true, msg: '"The best thing a founder can do is become unnecessary."' }; }
        return { ok: true, msg: '"Of course you will."' };
      },
    });

    // ===== chapter 1 =====
    scene('kest-lunch', {
      win: [5, 20], make: s => {
        const t = pickTarget(s, { min: 30, max: 600, reach: true }); if (!t) return null;
        const px = r2(t.price * 1.08);
        return build(s, 'kest-lunch', { who: 'kest', tk: t.tk, title: 'Lunch with Aurelio Kest', def: 'refuse', data: { px: px }, text: lines([
          'Aurelio Kest wears the kind of watch that tells you he never needs to check it. He has ordered for both of you.',
          say('kest', 'I am buying ' + t.name + '. Twenty percent, quietly. Come in with me, or compete with me. I will remember which.'),
          say('marrick', 'Do not shake his hand until you know what it costs.') ]),
        opts: [opt('club', 'Join the club deal|About 8% of net worth in ' + t.tk + ' beside Kest. He will ask a favour later.', 1), opt('duel', 'Take him on: bidding duel|He tables ' + px.toFixed(2) + '. Top it.', 2), opt('snitch', 'Tell Marrick what he plans|Marrick +2. Kest will learn who told.', 0), opt('refuse', 'Refuse politely|Kest cools. Marrick approves.', 0)] });
      },
      can: (s, c, o) => { const t = E.co(s, c.tk); if (o === 'club' && s.cash < 0.5) return 'Not enough cash.'; if (o === 'duel' && (!t || H.blocked(s, t) || H.maxPx(s, t, 'max') < c.data.px * 1.03)) return 'You cannot afford to top him.'; return null; },
      go: (s, c, o) => {
        const t = E.co(s, c.tk);
        if (o === 'club') { const sp = H.buyAmount(s, c.tk, 0.08 * nav(s)); if (t) t.price = r2(t.price * 1.03); flag(s, 'club_kest'); rel(s, 'kest', 2); rel(s, 'marrick', -1); dec(s, 'You joined Kest\'s club deal in ' + (t ? t.name : 'a company') + '.', 3); return { ok: true, msg: 'You put ' + money(sp) + ' in beside Kest. "We will do this again."' }; }
        if (o === 'duel') { t.undist = t.undist > 0 ? t.undist : t.price; t.price = r2(c.data.px * 0.96); rel(s, 'kest', -1); return H.startDuel(s, c.tk, 'Aurelio Kest', c.data.px); }
        if (o === 'snitch') { flag(s, 'kest_snitched'); rel(s, 'marrick', 2); rel(s, 'kest', -2); dec(s, 'You ran to Marrick about Kest\'s club deal.', 2); return { ok: true, msg: 'Marrick: "You told me. That is how you stay alive in this town."' }; }
        flag(s, 'kest_refused'); rel(s, 'kest', -1); rel(s, 'marrick', 1); return { ok: true, msg: 'Kest: "Your loss. I will not take it personally."' };
      },
    });
    scene('farrow-interview', {
      win: [8, 30], make: s => {
        const t = pickTarget(s, { min: 40, max: 600 }); if (!t) return null;
        return build(s, 'farrow-interview', { who: 'farrow', tk: t.tk, title: 'The Ledger calls', def: 'decline', text: lines([
          'Nell Farrow covers deals for The Ledger. She sits down without being asked.', say('farrow', 'New money in town. I am writing about you. You can be in it, or you can be what I guess.'), say('farrow', 'I do not print what I cannot stand up. Twenty minutes.')]),
        opts: [opt('record', 'Talk on the record|Reputation +2. Farrow warms to you.', 0), opt('steer', 'Off the record: steer her at ' + t.name + '|It drops about 8% and you buy cheaper. Heat +4. She may check.', 2), opt('decline', 'Decline|Reputation -1. She writes it without you.', 0)] });
      },
      can: (s, c, o) => (o === 'steer' && D(s).mem.leaks >= 3 ? 'She has caught on. Not again.' : null),
      go: (s, c, o) => {
        if (o === 'record') { rep(s, 2); rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "Straight answers. Rare. I will be fair."' }; }
        if (o === 'steer') {
          const t = E.co(s, c.tk); if (t) { t.price = r2(t.price * 0.92); H.buyAmount(s, c.tk, 0.05 * nav(s)); }
          heat(s, 4); rel(s, 'farrow', 1); D(s).mem.leaks++;
          if (E.rnd(s) < 0.35) { rep(s, -5); heat(s, 8); rel(s, 'farrow', -3); flag(s, 'leak_caught'); dec(s, 'Farrow caught you feeding her a false story.', 4); return { ok: true, msg: 'Farrow: "I checked your story. It was wrong and you knew. I will not forget it."', bad: true }; }
          dec(s, 'You fed Farrow a story to move a share price.', 2); return { ok: true, msg: 'Farrow: "It runs Thursday. You were never here."' };
        }
        rep(s, -1); rel(s, 'farrow', -1); return { ok: true, msg: 'Farrow: "Everyone has a story. Mine will do without yours."' };
      },
    });

    // ===== chapter 2 =====
    scene('lind-roll', {
      win: [26, 46], when: s => !!E.co(s, 'NORD'), make: s => {
        const n = E.co(s, 'NORD');
        return build(s, 'lind-roll', { who: 'lind', tk: 'NORD', title: 'The Lindqvists\' roll-up', def: 'pass', text: lines([
          'The Lindqvist brothers keep a yacht in a harbour with no sea. They talk at the same time.',
          say('lind', 'Nordhal Logistics! We buy a truck firm a month. Up thirty percent last quarter!'), say('quist', 'Their debt is ' + (E.metrics(s, n).lev || 0).toFixed(0) + ' times profit. I would not lend them a bicycle.')]),
        opts: [opt('back', 'Back them with 10% of net worth|A rocket in a boom. A stone in a crunch. Lindqvists +2.', 2), opt('small', 'Take a small stake and sell into strength|About 4% of net worth.', 1), opt('leak', 'Tell Farrow how much they owe|Nordhal falls 15%. Lindqvists -3. Heat +5.', 2), opt('pass', 'Pass|Quist +1.', 0)] });
      },
      can: (s, c, o) => (o === 'leak' && D(s).mem.leaks >= 3 ? 'Farrow has caught on.' : (o === 'back' || o === 'small') && s.cash < 0.5 ? 'Not enough cash.' : null),
      go: (s, c, o) => {
        const n = E.co(s, 'NORD');
        if (o === 'back' || o === 'small') { const sp = H.buyAmount(s, 'NORD', (o === 'back' ? 0.1 : 0.04) * nav(s)); H.fuse(s, s.t + 1, 'nordhal', 'NORD', {}); flag(s, 'lind_exposed'); rel(s, 'lind', o === 'back' ? 2 : 1); dec(s, 'You backed the Lindqvists\' roll-up.', o === 'back' ? 3 : 1); return { ok: true, msg: 'You buy ' + money(sp) + ' of Nordhal. "You will never regret this!"' }; }
        if (o === 'leak') { if (n) n.price = r2(n.price * 0.85); rel(s, 'lind', -3); rel(s, 'farrow', 1); heat(s, 5); D(s).mem.leaks++; flag(s, 'lind_leaked'); dec(s, 'You told Farrow how deep the Lindqvists\' debt ran.', 3); return { ok: true, msg: 'Farrow: "Debt at ten times profit. That is a story with legs."' }; }
        rel(s, 'quist', 1); return { ok: true, msg: 'Quist: "Good. Boom money leaves by the same door."' };
      },
    });
    scene('abara-review', {
      win: [28, 47], make: s => build(s, 'abara-review', { who: 'abara', title: 'The market review', def: 'lobby', text: lines([
        'Ruth Abara, Commissioner of Competition, has a small office and a large file. She does not offer you a chair.',
        say('abara', 'I review sectors where one player holds more than a quarter of the market. I am writing to every fund in this town.'), say('abara', 'Disclose your holdings to me voluntarily, or I will ask you again, formally.')]),
      opts: [opt('coop', 'Disclose voluntarily|Heat -10, reputation +3. Boards of your targets dig in a little.', 0), opt('lobby', 'Hire lobbyists|Costs 1% of net worth. Heat -4. Abara -1.', 1), opt('stone', 'Stonewall|Heat +10. Abara -2.', 2)] }),
      go: (s, c, o) => {
        if (o === 'coop') { heat(s, -10); rep(s, 3); rel(s, 'abara', 2); flag(s, 'abara_coop'); s.cos.forEach(x => { if (E.shares(s, x.tk) > 0 && !E.controlled(s, x)) x.defence = Math.min(0.4, x.defence + 0.03); }); dec(s, 'You disclosed your holdings to the regulator.', 2); return { ok: true, msg: 'Abara: "Thank you. That is how this works when it works."' }; }
        if (o === 'lobby') { pay(s, sz(s, 0.01, 0.2)); heat(s, -4); rel(s, 'abara', -1); return { ok: true, msg: 'Abara: "I noticed the lobbyists. Everyone does."' }; }
        heat(s, 10); rel(s, 'abara', -2); flag(s, 'abara_fought'); dec(s, 'You stonewalled the competition regulator.', 3); return { ok: true, msg: 'Abara: "Then we will do it the formal way. I have time."', bad: true };
      },
    });
    const branRecord = s => { const st = D(s).stats; return 'I count your promises. Kept: ' + (st.vowsKept || 0) + '. Broken: ' + st.vowsBroken + '.'; };
    scene('brannock-1', {
      win: [33, 47], when: s => { const b = E.co(s, 'BRAN'); return !!b && !E.controlled(s, b); }, make: s => {
        const b = E.co(s, 'BRAN'), k = D(s).stats.vowsKept || 0;
        return build(s, 'brannock-1', { who: 'brannock', tk: 'BRAN', title: 'Ines Brannock', def: 'walk', dueIn: 4, text: lines([
          'Brannock Steelworks has been in one family for three generations. Ines Brannock runs it from an office with a window onto the mill floor.',
          say('brannock', 'Men like you come every few years. You say "synergies". My people hear "layoffs".'), say('brannock', branRecord(s) + (k ? ' That is a start.' : ' It is not a start.')),
          say('marrick', 'Her board does not vote for strangers. It votes for men who keep their word.')]),
        opts: [opt('meet', 'Meet her board|Five directors, three votes. They weigh your kept promises first.', 1), opt('stake', 'Buy 6% on the market and wait|Patient money. Brannock +1.', 0), opt('walk', 'Walk away|Nothing changes.', 0)] });
      },
      can: (s, c, o) => { const b = E.co(s, 'BRAN'); if (o === 'meet') return b && !H.meetBlock(s, b) ? null : 'The board will not hear you now.'; if (o === 'stake' && s.cash < 0.5) return 'Not enough cash.'; return null; },
      go: (s, c, o) => {
        if (o === 'meet') return H.startMeeting(s, 'BRAN', 'approach');
        if (o === 'stake') { const sp = H.buyAmount(s, 'BRAN', 0.07 * nav(s)); rel(s, 'brannock', 1); flag(s, 'brannock_partner'); return { ok: true, msg: 'You buy ' + money(sp) + ' of Brannock. "Slow is fine. I have been here forty years."' }; }
        return { ok: true, msg: 'Brannock: "Good. The door works both ways."' };
      },
    });
    scene('press', {
      win: [30, 94], when: s => { const d = D(s), p = profile(s); return s.t - d.lastHeadline >= 20 && (p.harsh || d.stats.vowsKept >= 2 || d.mem.bluffs >= 4); }, make: s => {
        const d = D(s), m = d.mem; let head, harsh = true, why;
        if (d.stats.vowsBroken >= 1) { head = 'THE WORD OF A RAIDER'; why = 'You gave your word and took it back.'; }
        else if (m.cuts >= 2) { head = 'THE COST OF WINNING'; why = 'You have cut payrolls ' + m.cuts + ' times.'; }
        else if (m.bluffs >= 4) { head = 'NEVER BELIEVE THE LAST WORD'; why = 'You have bluffed ' + m.bluffs + ' rivals.'; }
        else if (d.stats.vowsKept >= 2) { head = 'THE MAN WHO KEEPS HIS WORD'; why = 'You kept ' + d.stats.vowsKept + ' promises.'; harsh = false; }
        else return null;
        return build(s, 'press', { who: 'farrow', title: 'The Ledger: "' + head + '"', def: 'quiet', data: { harsh: harsh, head: head }, text: lines([
          'Nell Farrow\'s column runs under the headline "' + head + '".', say('farrow', why + ' I wrote it down. I do not write what I cannot stand up.')]),
        opts: [opt('own', 'Own it in public|' + (harsh ? 'Reputation -1 instead of -4.' : 'Reputation +5.') + ' Farrow +1.', 0), opt('attack', 'Attack the piece|Reputation -3. Farrow -3.', 2), opt('quiet', 'Say nothing|' + (harsh ? 'Reputation -4.' : 'Reputation +3.'), 0)] });
      },
      go: (s, c, o) => {
        const h = c.data.harsh; D(s).lastHeadline = s.t; note(s, 'The Ledger: "' + c.data.head + '"');
        if (o === 'own') { rep(s, h ? -1 : 5); rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "Direct. I will quote you accurately."' }; }
        if (o === 'attack') { rep(s, -3); rel(s, 'farrow', -3); return { ok: true, msg: 'Farrow: "I will quote you on that too."', bad: true }; }
        rep(s, h ? -4 : 3); return { ok: true, msg: 'The column stands as written.', bad: h };
      },
    });
    function note(s, text) { H.note(s, 'info', text); }

    // ===== chapter 3 =====
    scene('lind-fall', {
      win: [49, 60], make: s => {
        const n = E.co(s, 'NORD'), bt = getMod(s, 'bankTight'), sh = getMod(s, 'sectorHit');
        const mult = (bt ? 1.15 : 1) * (sh && sh.sec === 'IND' ? 1.15 : 1);
        const amt = r2(sz(s, 0.08 * mult, 0.5));
        if (n) n.price = r2(n.price * 0.6);
        const modNote = bt ? 'Tight credit (' + bt.src.replace(/_/g, ' ') + ') raises their bridge cheque to ' + money(amt) + '.' : (sh && sh.sec === 'IND' ? 'Sector contagion in Industrials raises the bridge to ' + money(amt) + '.' : '');
        return build(s, 'lind-fall', { who: 'lind', tk: n ? 'NORD' : undefined, title: 'The Lindqvists fall', def: 'out', data: { amt: amt, tight: !!bt }, text: lines([
          modNote,
          'The Lindqvist brothers are not talking at the same time any more. Only one of them speaks.', say('lind', 'The banks are calling it all. Nordhal needs a bridge or it is over.'),
          n ? 'Nordhal now trades at ' + n.price.toFixed(2) + '. ' + (E.shares(s, 'NORD') > 0 ? 'You hold shares.' : 'You hold none.') : 'Nordhal has left the exchange.']),
        opts: [opt('bail', 'Bail them out (' + money(amt) + ')|Nordhal\'s debt falls. Lindqvists +3. They will not forget it.', 0), opt('sell', 'Sell your Nordhal and leave them|Cuts your loss. Lindqvists -1.', 1), opt('out', 'Stay out of it|Nothing changes.', 0)] });
      },
      can: (s, c, o) => { const n = E.co(s, 'NORD'); if (o === 'bail') return !n ? 'Nordhal is gone.' : s.cash < c.data.amt ? 'Not enough cash.' : null; if (o === 'sell') return E.shares(s, 'NORD') > 0 && n ? null : 'You hold none.'; return null; },
      go: (s, c, o) => {
        const n = E.co(s, 'NORD');
        if (o === 'bail') { s.cash -= c.data.amt; n.debt = Math.max(0, n.debt - c.data.amt); n.price = r2(n.price * 1.35); D(s).lindBust = false; rel(s, 'lind', 3); flag(s, 'lind_bailed'); rep(s, 2); dec(s, 'You bailed out the Lindqvists when nobody else would.', 4); return { ok: true, msg: 'Lindqvists: "You are a gentleman. We will find a way to repay you."', good: true }; }
        if (o === 'sell') { const g = H.sellFrac(s, 'NORD', 1); rel(s, 'lind', -1); return { ok: true, msg: 'You sell ' + money(g) + ' of Nordhal. "We understand."' }; }
        return { ok: true, msg: 'Lindqvists: "Then goodbye."' };
      },
    });
    scene('brannock-crash', {
      win: [52, 72], when: s => !!E.co(s, 'BRAN'), make: s => {
        const b = E.co(s, 'BRAN'), own = E.controlled(s, b), sh = getMod(s, 'sectorHit'), hitInd = !!(sh && sh.sec === 'IND');
        const amt = r2(sz(s, hitInd ? 0.08 : 0.06, 0.5));
        if (own) { b.cash = Math.max(0, b.cash * 0.4); b.baseMargin *= 0.92; }
        const hitNote = hitInd ? 'Sector contagion in Industrials squeezes the mill harder (rescue cheque ' + money(amt) + ').' : '';
        return build(s, 'brannock-crash', { who: 'brannock', tk: 'BRAN', title: 'The mill in the crash', def: own ? 'leave' : 'walk', dueIn: 4, data: { own: own, amt: amt, hitInd: hitInd }, text: lines([
          hitNote,
          'Orders at Brannock Steelworks have halved. Ines Brannock stands at the mill-floor window.',
          own ? say('brannock', 'You own it now. I find out what your word is worth.') : say('brannock', 'The banks are calling. I have never asked a stranger for money.'), say('brannock', branRecord(s))]),
        opts: own ? [opt('faith', 'Keep faith: put in ' + money(amt) + ' of your own money|No cuts. Brannock +2, reputation +3.', 0), opt('cut', 'Cut a fifth of the workforce|Saves the mill. Breaks any word you gave. Reputation -3.', 2), opt('sell', 'Sell the mill|Cash now. She will not forgive it.', 1), opt('leave', 'Leave it|Nothing changes. She notices.', 0)]
          : [opt('meet', 'Go to her board at a crisis price|Directors are scared too. Your record still decides the vote.', 1), opt('walk', 'Walk away|Nothing changes.', 0)] });
      },
      can: (s, c, o) => { const b = E.co(s, 'BRAN'); if (!b) return 'The mill is gone.'; if (o === 'faith' && s.cash < c.data.amt) return 'Not enough cash.'; if (o === 'cut' && s.t - b.restructT < 24) return 'Done recently.'; if (o === 'meet' && H.meetBlock(s, b)) return 'The board will not hear you now.'; return null; },
      go: (s, c, o) => {
        const b = E.co(s, 'BRAN');
        if (o === 'faith') { s.cash -= c.data.amt; b.cash += c.data.amt; b.quality = clamp(b.quality + 0.05, 0.05, 0.98); rel(s, 'brannock', 2); rep(s, 3); flag(s, 'saved_bran'); dec(s, 'You put your own money into Brannock Steelworks to protect the jobs.', 4); return { ok: true, msg: 'Brannock: "I have been wrong about men like you. It is a rare feeling."', good: true }; }
        if (o === 'cut') { H.cutCosts(s, b); rel(s, 'brannock', -3); return { ok: true, msg: 'Brannock: "Four hundred families. I hope your spreadsheet was worth it."', bad: true }; }
        if (o === 'sell') { const r = H.sellCompany(s, b); rel(s, 'brannock', -3); return r.ok ? { ok: true, msg: 'Brannock: "Then it is not mine and not yours."' } : r; }
        if (o === 'meet') return H.startMeeting(s, 'BRAN', 'distress');
        if (o === 'leave') { rel(s, 'brannock', -2); b.price = r2(b.price * 0.85); return { ok: true, msg: 'Brannock: "Silence is also an answer."' }; }
        return { ok: true, msg: 'Brannock: "Good. The door works both ways."' };
      },
    });
    scene('kest-favour', {
      win: [52, 90], when: s => has(s, 'club_kest') && !has(s, 'kest_called'), make: s => {
        const t = pickTarget(s, { min: 30, held: true }) || pickTarget(s, { min: 30 }); if (!t) return null;
        return build(s, 'kest-favour', { who: 'kest', tk: t.tk, title: 'Kest calls the favour', def: 'refuse', text: lines([
          'Kest is in your office, comfortable in your chair.', say('kest', 'Remember our lunch? Today I cash the favour.'),
          say('kest', 'Vote your shares my way at ' + t.name + ' and stay quiet. I get the board. You get my goodwill.')]),
        opts: [opt('honour', 'Honour the favour|Fee 4% of net worth. Kest +3. Marrick -1.', 1), opt('refuse', 'Refuse to his face|Kest -3. Reputation +2. He will remember.', 0), opt('warn', 'Warn the target\'s board|Its defences rise. Kest -4. Reputation +1.', 1)] });
      },
      go: (s, c, o) => {
        flag(s, 'kest_called'); const t = E.co(s, c.tk);
        if (o === 'honour') { s.cash += r2(sz(s, 0.04, 0.3)); rel(s, 'kest', 3); rel(s, 'marrick', -1); flag(s, 'kest_ally'); dec(s, 'You backed Kest when he called the favour.', 3); return { ok: true, msg: 'Kest: "People who are useful to me always do well."' }; }
        if (o === 'warn') { if (t) { t.defence = Math.min(0.45, t.defence + 0.1); t.price = r2(t.price * 1.05); } rel(s, 'kest', -4); rep(s, 1); flag(s, 'kest_refused'); dec(s, 'You warned a board that Kest was coming.', 3); return { ok: true, msg: 'Kest: "That was personal now."' }; }
        rel(s, 'kest', -3); rep(s, 2); flag(s, 'kest_refused'); return { ok: true, msg: 'Kest: "I will be patient. It is my best quality."' };
      },
    });
    scene('farrow-layoffs', {
      win: [34, 110], when: s => D(s).mem.cuts >= 1 && !has(s, 'layoff_story'), make: s => build(s, 'farrow-layoffs', { who: 'farrow', title: 'The layoffs story', def: 'quiet', text: lines([
        'Nell Farrow has a printout. Your name is in the headline of a draft.', say('farrow', 'You have cut ' + plural(D(s).mem.cuts, 'payroll', 'payrolls') + '. I want to know why, in your words.'), say('farrow', 'I run Thursday. Your words, or mine.')]),
      opts: [opt('own', 'Own it and explain|Reputation +1. Farrow +1.', 0), opt('trade', 'Offer her an exclusive on your next deal|Reputation +3. She wants a tip back. Heat +4.', 2), opt('quiet', 'Stonewall her|Reputation -4. Farrow -2.', 1)] }),
      can: (s, c, o) => (o === 'trade' && D(s).mem.leaks >= 3 ? 'She no longer trusts your tips.' : null),
      go: (s, c, o) => {
        flag(s, 'layoff_story');
        if (o === 'own') { rep(s, 1); rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "Direct. It will still not be flattering."' }; }
        if (o === 'trade') { rep(s, 3); heat(s, 4); D(s).mem.leaks++; rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "A trade. I like trades."' }; }
        rep(s, -4); rel(s, 'farrow', -2); dec(s, 'You stonewalled Farrow on the layoffs.', 2); return { ok: true, msg: 'Farrow: "No comment is also a comment. I will run it as one."', bad: true };
      },
    });

    // ===== chapter 4 =====
    scene('hale-offer', {
      win: [74, 100], when: s => mine(s).length >= 1, make: s => {
        const c = mine(s)[0], px = r2(c.price * 1.3);
        return build(s, 'hale-offer', { who: 'hale', tk: c.tk, title: 'Hale-Okoro makes an offer', def: 'refuse', data: { px: px }, text: lines([
          say('hale', 'I have modelled ' + c.name + '. I will pay ' + px.toFixed(2) + ' a share for all of it. That is thirty percent over market.'),
          say('hale', 'Your stake is worth ' + money(E.shares(s, c.tk) * px) + ' at that price. I do not negotiate. My model says you will not do better.'),
          H.vowActive(s, c.tk, 'name') || H.vowActive(s, c.tk, 'jobs') ? 'You gave your word at ' + c.name + '. Selling breaks it.' : null]),
        opts: [opt('sell', 'Sell|Cash at +30%. Hale-Okoro +2. ' + 'You lose the company.', 1), opt('counter', 'Counter at +60%|Half the time she pays. Otherwise she walks. Hale-Okoro -1.', 2), opt('refuse', 'Refuse|Hale-Okoro -1. You keep it.', 0)] });
      },
      go: (s, c, o) => {
        const x = E.co(s, c.tk);
        if (o === 'refuse') { rel(s, 'hale', -1); flag(s, 'hale_refused'); return { ok: true, msg: 'Hale-Okoro: "Understood. I will model your reasons."' }; }
        if (o === 'counter' && E.rnd(s) >= 0.5) { rel(s, 'hale', -1); return { ok: true, msg: 'Hale-Okoro: "No. The offer is withdrawn."', bad: true }; }
        const px = o === 'counter' ? r2(x.price * 1.6) : c.data.px; H.vowBreakOnSale(s, x);
        const got = E.rivalTakesPrivate(s, c.tk, 'Verity Hale-Okoro', px); flag(s, 'sold_hale'); rel(s, 'hale', 2); D(s).mem.sold.hale++; D(s).riv.hale *= 1.08; dec(s, 'You sold ' + x.name + ' to Hale-Okoro.', 3);
        return { ok: true, msg: 'Hale-Okoro pays ' + money(got) + '. "Thank you for being rational."', good: true };
      },
    });
    scene('marrick-changed', {
      win: [72, 105], when: s => D(s).mem.cuts >= 2 || D(s).stats.vowsBroken >= 1, make: s => build(s, 'marrick-changed', { who: 'marrick', title: 'You have changed', def: 'tell', text: lines([
        'Marrick has not called in months. She asks you to the café where it began.', say('marrick', D(s).stats.vowsBroken >= 1 ? 'I did not teach you to break your word. I taught you to be careful what you give it to.' : 'I did not teach you to cut people. I taught you to count them. Those are different.')]),
      opts: [opt('amends', 'Hear her out and make amends|Put growth capital into your best company. Marrick +2.', 0), opt('seat', 'Offer her a seat on your board|Reputation +4. She will hold you to it.', 0), opt('tell', 'Tell her the game changed|Marrick -2.', 1)] }),
      can: (s, c, o) => (o === 'amends' && !mine(s).length ? 'You control nothing.' : null),
      go: (s, c, o) => {
        if (o === 'amends') { const m = mine(s)[0], r = E.invest(s, m.tk); if (r.ok) { H.vowDoneGrowth(s, m.tk); } rel(s, 'marrick', 2); dec(s, 'You made amends with Marrick by feeding ' + m.name + '.', 2); return { ok: true, msg: 'Marrick: "That is a start."' }; }
        if (o === 'seat') { rep(s, 4); rel(s, 'marrick', 1); flag(s, 'marrick_board'); return { ok: true, msg: 'Marrick: "One meeting a quarter. I will read the minutes."' }; }
        rel(s, 'marrick', -2); return { ok: true, msg: 'Marrick: "The game changed because you changed it."', bad: true };
      },
    });
    scene('bran-kept', {
      win: [72, 115], when: s => has(s, 'kept_brannock') && !has(s, 'bran_thanks'), make: s => build(s, 'bran-kept', { who: 'brannock', title: 'You kept it', def: 'leave', text: lines([
        'Ines Brannock asks you to the mill. The floor smells of oil and hot metal.', say('brannock', 'Two years. You kept your word. I told my board you would, and they laughed at me.'),
        say('brannock', 'I will say it to anyone who asks. That is worth more than a share price.')]),
      opts: [opt('seat', 'Ask her onto your board|Heat -10, reputation +5, Brannock +1.', 0), opt('leave', 'Thank her and leave|Reputation +2, Brannock +1.', 0)] }),
      go: (s, c, o) => { flag(s, 'bran_thanks'); rel(s, 'brannock', 1); if (o === 'seat') { heat(s, -10); rep(s, 5); return { ok: true, msg: 'Brannock: "Mondays. Not Fridays. Fridays I am on the floor."', good: true }; } rep(s, 2); return { ok: true, msg: 'Brannock: "Then thank me with the next two years."' }; },
    });
    scene('bran-broke', {
      win: [60, 118], when: s => has(s, 'broke_brannock') && !has(s, 'bran_letter'), make: s => build(s, 'bran-broke', { who: 'brannock', title: 'A broken promise, in print', def: 'quiet', text: lines([
        'A letter from Ines Brannock, printed in The Ledger. Four paragraphs. No adjectives.', say('brannock', 'He gave me his word. I wanted people to know what it is worth.'), 'Your reputation takes a hit.']),
      opts: [opt('apology', 'Apologise in public and fund the laid-off|Costs 3% of net worth. Reputation +4.', 0), opt('crash', 'Blame the crash|Reputation -2. A reporter may find the lie.', 2), opt('quiet', 'Say nothing|Nothing else moves.', 0)] }),
      go: (s, c, o) => {
        flag(s, 'bran_letter'); rep(s, -4);
        if (o === 'apology') { pay(s, sz(s, 0.03, 0.3)); rep(s, 4); rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow: "It is not nothing. It is not enough."' }; }
        if (o === 'crash') { rep(s, -2); if (E.rnd(s) < 0.4) { heat(s, 10); rel(s, 'farrow', -2); return { ok: true, msg: 'Farrow: "The crash hit everyone. Not everyone cut four hundred jobs."', bad: true }; } return { ok: true, msg: 'The excuse holds. For now.' }; }
        return { ok: true, msg: 'You say nothing. The silence is read.' };
      },
    });
    scene('abara-inquiry', {
      win: [30, 118], when: s => D(s).heat >= HEAT_INQUIRY && s.t - D(s).lastInq >= INQUIRY_GAP && !D(s).hearing, make: s => build(s, 'abara-inquiry', { who: 'abara', title: 'The inquiry', def: 'fight', dueIn: 3, text: lines([
        'Ruth Abara\'s letter is two pages. It names three of your deals and asks for "all communications".',
        say('abara', D(s).stats.vowsBroken ? 'You broke your word to people who relied on it. That sets a pattern. Patterns interest me.' : D(s).mem.cuts >= 3 ? 'Layoffs, then dividends. My staff think the pattern is control by another name.' : 'My staff say you are building a position that looks like control by another name.'),
        say('abara', 'I can close this in a month or open it for three years. Mostly your choice.')]),
      opts: [opt('coop', 'Cooperate fully|Heat -25, reputation +3, Abara +2.' + (has(s, 'club_kest') ? ' Names Kest\'s club deal: Kest -3.' : ''), 0), opt('fine', 'Settle with a fine|Costs 3% of net worth. Heat -30. Reputation -2.', 1), opt('fight', 'Fight it with lawyers|Costs 1.5% of net worth. Heat holds. Abara -2.', 2)] }),
      go: (s, c, o) => {
        D(s).lastInq = s.t;
        if (o === 'coop') { heat(s, -25); rep(s, 3); rel(s, 'abara', 2); flag(s, 'abara_coop'); if (has(s, 'club_kest')) rel(s, 'kest', -3); dec(s, 'You cooperated fully with the regulator.', 3); return { ok: true, msg: 'Abara: "This is how it should be done."', good: true }; }
        if (o === 'fine') { pay(s, sz(s, 0.03, 0.3)); heat(s, -30); rep(s, -2); return { ok: true, msg: 'Abara: "Paid and closed. You are not a saint. That was never the standard."' }; }
        pay(s, sz(s, 0.015, 0.2)); rel(s, 'abara', -2); flag(s, 'abara_fought'); dec(s, 'You fought the regulator with lawyers.', 3); return { ok: true, msg: 'Abara: "Then we will see each other often."', bad: true };
      },
    });
    scene('abara-hearing', {
      win: [30, 119], when: s => D(s).heat >= HEAT_HEARING && !D(s).hearing, make: s => { D(s).hearing = true; return build(s, 'abara-hearing', { who: 'abara', title: 'A formal hearing', def: 'plead', dueIn: 3, text: lines([
        'A formal hearing at the Competition Commission. Ruth Abara reads the charges in a level voice.', say('abara', 'Your holdings, your conduct, your statements to this office. I have enough for a finding.'), 'Heat has reached ' + Math.round(D(s).heat) + '.']),
      opts: [opt('plead', 'Plead and pay a fine|Costs 8% of net worth. Heat falls to 45. Reputation -8.', 0), opt('fight', 'Fight it|45% you win and heat falls to 40. Otherwise you are barred from taking over companies for 18 months and disgraced.', 2)] }); },
      go: (s, c, o) => {
        if (o === 'plead') { pay(s, sz(s, 0.08, 0.5)); D(s).heat = 45; rep(s, -8); flag(s, 'abara_coop'); return { ok: true, msg: 'Abara: "Accepted. Do not come back."' }; }
        if (E.rnd(s) < 0.45) { D(s).heat = 40; rep(s, -3); flag(s, 'abara_fought'); return { ok: true, msg: 'The panel disagrees with Abara. She looks at you for a long time.', good: true }; }
        D(s).barred = s.t + 18; flag(s, 'disgraced'); rep(s, -15); D(s).heat = 50; dec(s, 'You lost your hearing at the Competition Commission.', 6); return { ok: true, msg: 'The panel finds against you. You are barred for eighteen months.', bad: true };
      },
    });
    scene('marrick-back', {
      win: [98, 114], when: s => D(s).rel.marrick >= 2, make: s => build(s, 'marrick-back', { who: 'marrick', title: 'Marrick steps back', def: 'decline', text: lines([
        'Marrick is thinner. She has brought a folder, the same kind as ten years ago.', say('marrick', 'My doctor says rest. I say pass it on. Marrick & Co still has a name that opens doors, and a few enemies.'), say('marrick', 'You can have it. It comes with the enemies.')]),
      opts: [opt('accept', 'Accept her firm|Cash +6% of net worth, reputation +4, heat +8, Kest -2. You carry her name.', 1), opt('buy', 'Buy her out at a fair price|Costs 5% of net worth. Reputation +2. No strings.', 0), opt('decline', 'Decline|Marrick -1.', 0)] }),
      can: (s, c, o) => (o === 'buy' && s.cash < sz(s, 0.05, 0.5) ? 'Not enough cash.' : null),
      go: (s, c, o) => {
        if (o === 'accept') { s.cash += r2(sz(s, 0.06, 0.5)); rep(s, 4); heat(s, 8); rel(s, 'kest', -2); flag(s, 'heir'); dec(s, 'You inherited Marrick & Co and her name.', 5); return { ok: true, msg: 'Marrick: "Do not use my name for anything you would not do yourself."' }; }
        if (o === 'buy') { pay(s, sz(s, 0.05, 0.5)); rep(s, 2); rel(s, 'marrick', 1); return { ok: true, msg: 'Marrick: "Honest. Clean. Boring. Good."' }; }
        rel(s, 'marrick', -1); return { ok: true, msg: 'Marrick: "I understand. I do not like it."' };
      },
    });
    scene('kest-last', {
      win: [100, 116], make: s => {
        const t = pickTarget(s, { min: 40, reach: true }); if (!t) return null;
        const px = r2(t.price * 1.2), k = D(s);
        return build(s, 'kest-last', { who: 'kest', tk: t.tk, title: 'Kest\'s last stand', def: 'settle', data: { px: px }, text: lines([
          'Kest looks older. He has not come for a fight at lunch. He has come to your office.',
          say('kest', 'I am worth ' + money(k.riv.kest) + ' and I am tired. One last fight. ' + t.name + '. You or me, ' + px.toFixed(2) + ' a share.'),
          k.mem.bluffsBy.kest ? say('kest', 'I know your tricks. You bluffed me ' + plural(k.mem.bluffsBy.kest, 'time', 'times') + '. I counted.') : has(s, 'kest_ally') ? say('kest', 'You backed me once. Back me again.') : null]),
        opts: [opt('duel', 'Fight him: bidding duel|His bid is on the table. Top it.', 2), opt('settle', 'Settle: shake hands and split|Cash +3% of net worth. Kest +3.', 0), opt('yield', 'Let him have it|Kest wins. Reputation +2.', 0)] });
      },
      can: (s, c, o) => { const t = E.co(s, c.tk); if (o === 'duel' && (!t || H.blocked(s, t) || H.maxPx(s, t, 'max') < c.data.px * 1.03)) return 'You cannot afford to top him.'; return null; },
      go: (s, c, o) => {
        const t = E.co(s, c.tk);
        if (o === 'duel') { t.undist = t.undist > 0 ? t.undist : t.price; t.price = r2(c.data.px * 0.96); return H.startDuel(s, c.tk, 'Aurelio Kest', c.data.px); }
        if (o === 'settle') { s.cash += r2(sz(s, 0.03, 0.3)); rel(s, 'kest', 3); dec(s, 'You shook hands with Kest and split the last deal.', 2); return { ok: true, msg: 'Kest: "I never thought I would say it. Thank you."' }; }
        if (t) E.rivalTakesPrivate(s, c.tk, 'Aurelio Kest', c.data.px); D(s).riv.kest *= 1.12; rep(s, 2); return { ok: true, msg: 'Kest: "You are being kind. I do not like it."' };
      },
    });
    scene('hale-last', {
      win: [104, 117], when: s => mine(s).length >= 1, make: s => {
        const c = mine(s)[0], px = r2(c.price * 1.15);
        return build(s, 'hale-last', { who: 'hale', tk: c.tk, title: 'Hale-Okoro\'s last offer', def: 'refuse', data: { px: px }, text: lines([
          'Verity Hale-Okoro comes alone this time. She puts a one-page term sheet on your desk.', say('hale', c.name + '. Fifteen percent over market. I have modelled your life\'s work down to the decimal.'),
          has(s, 'hale_refused') ? say('hale', 'You refused me before. My model said you would. It also said you would regret it.') : has(s, 'sold_hale') ? say('hale', 'You sold to me once at a fair price. I like people who can be priced.') : null]),
        opts: [opt('sell', 'Sell it all|Cash at +15%. Hale-Okoro +1. Breaks any word you gave there.', 1), opt('refuse', 'Refuse and keep building|Hale-Okoro -1.', 0)] });
      },
      go: (s, c, o) => {
        const x = E.co(s, c.tk);
        if (o === 'sell' && x) { H.vowBreakOnSale(s, x); const got = E.rivalTakesPrivate(s, c.tk, 'Verity Hale-Okoro', c.data.px); rel(s, 'hale', 1); flag(s, 'sold_hale'); D(s).mem.sold.hale++; dec(s, 'You sold ' + x.name + ' to Hale-Okoro at the end.', 3); return { ok: true, msg: 'Hale-Okoro pays ' + money(got) + '. "Correct again."' }; }
        rel(s, 'hale', -1); flag(s, 'hale_refused'); return { ok: true, msg: 'Hale-Okoro: "My model gave that sixty percent."' };
      },
    });


    // ===== additional branching arc scenes & late-game sinks =====
    scene('kest-raid-1', {
      win: [34, 88], when: s => !D(s).used['kest-raid-1'] && !!pickTarget(s, { min: 25, reach: true }),
      make: s => {
        const held = pickTarget(s, { min: 25, held: true, reach: true }), t = held || pickTarget(s, { min: 25, reach: true });
        if (!t) return null;
        const bt = getMod(s, 'bankTight'), px = r2(t.price * (bt ? 1.14 : 1.18));
        const modNote = bt ? 'Tight credit (' + bt.src.replace(/_/g, ' ') + ') trims his bid financing to ' + px.toFixed(2) + '.' : '';
        return build(s, 'kest-raid-1', { who: 'kest', tk: t.tk, title: 'Kest opens a bear raid', def: 'split', data: { px: px, held: E.shares(s, t.tk) > 0, tight: !!bt }, text: lines([
          V.pick(s, 'arc.kest.raid1', { co: t.name }), modNote,
          say('kest', 'I have ' + px.toFixed(2) + ' on the table for ' + t.name + '. Fight me for it, split it, or take the cheque.')]),
        opts: [
          opt('duel', 'Counter-duel for ' + t.name + '|Contest Kest round by round above ' + px.toFixed(2) + '.', 2),
          opt('defend', 'White-knight defence|Buy a 6% block now. Kest -2, Reputation +2.', 1),
          opt('split', 'Negotiate a truce and step aside|Costs nothing. Kest +1.', 0),
        ] });
      },
      can: (s, c, o) => { const t = E.co(s, c.tk); if (o === 'duel' && (!t || H.blocked(s, t) || H.maxPx(s, t, 'max') < c.data.px * 1.03)) return 'You cannot afford to top him.'; if (o === 'defend' && s.cash < 0.8) return 'Not enough cash.'; return null; },
      go: (s, c, o) => {
        const t = E.co(s, c.tk); flag(s, 'kest_raid_done');
        if (o === 'duel' && t) { t.undist = t.undist > 0 ? t.undist : t.price; t.price = r2(c.data.px * 0.96); rel(s, 'kest', -2); dec(s, 'You met Kest\'s bear raid on ' + t.name + ' head-on.', 3); return H.startDuel(s, c.tk, 'Aurelio Kest', c.data.px); }
        if (o === 'defend' && t) { const sp = H.buyAmount(s, c.tk, 0.06 * nav(s)); t.defence = Math.min(0.45, t.defence + 0.08); rep(s, 2); rel(s, 'kest', -2); flag(s, 'kest_defended'); dec(s, 'You stepped in as white knight at ' + t.name + '.', 3); return { ok: true, msg: 'You put ' + money(sp) + ' into ' + t.name + ' and stiffen its board.', good: true }; }
        rel(s, 'kest', 1); flag(s, 'kest_split'); return { ok: true, msg: 'Kest: "Sensible. We will divide the next one too."' };
      },
    });
    scene('kest-raid-2', {
      win: [58, 108], when: s => has(s, 'kest_raid_done') && !D(s).used['kest-raid-2'],
      make: s => build(s, 'kest-raid-2', { who: 'kest', title: 'After the raid', def: 'cool', text: lines([
        V.pick(s, 'arc.kest.raid2', { co: 'the last deal' }),
        has(s, 'kest_defended') ? say('kest', 'You cost me a month. I respect a clean block.') : say('kest', 'No hard feelings. Only numbers.')]),
      opts: [
        opt('pact', 'Agree a non-aggression truce|Lowers rival pressure for a year. Kest +2, Heat +3.', 1),
        opt('feud', 'Keep the feud open|Reputation +2. Kest -2, rivals stay sharp.', 2),
        opt('cool', 'Leave it polite and uncommitted|Nothing changes.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'pact') { rel(s, 'kest', 2); heat(s, 3); setMod(s, 'rivalAggro', { v: -0.15, until: s.t + 12, src: 'kest_truce' }); return { ok: true, msg: 'Kest: "Twelve months of quiet. Do not waste them."' }; }
        if (o === 'feud') { rel(s, 'kest', -2); rep(s, 2); setMod(s, 'rivalAggro', { v: 0.15, until: s.t + 12, src: 'kest_feud' }); return { ok: true, msg: 'Kest: "Good. I prefer clear enemies."' }; }
        return { ok: true, msg: 'You shake hands and keep your own counsel.' };
      },
    });

    scene('hale-accum-1', {
      win: [18, 66], when: s => !D(s).used['hale-accum-1'] && !!pickTarget(s, { min: 25, max: 700, reach: true }),
      make: s => {
        const t = pickTarget(s, { min: 25, max: 700, reach: true }); if (!t) return null;
        const px = r2(t.price * 1.12);
        return build(s, 'hale-accum-1', { who: 'hale', tk: t.tk, title: 'Hale-Okoro builds a toe-hold', def: 'watch', data: { px: px }, text: lines([
          V.pick(s, 'arc.hale.accum1', { co: t.name }),
          say('hale', 'My model values ' + t.name + ' above the tape. Move first, co-invest, or let me price it.')]),
        opts: [
          opt('preempt', 'Pre-emptive board approach|Open a boardroom meeting for ' + t.name + '.', 2),
          opt('joint', 'Take a 6% stake alongside her|Costs ~6% of net worth. Hale-Okoro +2.', 1),
          opt('watch', 'Watch her move|Costs nothing. Hale-Okoro neutral.', 0),
        ] });
      },
      can: (s, c, o) => { const t = E.co(s, c.tk); if (o === 'preempt') return !t ? 'No longer available.' : H.meetBlock(s, t); if (o === 'joint' && s.cash < 0.8) return 'Not enough cash.'; return null; },
      go: (s, c, o) => {
        const t = E.co(s, c.tk); flag(s, 'hale_accum_done');
        if (o === 'preempt' && t) { rel(s, 'hale', -1); dec(s, 'You moved ahead of Hale-Okoro at ' + t.name + '.', 3); return H.startMeeting(s, c.tk, 'approach'); }
        if (o === 'joint' && t) { const sp = H.buyAmount(s, c.tk, 0.06 * nav(s)); rel(s, 'hale', 2); flag(s, 'hale_joint'); dec(s, 'You co-invested with Hale-Okoro in ' + t.name + '.', 2); return { ok: true, msg: 'You put ' + money(sp) + ' alongside Hale Quant. "Clean execution."', good: true }; }
        return { ok: true, msg: 'Hale-Okoro keeps buying in quiet blocks.' };
      },
    });
    scene('hale-accum-2', {
      win: [46, 98], when: s => has(s, 'hale_accum_done') && !D(s).used['hale-accum-2'],
      make: s => build(s, 'hale-accum-2', { who: 'hale', title: 'Hale Quant reprices the sector', def: 'pass', text: lines([
        V.pick(s, 'arc.hale.accum2', { co: 'the sector' }),
        has(s, 'hale_joint') ? say('hale', 'Your sizing matched my model. I am offering a standstill in one sector.') : say('hale', 'Compete cleanly and we both make money.')]),
      opts: [
        opt('swap', 'Share screening notes|Reputation +2, Hale-Okoro +2. Slight heat +2.', 1),
        opt('pass', 'Keep your own book|Nothing changes.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'swap') { rel(s, 'hale', 2); rep(s, 2); heat(s, 2); flag(s, 'hale_ally'); return { ok: true, msg: 'Hale-Okoro: "Logged. Expect fewer collisions from my desk."', good: true }; }
        return { ok: true, msg: 'Hale-Okoro nods once and closes her folder.' };
      },
    });
    scene('hale-quant-2', {
      win: [66, 106], when: s => (has(s, 'sold_hale') || D(s).used['hale-offer']) && !D(s).used['hale-quant-2'],
      make: s => build(s, 'hale-quant-2', { who: 'hale', title: 'Hale-Okoro\'s research pact', def: 'decline', text: lines([
        V.pick(s, 'arc.hale.quant2'),
        say('hale', 'Predictable counterparties lower my cost of capital. Are you one?')]),
      opts: [
        opt('agree', 'Agree to the research swap|Hale-Okoro +2, Reputation +2.', 1),
        opt('decline', 'Decline politely|Costs nothing.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'agree') { rel(s, 'hale', 2); rep(s, 2); flag(s, 'hale_ally'); return { ok: true, msg: 'Hale-Okoro: "Efficient. You will see it in my bids."' }; }
        return { ok: true, msg: 'Hale-Okoro: "Understood. Back to the tape."' };
      },
    });

    scene('lind-split-1', {
      win: [28, 76], when: s => !D(s).used['lind-split-1'] && (!!E.co(s, 'VARG') || !!pickTarget(s, { min: 20, max: 500, reach: true })),
      make: s => {
        const taken = H.activeTk(s); const t = (!taken['VARG'] && E.co(s, 'VARG')) || pickTarget(s, { min: 20, max: 500, reach: true }); if (!t) return null;
        return build(s, 'lind-split-1', { who: 'lind', tk: t.tk, title: 'The Lindqvist brothers split', def: 'stay', text: lines([
          V.pick(s, 'arc.lind.split1', { co: t.name }),
          say('lind', 'Henrik wants more debt. Soren wants out. Pick a brother or buy the cast-off.')]),
        opts: [
          opt('board', 'Back Soren in the boardroom|Open a board meeting for ' + t.name + '.', 2),
          opt('buy', 'Buy the cast-off block (~7% of net worth)|Discounted entry. Lindqvists +1.', 1),
          opt('stay', 'Stay out of a family fight|Costs nothing.', 0),
        ] });
      },
      can: (s, c, o) => { const t = E.co(s, c.tk); if (o === 'board') return !t ? 'No longer available.' : H.meetBlock(s, t); if (o === 'buy' && s.cash < 0.8) return 'Not enough cash.'; return null; },
      go: (s, c, o) => {
        const t = E.co(s, c.tk); flag(s, 'lind_split_done');
        if (o === 'board' && t) { rel(s, 'lind', -1); dec(s, 'You stepped into the Lindqvist brothers\' split over ' + t.name + '.', 3); return H.startMeeting(s, c.tk, 'approach'); }
        if (o === 'buy' && t) { t.price = r2(t.price * 0.94); const sp = H.buyAmount(s, c.tk, 0.07 * nav(s)); rel(s, 'lind', 1); flag(s, 'lind_castoff'); return { ok: true, msg: 'You pick up ' + money(sp) + ' of ' + t.name + ' at a 6% split discount.', good: true }; }
        return { ok: true, msg: 'The brothers shout across the room without you.' };
      },
    });
    scene('lind-split-2', {
      win: [54, 102], when: s => has(s, 'lind_split_done') && !D(s).used['lind-split-2'],
      make: s => build(s, 'lind-split-2', { who: 'lind', title: 'Two desks in Stockholm', def: 'pass', text: lines([
        V.pick(s, 'arc.lind.split2', { co: 'their flagship' }),
        say('lind', 'Soren is running a smaller, calmer book now. Henrik still loves leverage.')]),
      opts: [
        opt('ally', 'Give Soren first look on non-core sales|Lindqvists +2, Reputation +1.', 0),
        opt('pass', 'Keep your distance|Nothing changes.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'ally') { rel(s, 'lind', 2); rep(s, 1); return { ok: true, msg: 'Soren: "You were the only adult in the room."' }; }
        return { ok: true, msg: 'You let both brothers find their own bankers.' };
      },
    });
    scene('lind-after', {
      win: [64, 108], when: s => D(s).lindBust && D(s).used['lind-fall'] && !D(s).used['lind-after'],
      make: s => build(s, 'lind-after', { who: 'lind', title: 'The Lindqvist workout', def: 'pass', text: lines([
        V.pick(s, 'arc.lind.after'),
        has(s, 'bailed_lind') ? say('lind', 'You lent when nobody else picked up the phone. Here is a quiet thank-you.') : say('lind', 'The creditors are clearing the last of our paper.')]),
      opts: [
        opt('fee', 'Collect the workout advisory fee|Small cash gain (~1.5% of net worth) if you helped; otherwise +1 Reputation.', 0),
        opt('pass', 'Move on|Nothing changes.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'fee') {
          if (has(s, 'bailed_lind')) { const got = r2(Math.min(2.0, sz(s, 0.015, 0.3))); s.cash += got; rel(s, 'lind', 1); return { ok: true, msg: 'The workout pays you ' + money(got) + ' in advisory fees.', good: true }; }
          rep(s, 1); return { ok: true, msg: 'Creditors note your clean conduct during the workout.' };
        }
        return { ok: true, msg: 'You close the file on the brothers.' };
      },
    });

    scene('quist-review', {
      win: [20, 68], when: s => !D(s).used['quist-review'],
      make: s => {
        const bt = getMod(s, 'bankTight'), clean = !D(s).mem.calls && D(s).stats.vowsBroken === 0;
        const modNote = bt ? 'Credit tightening (' + bt.src.replace(/_/g, ' ') + ') puts the committee on edge.' : '';
        return build(s, 'quist-review', { who: 'quist', title: 'Aldane Bank credit committee', def: 'steady', data: { clean: clean, tight: !!bt }, text: lines([
          V.pick(s, 'arc.quist.review'), modNote,
          clean ? say('quist', 'Your file is clean so far. Keep it that way and the committee rewards you.') : say('quist', 'The committee has questions about your leverage and promises.')]),
        opts: [
          opt('open', 'Open your books to the committee|Reputation +2, Quist +2. Slight fee (0.4% of net worth).', 0),
          opt('push', 'Push for a higher ceiling now|Quist -1, Heat +2. Tests the bank.', 2),
          opt('steady', 'Submit the standard quarterly sheet|Costs nothing.', 0),
        ] });
      },
      go: (s, c, o) => {
        flag(s, 'quist_reviewed');
        if (o === 'open') { const fee = r2(Math.min(0.8, sz(s, 0.004, 0.1))); pay(s, fee); rel(s, 'quist', 2); rep(s, 2); flag(s, 'quist_preferred'); return { ok: true, msg: 'Quist: "Transparent. I will remember that when the cycle turns."', good: true }; }
        if (o === 'push') { rel(s, 'quist', -1); heat(s, 2); return { ok: true, msg: 'Quist: "Ambition is not collateral."' }; }
        return { ok: true, msg: 'Quist files your quarterly sheet without comment.' };
      },
    });
    scene('quist-terms', {
      win: [52, 100], when: s => has(s, 'quist_reviewed') && !D(s).used['quist-terms'],
      make: s => {
        const pref = has(s, 'quist_preferred') && !D(s).mem.calls;
        return build(s, 'quist-terms', { who: 'quist', title: pref ? 'The preferred line' : 'Tighter covenants', def: 'accept', data: { pref: pref }, text: lines([
          V.pick(s, 'arc.quist.terms'),
          pref ? say('quist', 'You kept your books clean. Aldane Bank is trimming your spread by a fifth of a point.') : say('quist', 'The committee wants tighter reporting until your leverage drops.')]),
        opts: [
          opt('accept', pref ? 'Sign the preferred line|Permanent -0.2% loan spread. Quist +1.' : 'Accept the reporting covenant|Quist +1, Reputation +1.', 0),
          opt('repay', 'Pay down 25% of your loan now|Shows discipline. Quist +2.', 0),
        ] });
      },
      can: (s, c, o) => (o === 'repay' && (s.loan < 0.5 || s.cash < 0.5) ? 'No loan or cash to pay down.' : null),
      go: (s, c, o) => {
        if (o === 'repay') { const p = Math.min(s.cash, s.loan * 0.25); E.repay(s, p); rel(s, 'quist', 2); rep(s, 1); return { ok: true, msg: 'You pay down ' + money(p) + '. Quist: "Noted."', good: true }; }
        if (c.data.pref) { s.loanAdj = r3((s.loanAdj || 0) - 0.002); rel(s, 'quist', 1); flag(s, 'stayed_dry'); return { ok: true, msg: 'Quist signs the preferred sheet. Your borrowing rate drops 0.2%.', good: true }; }
        rel(s, 'quist', 1); rep(s, 1); return { ok: true, msg: 'Quist: "Sensible. Keep the numbers clean."' };
      },
    });

    scene('farrow-tip', {
      win: [38, 92], when: s => !D(s).used['farrow-tip'],
      make: s => build(s, 'farrow-tip', { who: 'farrow', title: 'Off the record with Farrow', def: 'decline', text: lines([
        V.pick(s, 'arc.farrow.tip'),
        say('farrow', 'Give me one verifiable fact on a rival\'s debt and I will keep your name out of the lead.')]),
      opts: [
        opt('leak', 'Feed her the rival\'s debt figures|Rival slows; Farrow +2, Heat +4 and heat drift for 10 months.', 2),
        opt('access', 'Grant an on-the-record desk interview|Reputation +3, Farrow +1.', 0),
        opt('decline', 'Decline to comment|Costs nothing.', 0),
      ] }),
      go: (s, c, o) => {
        if (o === 'leak') { D(s).mem.leaks++; rel(s, 'farrow', 2); heat(s, 4); setMod(s, 'heatDrift', { v: 0.7, until: s.t + 10, src: 'farrow_leak' }); D(s).riv.kest *= 0.94; dec(s, 'You fed Farrow off-the-record debt figures on a rival.', 3); return { ok: true, msg: 'The Ledger runs the piece Tuesday. Rival financing slows, and Abara\'s desk clips the page.' }; }
        if (o === 'access') { rep(s, 3); rel(s, 'farrow', 1); return { ok: true, msg: 'Farrow writes a sharp, fair column on your operating discipline.', good: true }; }
        return { ok: true, msg: 'Farrow closes her notebook. "No comment is still a quote."' };
      },
    });

    scene('macro-warn', {
      win: [26, 72], when: s => D(s).macro && D(s).macro.foreshadowed && !D(s).macro.triggered && !D(s).used['macro-warn'],
      make: s => {
        const m = D(s).macro, sec = SEC_NAMES[m.sector || 'IND'] || 'Industrials';
        return build(s, 'macro-warn', { who: 'quist', title: 'Storm on the tape', def: 'hold', text: lines([
          V.pick(s, 'macro.warn.' + m.primary, { sec: sec }),
          say('marrick', 'You cannot stop the weather. You can check your roof before it rains.')]),
        opts: [
          opt('trim', 'Pay down 30% of your loan now|Builds headroom before the shock hits. Quist +1.', 0),
          opt('hold', 'Hold your positions and watch|Costs nothing.', 1),
        ] });
      },
      can: (s, c, o) => (o === 'trim' && (s.loan < 0.5 || s.cash < 0.5) ? 'No loan or cash to pay down.' : null),
      go: (s, c, o) => {
        if (o === 'trim') { const p = Math.min(s.cash, s.loan * 0.3); E.repay(s, p); rel(s, 'quist', 1); return { ok: true, msg: 'You pay down ' + money(p) + ' ahead of the turn.', good: true }; }
        return { ok: true, msg: 'Marrick: "Then watch the covenants."' };
      },
    });
    scene('macro-hit', {
      win: [32, 86], when: s => D(s).macro && D(s).macro.triggered && !D(s).used['macro-hit'],
      make: s => {
        const m = D(s).macro, sec = SEC_NAMES[m.sector || 'IND'] || 'Industrials';
        return build(s, 'macro-hit', { who: 'marrick', title: 'The shock arrives', def: 'steady', text: lines([
          V.pick(s, 'macro.hit.' + m.primary, { sec: sec }),
          say('marrick', 'Every balance sheet is being graded today. Keep your nerve.')]),
        opts: [
          opt('hedge', 'Pay 1% of net worth for defensive counsel & liquidity review|Reputation +2, Heat -5.', 0),
          opt('steady', 'Ride it out with cash on hand|Costs nothing.', 0),
        ] });
      },
      go: (s, c, o) => {
        if (o === 'hedge') { const cost = r2(Math.min(1.5, sz(s, 0.01, 0.2))); pay(s, cost); rep(s, 2); heat(s, -5); return { ok: true, msg: 'You spend ' + money(cost) + ' tightening governance through the storm.' }; }
        return { ok: true, msg: 'You sit tight and wait for forced sellers.' };
      },
    });

    scene('sink-defence', {
      win: [56, 114], when: s => s.t >= 58 && mine(s).length >= 1 && Math.max(D(s).riv.kest, D(s).riv.hale, D(s).riv.lind) >= 48 && s.t - ((D(s).sinks && D(s).sinks.lastDefence) || -99) >= 36 && nav(s) >= 50,
      make: s => {
        const fee = r2(Math.min(2.5, Math.max(0.4, 0.01 * nav(s))));
        return build(s, 'sink-defence', { who: 'quist', title: 'Defensive advisory retainer', def: 'refuse', data: { fee: fee }, text: lines([
          V.pick(s, 'sink.defence', { amt: money(fee) }),
          say('quist', V.pick(s, 'sink.defence.quist'))]),
        opts: [
          opt('pay', 'Pay the ' + money(fee) + ' defence retainer|Deters hostile rival bids for 12 months. Reputation +1.', 0),
          opt('refuse', 'Save the cash and fight any bids|Costs nothing now. Rivals press harder for 12 months.', 1),
        ] });
      },
      can: (s, c, o) => (o === 'pay' && s.cash < c.data.fee ? 'Not enough cash.' : null),
      go: (s, c, o) => {
        const d = D(s); if (d.sinks) d.sinks.lastDefence = s.t;
        if (o === 'pay') {
          const paid = pay(s, c.data.fee);
          if (d.sinks) d.sinks.totalPaid = r2((d.sinks.totalPaid || 0) + paid);
          rep(s, 1); setMod(s, 'rivalAggro', { v: -0.20, until: s.t + 12, src: 'defence_retainer' });
          E.news(s, 'info', 'Defensive advisory retainer paid: ' + money(paid) + ' (12-month rival deterrence).');
          return { ok: true, msg: V.pick(s, 'sink.defence.paid', { amt: money(paid) }), good: true };
        }
        setMod(s, 'rivalAggro', { v: 0.20, until: s.t + 12, src: 'undefended_fund' });
        return { ok: true, msg: 'You keep your cash. Competing desks take note.' };
      },
    });

    // ---------- director ----------
    function ensureChapter(s) {
      const d = D(s), ch = chOf(s.t);
      // close the old chapter, open the new one
      // Chapters 1 and 2 ask the player to "reach" a number. Reaching it at any point in the chapter counts,
      // so a dip in the closing month does not take back a goal the screen already ticked.
      d.ever = d.ever || {};
      if (d.ch <= 1 && goal(s, d.ch).pass) d.ever[d.ch] = 1;
      while (d.ch < ch) { d.goals[d.ch] = !!d.ever[d.ch] || goal(s, d.ch).pass; d.ch++; startChapter(s, d.ch); }
      if (!d.opened[ch]) { d.opened[ch] = 1; const c = SC['open' + ch].make(s); if (c) { H.addCard(s, c, ch === 0); flagKind(s, c); } }
      const closeAt = (ch + 1) * CH_MONTHS - (ch === CH_COUNT - 1 ? 3 : 2);
      if (!d.closed[ch] && s.t >= closeAt) { d.closed[ch] = 1; const c = SC['close' + ch].make(s); if (c) { H.addCard(s, c); flagKind(s, c); } }
    }
    function flagKind(s, c) { D(s).lastStory = s.t; }
    function pending(s) { return D(s).inbox.some(c => c.kind === 'story' || c.kind === 'chapter'); }
    function director(s) {
      const d = D(s); if (!d.director) upgrade(s);
      const dir = d.director, n = Math.max(E.nav(s), 1), lim = Math.max(E.loanLimit(s), 1);
      const cashShare = clamp(s.cash / n, 0, 1);
      const levRatio = clamp(s.loan / lim, 0, 1.5);
      const heatRatio = clamp(d.heat / 130, 0, 1);
      const dd = d.hw > 0 ? clamp((d.hw - n) / d.hw, 0, 1) : 0;
      const base0 = (s.navHist && s.navHist[0]) || 20;
      const mom = clamp(Math.log(n / (base0 * Math.exp(0.021 * s.t))), -1, 1);
      let maxSec = 0; E.SECTORS.forEach(x => { const sh = E.sectorShare(s, x.id); if (sh > maxSec) maxSec = sh; });
      const dry = clamp((s.t - dir.lastDecisionT) / DRY_SPELL_CAP, 0, 1);
      const streak = clamp((d.streak || 0) / 3, 0, 1);
      const raw = 0.25 * levRatio + 0.20 * heatRatio + 0.20 * dd + 0.15 * Math.max(0, mom) + 0.10 * (1 - cashShare) + 0.10 * maxSec - 0.10 * streak + 0.05 * dry;
      dir.tension = r3(clamp(raw, 0, 1));
      if (s.t - dir.lastSevereT < SEVERE_COOLDOWN) dir.phase = 'relief';
      else if (dir.tension >= 0.62 || s.reg === 'CRUNCH' || s.reg === 'REC') dir.phase = 'peak';
      else if (dir.tension >= 0.28 || s.t >= 24) dir.phase = 'build';
      else dir.phase = 'calm';
      return dir;
    }
    const SEVERE_SCENES = { 'abara-hearing': 1, 'kest-raid-1': 1 };
    function arcAllowed(s, id) {
      const owner = ARC_BEAT_OWNER[id];
      if (!owner) return true;
      const plan = (D(s).arcs && D(s).arcs.plan) || [];
      return plan.indexOf(owner) >= 0;
    }
    function schedule(s) {
      const d = D(s), dir = d.director || { phase: 'build', tension: 0.3 };
      if (pending(s) || s.t - d.lastStory < STORY_GAP) return false;
      const inRelief = dir.phase === 'relief';
      const ids = Object.keys(SC).filter(id => {
        const sc = SC[id];
        if (!sc.win || d.used[id]) return false;
        if (s.t < sc.win[0] || s.t > sc.win[1]) return false;
        if (!arcAllowed(s, id)) return false;
        if (inRelief && SEVERE_SCENES[id]) return false;
        return !sc.when || sc.when(s);
      });
      if (!ids.length) return false;
      const urgent = ids.filter(id => SC[id].win[1] - s.t <= 4 || id === 'abara-hearing' || id === 'abara-inquiry' || id === 'macro-warn' || id === 'macro-hit');
      const chance = clamp(STORY_CHANCE + (dir.phase === 'build' ? 0.10 : dir.phase === 'relief' ? -0.10 : 0), 0.35, 0.85);
      if (!urgent.length && !needsDecision(s) && E.rnd(s) >= chance) return false;
      const pool = urgent.length ? urgent : ids;
      const id = pool[Math.floor(E.rnd(s) * pool.length)];
      const card = SC[id].make(s);
      if (!card) return false;
      if (id !== 'sink-defence') d.used[id] = 1;
      const owner = ARC_BEAT_OWNER[id];
      if (owner && d.arcs) { d.arcs.active[owner] = { beat: id, t: s.t }; }
      H.addCard(s, card); d.lastStory = s.t; noteDecision(s);
      if (id === 'abara-hearing') noteSevere(s);
      return true;
    }
    function runComplianceSink(s) {
      const d = D(s), n = E.nav(s);
      if (s.t < 54 || n < 50) return;
      if (!d.sinks) d.sinks = { lastCompliance: -99, lastDefence: -99, totalPaid: 0 };
      if (s.t - d.sinks.lastCompliance < 24) return;
      d.sinks.lastCompliance = s.t;
      const fee = r2(Math.min(1.5, Math.max(0.25, 0.005 * n + 0.00008 * d.heat * n)));
      const paid = pay(s, fee);
      if (paid > 0) {
        d.sinks.totalPaid = r2((d.sinks.totalPaid || 0) + paid);
        E.news(s, 'info', V.pick(s, 'sink.compliance', { amt: money(paid) }));
      }
    }
    function tick(s) {
      const d = D(s);
      if (!d.arcs || !d.director || !d.mods) upgrade(s);
      pruneMods(s);
      let add = -HEAT_DECAY;
      const hd = getMod(s, 'heatDrift'); if (hd) add += clamp(hd.v, -1, 1.5);
      if (getMod(s, 'bankTight') && d.heat >= 20) add += 0.35;
      E.SECTORS.forEach(x => { const sh = E.sectorShare(s, x.id); if (sh > HEAT_SECTOR) add += (sh - HEAT_SECTOR) * 4; });
      heat(s, add);
      if (s.stats.marginCalls > d.lastCalls) { d.lastCalls = s.stats.marginCalls; d.mem.calls++; V.record(s, { k: 'margin' }); rel(s, 'quist', -2); dec(s, 'The bank sold your shares in a margin call.', 4); noteSevere(s); }
      const n = Math.max(E.nav(s), 1), edge = { kest: 0.05, hale: 0.045, lind: 0.07 };
      KEYS.slice(2, 5).forEach(k => { if (k === 'lind' && d.lindBust) { d.riv.lind = Math.max(1, d.riv.lind * (1 + 0.002 * E.gauss(s))); return; } const gr = clamp(edge[k] + 0.06 * clamp(Math.log(n / d.riv[k]), -1.2, 1.2) + 0.05 * E.gauss(s), -0.15, 0.4); d.riv[k] = Math.max(1, d.riv[k] * (1 + gr / 12)); });
      runComplianceSink(s);
      director(s);
      ensureChapter(s);
      return schedule(s);
    }

    // ---------- card hooks ----------
    function can(s, card, o) { const sc = SC[card.sid]; return sc && sc.can ? sc.can(s, card, o) : null; }
    function resolve(s, card, o, lapsed) { const sc = SC[card.sid]; if (!sc) return { ok: true, msg: '' }; const r = sc.go(s, card, o); if (r && r.ok === false) return r; if (lapsed && r) r.msg = r.msg || ''; return r || { ok: true, msg: '' }; }
    function fuse(s, f) {
      if (f.kind === 'marrickDue') { const due = Math.min(s.cash, 2.4); s.cash -= due; if (due < 2.4) { rel(s, 'marrick', -2); rep(s, -2); H.note(s, 'bad', 'You could not repay Marrick in full. She says nothing, which is worse.'); } else H.note(s, 'info', 'You repay Marrick her ' + money(2.4) + ' with interest.'); return true; }
      if (f.kind === 'nordhal') { const n = E.co(s, 'NORD'); if (n) { n.price = r2(n.price * 1.25); n.boost += 0.03; } return true; }
      return false;
    }

    // ---------- memory hooks called by desk.js ----------
    const coName = (s, tk) => { const c = E.co(s, tk); return c ? c.name : 'a company'; };
    function onBluff(s, sc, won) { const d = D(s), k = RIVKEY[sc.rival]; V.record(s, { k: 'bluff', who: k, co: coName(s, sc.tk), won: !!won }); d.mem.bluffs++; if (k) d.mem.bluffsBy[k]++; d.rivals[sc.rival].bluffed = (d.rivals[sc.rival].bluffed || 0) + 1; if (won && d.mem.bluffs === 1) dec(s, 'You bluffed ' + SHORT[k] + ' and it worked.', 2); }
    function onDuelStart(s, sc) {
      const d = D(s), rv = d.rivals[sc.rival], k = RIVKEY[sc.rival]; sc.why = []; sc.hard = 0; d.mem.duelsVs[k]++;
      const c = coach(s, 'duel'); if (c) sc.coach = c;
      if (sc.first) return;
      const say2 = key => sc.why.push(SHORT[k] + ': "' + V.pick(s, key) + '"');
      const sayEv = () => { const l = V.react(s, k, { kinds: ['bluff', 'outbid'] }); sc.why.push(l || SHORT[k] + ': "' + V.pick(s, k + '.bluff', { co: 'that last duel', ch: 'an earlier chapter', n: rv.bluffed || 1 }) + '"'); };
      if (k === 'kest') {
        if (rv.bluffed) { sc.hard = Math.min(3, rv.bluffed); sayEv(); }
        if (has(s, 'club_kest') && !has(s, 'kest_ally') && !has(s, 'kest_refused')) { sc.W *= 0.96; say2('kest.club'); }
        if (has(s, 'kest_refused')) { sc.W *= 1.05; say2('kest.refused'); }
      } else if (k === 'hale') {
        if (rv.bluffed) sayEv();
        if (has(s, 'hale_refused')) { sc.W *= 1.05; say2('hale.refused'); }
        else if (has(s, 'sold_hale')) { sc.W *= 0.94; say2('hale.sold'); }
        if (d.mem.overpaid >= 1) { sc.W *= 1.03; say2('hale.overpaid'); }
      } else {
        if (has(s, 'lind_bailed')) { sc.W *= 0.88; say2('lind.bailed'); }
        else if (has(s, 'lind_leaked')) { sc.W *= 1.08; say2('lind.leaked'); }
      }
    }
    function onDuelEnd(s, sc, res, px) {
      const d = D(s), k = RIVKEY[sc.rival], c = E.co(s, sc.tk);
      if (res === 'won') { heat(s, HEAT_TAKEOVER); const over = px / sc.F - 1; if (over > 0.2) { d.mem.overpaid++; dec(s, 'You paid ' + Math.round(over * 100) + '% over fair value for ' + (c ? c.name : 'a company') + '.', 3); } else dec(s, 'You beat ' + SHORT[k] + ' for ' + (c ? c.name : 'a company') + ' at ' + Math.round(over * 100) + '% over fair value.', 3); if (k === 'kest') rel(s, 'kest', -1); }
      else if (res === 'walked') { d.mem.walks++; } else { V.record(s, { k: 'outbid', who: k, co: c ? c.name : 'a company' }); dec(s, 'You lost ' + (c ? c.name : 'a company') + ' to ' + SHORT[k] + '.', 2); }
    }
    function onMeetStart(s, sc, c) {
      const d = D(s), st = d.stats, m = d.mem; sc.why = [];
      const mc = coach(s, 'meeting'); if (mc) sc.coach = mc;
      const note2 = (x, tag, g, key) => { x.grudge = (x.grudge || 0) + g; x.tag = tag; sc.why.push(x.name + ' (' + x.role + '): "' + V.pick(s, key, { n: m.cuts, target: c.name }) + '"'); };
      if (m.cuts >= 1) {
        let i = sc.dirs.findIndex(x => x.role === 'Labour rep');
        if (i < 0) { i = 1 + Math.floor(E.rnd(s) * 4); sc.dirs[i].role = 'Labour rep'; }
        const x = sc.dirs[i]; x.care = 'jobs'; note2(x, 'Remembers the layoffs', -(1.2 + 0.6 * Math.min(m.cuts, 3)), 'director.layoff');
      }
      if (st.vowsBroken >= 1) { const x = sc.dirs[0]; note2(x, 'Remembers a broken word', -1.5 * Math.min(2, st.vowsBroken), 'director.broken'); if (sc.dirs[1] && sc.dirs[1].tag == null) { sc.dirs[1].grudge = (sc.dirs[1].grudge || 0) - 0.8; sc.dirs[1].tag = 'Heard you broke your word'; } }
      if (m.recaps >= 1) { let x = sc.dirs.find(y => y.care === 'safety' && y.tag == null); if (!x) { x = sc.dirs.find(y => y.tag == null && y !== sc.dirs[0]); if (x) x.care = 'safety'; } if (x) note2(x, 'Distrusts your debt', -1.4, 'director.debt'); }
      if ((st.vowsKept || 0) >= 1 && st.vowsBroken === 0) { const g = 0.5 * Math.min(3, st.vowsKept); sc.dirs.forEach(x => { x.grudge = (x.grudge || 0) + g; }); sc.why.push(V.pick(s, 'director.kept')); }
      if (c.tk === 'BRAN') {
        const kept = st.vowsKept || 0, broken = st.vowsBroken;
        sc.bran = true; sc.dirs[0].name = 'Ines Brannock'; sc.dirs[0].role = 'Founder'; sc.dirs[0].care = 'name';
        sc.dirs.forEach(x => { x.grudge = (x.grudge || 0) - 3.2 + 1.7 * Math.min(3, kept) - 2.5 * broken; });
        sc.dirs[0].grudge -= broken ? 2 : 0; sc.dirs[0].tag = 'Counts promises: ' + kept + ' kept, ' + broken + ' broken';
        sc.why.unshift('Ines Brannock: "' + branRecord(s) + (kept >= 2 && !broken ? ' It will do.' : ' It will not do.') + '"');
      }
    }
    function onMeetEnd(s, sc, res) { const d = D(s); if (res === 'won') { heat(s, HEAT_TAKEOVER); const c = E.co(s, sc.tk); dec(s, 'The board of ' + (c ? c.name : 'a company') + ' backed you ' + sc.votes + ' to ' + (5 - sc.votes) + '.', 2); if (sc.threat) { heat(s, 3); } if (sc.tk === 'BRAN') { flag(s, 'bran_owned'); rel(s, 'brannock', 2); dec(s, 'You won over Ines Brannock\'s board on your record.', 5); } } else if (res === 'lost' && sc.tk === 'BRAN') { rel(s, 'brannock', -1); flag(s, 'bran_refused'); } }
    function onVowBroken(s, c, kind) { heat(s, 4); setMod(s, 'heatDrift', { v: 0.5, until: s.t + 8, src: 'broken_vow' }); const d = D(s); V.record(s, { k: 'broken', co: c.name, kind: kind }); dec(s, 'You broke your word at ' + c.name + ' (' + kind + ').', 5); if (c.tk === 'BRAN') { flag(s, 'broke_brannock'); rel(s, 'brannock', -6); } else rel(s, 'marrick', -1); }
    function onVowKept(s, c, kind) { const d = D(s); V.record(s, { k: 'kept', co: c.name, kind: kind }); d.stats.vowsKept++; rep(s, 2); dec(s, 'You kept your word at ' + c.name + ' (' + kind + ').', 4); if (c.tk === 'BRAN') { flag(s, 'kept_brannock'); rel(s, 'brannock', 3); } else rel(s, 'marrick', 1); }
    function onCut(s, c) { const d = D(s); V.record(s, { k: 'layoff', co: c.name }); d.mem.cuts++; heat(s, 3); dec(s, 'You cut costs at ' + c.name + '. People lost jobs.', 3); }
    function onRecap(s, c) { const d = D(s); d.mem.recaps++; heat(s, 4); dec(s, 'You loaded ' + c.name + ' with debt to pay yourself.', 3); }
    function onThreat(s) { heat(s, 2); }
    function onPaidLater(s, data, c) { const d = D(s); d.stats.vowsKept++; V.record(s, { k: 'kept', co: c ? c.name : 'a company', kind: 'payment' }); d.mem.paidLater = (d.mem.paidLater || 0) + 1; dec(s, 'You paid your deferred bill' + (c ? ' for ' + c.name : '') + ' on the day it fell due.', 3); }
    function onMissedPayment(s, data, c, short) { const d = D(s); V.record(s, { k: 'broken', co: c ? c.name : 'a company', kind: 'payment' }); d.mem.missed = (d.mem.missed || 0) + 1; heat(s, 4); dec(s, 'You could not pay what you owed' + (c ? ' for ' + c.name : '') + ' and the sellers took shares back.', 5); H.note(s, 'bad', 'You miss a payment of ' + money(data.amt) + '. The sellers take shares back and your word is worth less.'); }
    // the first time a reason shows, Quist says it in full; after that the memory comes back in a fresh line, or not at all
    function firstOr(s, key, text, kinds) { const d = D(s); if (!d.first[key]) { d.first[key] = 1; return text; } return kinds ? V.react(s, 'quist', { kinds: kinds }) : null; }
    function bankTerms(s, sc) {
      const d = D(s), q = clamp(d.rel.quist, -3, 3); sc.why = [];
      const c = coach(s, 'bank'); if (c) sc.coach = c;
      const why = x => { if (x) sc.why.push(x); };
      sc.adj = r3(0.015 - 0.002 * q); sc.trig = r3(1.15 + 0.02 * q); sc.mood = clamp(sc.mood + 0.07 * q, 0, 1);
      if (has(s, 'intro_quist')) { sc.adj = r3(sc.adj - 0.003); why(firstOr(s, 'q_vouch', 'Quist: "Marrick vouched for you. A third of a point off."')); }
      if (d.mem.calls) { sc.adj = r3(sc.adj + 0.01); sc.trig = r3(sc.trig - 0.05); why(firstOr(s, 'q_calls', 'Quist: "My desk sold your shares once. The covenant now trips at ' + Math.round(sc.trig * 100) + '%, and the rate is a point higher."', ['margin'])); }
      if (has(s, 'got_time')) why(firstOr(s, 'q_time', 'Quist: "I gave you ninety days once. I remember that you used them."'));
      if (d.stats.vowsBroken >= 1) { sc.adj = r3(sc.adj + 0.004); why(firstOr(s, 'q_broken', 'Quist: "You broke your word to others. I price that in. Four tenths of a point."', ['broken'])); }
      if (d.mem.recaps >= 2) { sc.trig = r3(sc.trig - 0.03); why(firstOr(s, 'q_recaps', 'Quist: "You load your companies with debt. I will not let you do it to me."')); }
      if (has(s, 'stayed_dry') && !d.mem.calls) { sc.adj = r3(sc.adj - 0.003); why(firstOr(s, 'q_dry', 'Quist: "You were the client with cash when it mattered. I took a third of a point off."')); }
      if (q >= 2 && !d.mem.calls) why(firstOr(s, 'q_paytime', 'Quist: "You pay on time. That is the whole of my sentiment."', ['kept']));
      // trust is worth money: a banker who knows you waives half the fee and loosens the covenant a little
      if (q >= 2) { sc.fee = r3(sc.fee * 0.5); sc.trig = r3(sc.trig + 0.02); why(firstOr(s, 'q_trust', 'Quist: "I know your signature. Half the fee and a little more air in the covenant."')); }
      const bt = getMod(s, 'bankTight');
      if (bt) {
        const addAdj = clamp(bt.v, 0, 0.02), cutTrig = clamp(bt.v * 5, 0, 0.08);
        sc.adj = r3(sc.adj + addAdj); sc.trig = r3(sc.trig - cutTrig);
        why('Market tightening (' + bt.src.replace(/_/g, ' ') + ') adds ' + (addAdj * 100).toFixed(1) + '% to your rate and tightens the covenant.');
      }
      sc.adj = Math.max(0.005, sc.adj); sc.trig = clamp(sc.trig, 1.05, 1.5);
    }

    // ---------- endings ----------
    const ENDINGS = {
      wiped: { title: 'Wiped Out', tone: 'bad', blurb: 'The money ran out before the story did.', epilogue: 'The bank closed your account on a Tuesday. Nobody sent flowers. Marrick left a note on your door: "Start again smaller."' },
      disgraced: { title: 'Disgraced', tone: 'bad', blurb: 'The regulator got what it came for.', epilogue: 'The finding against you is public and the case books use your name. You may not take over a company for years. A few people still take your calls, quietly, from their cars.' },
      outplayed: { title: 'The Second Chair', tone: 'mid', blurb: 'You were good. Someone else was better.', epilogue: 'You finished well ahead of where you started and well behind a rival who grew faster. When people tell the story of the decade, you are a paragraph in the middle of it.' },
      survivor: { title: 'The Survivor', tone: 'mid', blurb: 'Still here. Not much to show for it, but still here.', epilogue: 'You kept the lights on for ten years, which most people in this town could not. It is not the story you set out to write, and it is yours.' },
      operator: { title: 'The Operator', tone: 'good', blurb: 'A real fortune, made with sharp elbows.', epilogue: 'The fortune is real. People respect the result and keep a little distance from the method. Your name opens doors, and some of them open slowly.' },
      steward: { title: 'The Steward', tone: 'good', blurb: 'A solid fortune and a clean name.', epilogue: 'A solid fortune and a name you can sign without wincing. The people who work in your companies know who you are, and most of them mean it kindly.' },
      builder: { title: 'The Builder', tone: 'great', blurb: 'You built something big and people still shake your hand.', epilogue: 'You built something large, and the mill floor, the bank and the press all agree you did it fairly. Strangers shake your hand. Some of them are the people you once feared.' },
      shark: { title: 'The Shark', tone: 'great', blurb: 'You won everything and are owed nothing.', epilogue: 'You reached the number. Nobody at the party is your friend, and everybody is polite. The money is real, and so is the empty chair at your table.' },
      heir: { title: 'The Heir', tone: 'great', blurb: 'You carry Marrick\'s name, and your own.', epilogue: 'Marrick\'s name is on the door beside yours. Between the two names there is a lot of work, a good reputation and a few enemies she left you.' },
    };
    function character(s) {
      const d = D(s), st = d.stats, m = d.mem;
      if (st.vowsBroken >= 2 || m.cuts >= 5 || m.leaks >= 3 || has(s, 'disgraced') || (m.bluffs >= 6 && st.vowsKept === 0)) return 'shark';
      if (st.vowsBroken === 0 && m.cuts <= 3 && s.rep >= 55 && m.leaks <= 1) return 'builder';
      return 'neutral';
    }
    function endingId(s) {
      const d = D(s), n = E.nav(s), ch = character(s);
      if (s.over === 'bankrupt') return 'wiped';
      if (has(s, 'disgraced')) return 'disgraced';
      if (has(s, 'heir') && n >= 0.6 * GOAL_NAV && ch !== 'shark' && d.rel.marrick >= 2) return 'heir';
      if (n >= GOAL_NAV) return ch === 'builder' || (ch === 'neutral' && s.rep >= 60) ? 'builder' : 'shark';
      if (Math.max(d.riv.kest, d.riv.hale) > n) return 'outplayed';
      if (n >= 0.4 * GOAL_NAV) return ch === 'builder' ? 'steward' : 'operator';
      return 'survivor';
    }
    // the latest thing you did of a kind, to name in a person's fate ("{co}" and "chapter N" come from the event itself)
    const lastEv = (s, k, who) => { const a = (D(s).ev || []).filter(e => e.k === k && (!who || e.who === who)); return a.length ? a[a.length - 1] : null; };
    const at = e => e.co + ' in ' + V.chapRef(e);
    function people(s) {
      const d = D(s), f = d.flags, r = d.rel, st = d.stats, m = d.mem, out = [];
      const add = (k, line) => out.push({ who: k, name: CAST[k].name, role: CAST[k].role, mood: moodWord(r[k]), rel: r[k], line: line });
      const brk = lastEv(s, 'broken'), cut = lastEv(s, 'layoff'), mar = lastEv(s, 'margin'), kept = lastEv(s, 'kept');
      add('marrick', f.heir ? 'Marrick & Co now carries your name on the door beside hers. She retired to the coast and sends a postcard whenever one of your deals makes the paper.'
        : brk && r.marrick <= -2 ? 'She stopped returning your calls after you broke your word at ' + at(brk) + '. Her name is not on your door.'
        : m.cuts >= 3 && cut ? 'She never forgave the cuts, starting with ' + at(cut) + '. She still sends a card at New Year, with no note inside.'
        : r.marrick >= 3 ? 'She still has lunch with you on the first of the month. She pays.' : f.owes_marrick ? 'You repaid her money and she never mentioned it. She tells people you were the best loan she ever made.' : 'She sends a card at New Year. It says "Count them."');
      add('quist', m.calls && mar ? 'His desk sold your shares in ' + V.chapRef(mar) + '. His committee still brings it up, and your rate sheet still carries the note.'
        : brk && d.stats.vowsBroken >= 1 ? 'He priced your broken word at ' + at(brk) + ' into every loan after. He says he holds no grudges, only spreadsheets.'
        : f.got_time && !m.calls ? 'He gave you ninety days in the crunch and says you were worth it. He keeps your signature in a frame.'
        : f.stayed_dry ? 'You were the client with cash when the crash came. He gave you the good meeting room and half a point, and he notices who pays.' : r.quist >= 2 ? 'He trusts your signature and lends to you without a second meeting.' : 'He lends to you. He does not like to.');
      const kb = lastEv(s, 'bluff', 'kest'), ko = lastEv(s, 'outbid', 'kest');
      add('kest', f.kest_ally ? 'Partner on three deals, trusted on none. He still calls you "friend" and means it as a warning.'
        : kb ? 'He remembers the bluff at ' + at(kb) + '. He tells it at dinners, and you are the fool in it.'
        : ko ? 'He took ' + at(ko) + ' from you and framed the share certificate.'
        : r.kest <= -2 ? 'He is still looking for a way to hurt you. He has patience and a great deal of money.' : f.kest_refused ? 'You turned him down at lunch. He does not forget who says no.' : 'He sends no cards. He sends other people\'s money.');
      const hb = lastEv(s, 'bluff', 'hale');
      add('hale', f.sold_hale ? 'She bought from you at a fair price and updated her model. You are listed as reliable.'
        : hb ? 'She logged your bluff at ' + at(hb) + '. Her model rates you at sixty percent.'
        : brk ? 'Your broken word at ' + at(brk) + ' is a column in her model. It moves the whole row.'
        : f.hale_partner ? 'You partnered with her. She sends quarterly charts, and you do not understand all of them.' : f.hale_refused ? 'Her model said you would refuse. It also said you would regret it. It is still running.' : 'She modelled you. The result is private.');
      const lm = lastEv(s, 'margin');
      add('lind', f.lind_bailed ? 'They send you a crate of herring each Christmas, with a note: "Brother, he is a gentleman!"'
        : f.lind_leaked ? 'They blame you for the Ledger story. They are not wrong, and they never stop saying so.'
        : d.lindBust ? 'They went under in the crunch. Nobody wrote an obituary. One of them sells trucks now, and the other argues with him.'
        : lm ? 'They heard about your margin call in ' + V.chapRef(lm) + ' and sent a condolence herring.' : 'They are still buying truck firms.');
      add('farrow', r.farrow >= 2 ? 'She is writing your biography. You may read the chapters. You may not change them.'
        : brk ? 'Her piece on your word at ' + at(brk) + ' ran in ' + V.chapRef(brk) + '. It is still the first thing anyone finds under your name.'
        : cut && r.farrow <= 0 ? 'She wrote four pages on the cuts at ' + at(cut) + ' and sent you a copy before it ran.'
        : f.leak_caught ? 'She caught you feeding her a false story. She never says it aloud.' : r.farrow <= -2 ? 'Her last piece on you ran four pages.' : 'She writes about you when there is something to write.');
      add('abara', f.disgraced ? 'She found against you at the hearing. She keeps a file with its own cabinet.'
        : f.abara_coop ? 'She cited your cooperation in her annual report. No name is given. People guess, kindly.'
        : brk ? 'Your broken undertaking at ' + at(brk) + ' is in her annual report as an example. You are not named. People guess.'
        : f.abara_fought ? 'She keeps a file on you. It has its own cabinet.' : 'She has never needed to write to you twice.');
      add('brannock', f.kept_brannock ? 'She runs the mill floor on Fridays. She says you kept your word, to anyone who asks.'
        : f.broke_brannock ? 'She never took your calls again. The mill went to a buyer you did not choose.'
        : f.bran_owned ? 'You own her mill. She is still on the floor, and she still counts every name on it.'
        : cut ? 'She stood at the gate the day the notices went up at ' + at(cut) + '. She has not forgotten it.'
        : f.bran_refused ? 'Her board turned you down. She says it was your record.' : kept ? 'She heard you kept your word at ' + at(kept) + '. She still did not sell.' : 'She never sold. She says you never earned it.');
      return out;
    }
    function topDecisions(s) {
      const list = D(s).decs.slice().sort((a, b) => (b.w - a.w) || (b.t - a.t)); const out = [], seen = {};
      for (const x of list) { if (seen[x.text]) continue; seen[x.text] = 1; out.push(x); if (out.length >= 3) break; }
      return out.sort((a, b) => a.t - b.t);
    }
    function endingOf(s) {
      const d = D(s), id = endingId(s), n = E.nav(s);
      d.goals[d.ch] = d.goals[d.ch] == null ? goal(s, d.ch).pass : d.goals[d.ch];
      return { id: id, title: ENDINGS[id].title, tone: ENDINGS[id].tone, blurb: ENDINGS[id].blurb, epilogue: ENDINGS[id].epilogue, nav: n, character: character(s), people: people(s), decisions: topDecisions(s), goals: d.goals.slice(), rivals: Object.assign({}, d.riv), months: s.t };
    }
    function relations(s) { const d = D(s); return KEYS.map(k => ({ who: k, name: CAST[k].name, short: SHORT[k], role: CAST[k].role, rel: d.rel[k], mood: moodWord(d.rel[k]) })); }

    return { CAST, KEYS, SHORT, CHAPTERS, ENDINGS, GOAL_NAV, SCENES: SC, ARCS, init, upgrade, chapterOf, getMod, setMod, noteDecision, noteSevere, noteFairOpening, needsDecision, needsPityOpening, director, goal, coach, tick, can, resolve, fuse, forceCrunch, endingOf, endingId, character, relations, people, profile,
      SHORT, onBluff, onDuelStart, onDuelEnd, onMeetStart, onMeetEnd, onVowBroken, onVowKept, onCut, onRecap, onThreat, onPaidLater, onMissedPayment, bankTerms, chOf, CH_MONTHS, ensure: ensureChapter, moodWord, has, rel, flag, heat, dec, RIVKEY };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = factory; else root.DeskStory = factory;
})(typeof window !== 'undefined' ? window : globalThis);
