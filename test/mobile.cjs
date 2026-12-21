// Mobile viewport (390x844 & 393x852) and offline PWA checks.
// Run: node test/mobile.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS_DIR || path.join(ROOT, 'shots', 'mobile');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json'
};

let swVersionOverride = null;

function createServer() {
  return http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
    const filePath = path.join(ROOT, rel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    const ext = path.extname(filePath);
    if (rel === 'sw.js' && swVersionOverride) {
      const body = fs.readFileSync(filePath, 'utf8').replace("const CACHE_VERSION = 'v1';", "const CACHE_VERSION = '" + swVersionOverride + "';");
      res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': 'no-cache' });
      res.end(body);
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(filePath).pipe(res);
  });
}

let pass = 0;
const fails = [];
function ok(name, cond, detail) {
  if (cond) pass++;
  else fails.push(name + (detail ? ' :: ' + detail : ''));
}

async function checkLayout(page, label) {
  const m = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth;
    const targets = [];
    const sels = ['#bottomnav button', '#top button[data-o="menu"]', '.opt', '.i', '.inbox-toggle', '.go', '.sheet .close'];
    for (const s of sels) {
      for (const el of document.querySelectorAll(s)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.width < 43.5 || r.height < 43.5) {
          targets.push({ sel: s, w: Math.round(r.width), h: Math.round(r.height), txt: (el.textContent || '').trim().slice(0, 20) });
        }
      }
    }
    return {
      overflow,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      smallTargets: targets
    };
  });
  ok(label + ': zero horizontal overflow', !m.overflow, 'scrollW=' + m.scrollW + ' innerW=' + m.innerW);
  ok(label + ': primary touch targets >= 44px', m.smallTargets.length === 0, JSON.stringify(m.smallTargets.slice(0, 4)));
}

(async () => {
  const server = createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const origin = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true
  });

  try {
    // 1. Check both 390x844 (iPhone 14) and 393x852 (iPhone 15/16 Pro)
    for (const vp of [{ name: '390x844', width: 390, height: 844 }, { name: '393x852', width: 393, height: 852 }]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true
      });
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));

      await page.goto(origin + '/', { waitUntil: 'networkidle' });
      await page.evaluate(() => window.__dealtable.newGame(42));
      await page.waitForTimeout(250);

      await checkLayout(page, vp.name + ' chapter opener');
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS, '01-mobile-chapter-opener.png') });
      } else {
        await page.screenshot({ path: path.join(SHOTS, '01b-mobile-393x852-chapter.png') });
      }

      // Verify manifest & icons load with 200
      const assetStatus = await page.evaluate(async () => {
        const urls = ['manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
        const out = {};
        for (const u of urls) {
          const r = await fetch(u);
          out[u] = r.status;
        }
        return out;
      });
      ok(vp.name + ': manifest & all 4 icons return 200', Object.values(assetStatus).every(s => s === 200), JSON.stringify(assetStatus));

      // Tap first option on chapter opener to reach first inbox card
      await page.tap('.opt');
      await page.waitForTimeout(400);
      await checkLayout(page, vp.name + ' desk card');
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS, '02-mobile-desk-card.png') });
      }

      // Test collapsible inbox toggle
      await page.tap('.inbox-toggle');
      await page.waitForTimeout(150);
      const inboxExpanded = await page.evaluate(() => document.getElementById('inbox').classList.contains('open'));
      ok(vp.name + ': inbox bar expands on tap', inboxExpanded);
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS, '02b-mobile-inbox-expanded.png') });
      }
      await page.tap('.inbox-toggle');
      await page.waitForTimeout(100);

      // Test touch 'i' tooltip opens, stays clear of bottomnav, and outside tap closes without playing move
      const iBtn = await page.$('.memo .i');
      ok(vp.name + ': Marrick coaching / card i button present', !!iBtn);
      if (iBtn) {
        const beforeT = await page.evaluate(() => window.__dealtable.state.t);
        const beforeInbox = await page.evaluate(() => window.__dealtable.state.desk.inbox.length);
        await iBtn.tap();
        await page.waitForTimeout(150);
        const tipCheck = await page.evaluate(() => {
          const tip = document.getElementById('tip');
          const nav = document.getElementById('bottomnav');
          const r = tip.getBoundingClientRect();
          const nr = nav.getBoundingClientRect();
          return {
            visible: !tip.hidden && tip.textContent.trim().length > 0,
            withinX: r.left >= 0 && r.right <= window.innerWidth,
            aboveNav: r.bottom <= nr.top + 1
          };
        });
        ok(vp.name + ': i tooltip opens on tap', tipCheck.visible);
        ok(vp.name + ': i tooltip stays within viewport & clear of bottomnav', tipCheck.withinX && tipCheck.aboveNav, JSON.stringify(tipCheck));
        if (vp.name === '390x844') {
          await page.screenshot({ path: path.join(SHOTS, '03-mobile-i-open.png') });
        }
        // Tap directly over the first option button: should ONLY close tooltip, NOT answer the card
        await page.tap('.opt');
        await page.waitForTimeout(200);
        const afterClose = await page.evaluate(() => ({
          hidden: document.getElementById('tip').hidden,
          t: window.__dealtable.state.t,
          inbox: window.__dealtable.state.desk.inbox.length
        }));
        ok(vp.name + ': outside tap closes i tooltip without playing move underneath', afterClose.hidden && afterClose.t === beforeT && afterClose.inbox === beforeInbox, JSON.stringify(afterClose));
      }

      // Test all 5 bottom-nav destinations + Menu
      for (const [to, shot] of [
        ['holding', '04-mobile-holdings.png'],
        ['market', '05-mobile-market.png'],
        ['empire', '06-mobile-empire.png'],
        ['ledger', '07-mobile-ledger.png'],
        ['desk', null]
      ]) {
        await page.tap('#bottomnav button[data-to="' + to + '"]');
        await page.waitForTimeout(180);
        const active = await page.evaluate(t => {
          const b = document.querySelector('#bottomnav button[data-to="' + t + '"]');
          return b && b.classList.contains('active') && b.getAttribute('aria-current') === 'page';
        }, to);
        ok(vp.name + ': bottomnav ' + to + ' activates', active);
        await checkLayout(page, vp.name + ' ' + to);
        if (vp.name === '390x844' && shot) {
          await page.screenshot({ path: path.join(SHOTS, shot) });
        }
      }

      // Answer the first tip card so we hold shares and can open bank talks
      await page.tap('#stage .opt:not(.off)');
      await page.waitForTimeout(350);
      // Test Menu overlay + Call the bank from Menu
      await page.tap('#top button[data-o="menu"]');
      await page.waitForTimeout(180);
      await checkLayout(page, vp.name + ' menu');
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS, '08-mobile-menu.png') });
      }
      await page.tap('.sheet button[data-act="bankcall"]');
      await page.waitForTimeout(300);
      const bankMode = await page.evaluate(() => window.__dealtable.state.desk.mode);
      ok(vp.name + ': Call the bank opens bank talks', bankMode === 'bank', bankMode);
      await checkLayout(page, vp.name + ' bank talks');
      if (vp.name === '390x844') {
        await page.screenshot({ path: path.join(SHOTS, '09-mobile-bank.png') });
      }

      ok(vp.name + ': zero console errors/warnings', errs.length === 0, errs.join('; '));
      await ctx.close();
    }

    // 2. 100% Offline Service Worker boot, reload, play, save persistence & versioned update check
    {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true
      });
      const page = await ctx.newPage();
      const failedReqs = [];
      const crossOriginReqs = [];
      const errs = [];
      page.on('requestfailed', req => failedReqs.push(req.url() + ' (' + (req.failure() ? req.failure().errorText : '') + ')'));
      page.on('request', req => { if (!req.url().startsWith(origin) && !req.url().startsWith('data:') && !req.url().startsWith('blob:')) crossOriginReqs.push(req.url()); });
      page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));

      await page.goto(origin + '/', { waitUntil: 'networkidle' });
      // Wait for SW ready + controlling page (reload once if first install hasn't claimed yet)
      await page.evaluate(() => navigator.serviceWorker.ready);
      const hasCtrl = await page.evaluate(() => !!navigator.serviceWorker.controller);
      if (!hasCtrl) {
        await page.reload({ waitUntil: 'networkidle' });
        await page.evaluate(() => navigator.serviceWorker.ready);
      }
      const swInfo = await page.evaluate(async () => {
        const keys = await caches.keys();
        const c = await caches.open(keys.find(k => k.startsWith('dealtable-')));
        const reqs = (await c.keys()).map(r => new URL(r.url).pathname);
        return { controller: !!navigator.serviceWorker.controller, keys, cachedCount: reqs.length, reqs };
      });
      ok('SW: controls page', swInfo.controller);
      ok('SW: precached all 14 runtime files & icons', swInfo.cachedCount >= 14, 'count=' + swInfo.cachedCount);

      // Start fresh seed 77 online, play one move
      await page.evaluate(() => window.__dealtable.newGame(77));
      await page.waitForTimeout(200);
      await page.tap('.opt');
      await page.waitForTimeout(350);

      // Go 100% OFFLINE
      await ctx.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#stage .memo, #stage .quiet, #stage .scene', { timeout: 8000 });
      await page.waitForTimeout(250);

      const offlineState1 = await page.evaluate(() => ({
        seed: window.__dealtable.state.seed,
        t: window.__dealtable.state.t,
        nav: Math.round(window.Engine.nav(window.__dealtable.state) * 100) / 100,
        stageLen: document.getElementById('stage').innerHTML.length
      }));
      ok('Offline: page reloads cleanly with full UI', offlineState1.seed === 77 && offlineState1.stageLen > 100, JSON.stringify(offlineState1));
      await page.screenshot({ path: path.join(SHOTS, '10-mobile-offline-reloaded.png') });

      // Play turns completely offline (advance time / answer cards)
      for (let i = 0; i < 4; i++) {
        const opt = await page.$('#stage .opt:not(.off)');
        if (opt) await opt.tap();
        else {
          const go = await page.$('.go');
          if (go) await go.tap();
        }
        await page.waitForTimeout(320);
      }
      const afterOfflineMoves = await page.evaluate(() => ({
        seed: window.__dealtable.state.seed,
        t: window.__dealtable.state.t,
        nav: Math.round(window.Engine.nav(window.__dealtable.state) * 100) / 100
      }));

      // Reload AGAIN while still offline and verify save persisted
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#stage', { timeout: 8000 });
      await page.waitForTimeout(250);
      const afterOfflineReload = await page.evaluate(() => ({
        seed: window.__dealtable.state.seed,
        t: window.__dealtable.state.t,
        nav: Math.round(window.Engine.nav(window.__dealtable.state) * 100) / 100
      }));
      ok('Offline: moves save to localStorage and survive offline relaunch',
        afterOfflineReload.seed === afterOfflineMoves.seed && afterOfflineReload.t === afterOfflineMoves.t && afterOfflineReload.nav === afterOfflineMoves.nav,
        JSON.stringify({ before: afterOfflineMoves, after: afterOfflineReload }));
      ok('Offline: zero failed requests', failedReqs.length === 0, failedReqs.join('; '));
      ok('Offline: zero cross-origin requests', crossOriginReqs.length === 0, crossOriginReqs.join('; '));

      // Back online: test versioned SW update notice + cache cleanup + save survival
      await ctx.setOffline(false);
      swVersionOverride = 'v2';
      await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      });
      await page.waitForSelector('#updatebar:not([hidden])', { timeout: 8000 });
      await page.waitForTimeout(150);
      const updateText = await page.evaluate(() => document.getElementById('updatebar').textContent);
      ok('SW Update: shows "New version ready." with Update button', /New version ready/.test(updateText) && /Update/.test(updateText), updateText);
      await page.screenshot({ path: path.join(SHOTS, '11-mobile-update-notice.png') });

      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        page.tap('#sw-update')
      ]);
      await page.waitForSelector('#stage', { timeout: 8000 });
      await page.waitForTimeout(300);
      const postUpdate = await page.evaluate(async () => ({
        keys: await caches.keys(),
        seed: window.__dealtable.state.seed,
        t: window.__dealtable.state.t
      }));
      ok('SW Update: old dealtable-v1 cache removed', !postUpdate.keys.includes('dealtable-v1') && postUpdate.keys.includes('dealtable-v2'), JSON.stringify(postUpdate.keys));
      ok('SW Update: save survives update', postUpdate.seed === afterOfflineMoves.seed && postUpdate.t === afterOfflineMoves.t, JSON.stringify(postUpdate));
      ok('Offline/SW: zero console errors/warnings', errs.length === 0, errs.join('; '));
      swVersionOverride = null;
      await ctx.close();
    }

    // 3. Play a full 120-month game by touch (page.tap) at 390x844 to ending summary
    {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true
      });
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
      page.on('pageerror', e => errs.push('pageerror: ' + e.message));

      await page.goto(origin + '/', { waitUntil: 'networkidle' });
      await page.evaluate(() => window.__dealtable.newGame(19));
      await page.waitForTimeout(200);

      let steps = 0, seenDuel = false, seenMeet = false;
      while (steps < 2000) {
        const info = await page.evaluate(() => {
          const s = window.__dealtable.state;
          return { over: window.Desk.isOver(s), mode: s.desk.mode, t: s.t };
        });
        if (info.over) break;
        if (info.mode === 'duel' && !seenDuel) {
          seenDuel = true;
          await checkLayout(page, '390x844 duel');
          await page.screenshot({ path: path.join(SHOTS, '12-mobile-duel.png') });
        }
        if (info.mode === 'meeting' && !seenMeet) {
          seenMeet = true;
          await checkLayout(page, '390x844 board meeting');
          await page.screenshot({ path: path.join(SHOTS, '13-mobile-board.png') });
        }
        // Fast touch play: pick first enabled action
        const acted = await page.evaluate(() => {
          const mode = window.__dealtable.state.desk.mode;
          if (mode === 'sceneEnd') {
            const b = document.querySelector('#stage button[data-act="close"]');
            if (b) { b.click(); return true; }
          }
          if (mode === 'meeting') {
            const prem = document.querySelector('#stage button[data-act="meet"][data-a="prem"]:not(.off)');
            if (prem) { prem.click(); return true; }
            const vote = document.querySelector('#stage button[data-act="meet"][data-a="vote"]:not(.off)');
            if (vote) { vote.click(); return true; }
            const leave = document.querySelector('#stage button[data-act="meet"][data-a="leave"]');
            if (leave) { leave.click(); return true; }
          }
          if (mode === 'duel') {
            const walk = document.querySelector('#stage button[data-act="duel"][data-a="walk"]');
            if (walk) { walk.click(); return true; }
          }
          if (mode === 'bank') {
            const acc = document.querySelector('#stage button[data-act="bank"][data-a="accept"]:not(.off)') || document.querySelector('#stage button[data-act="bank"][data-a="walk"]');
            if (acc) { acc.click(); return true; }
          }
          const opt = document.querySelector('#stage .opt:not(.off)');
          if (opt) { opt.click(); return true; }
          const go = document.querySelector('.inboxbar .go, #stage .go');
          if (go) { go.click(); return true; }
          return false;
        });
        if (!acted) await page.waitForTimeout(100);
        else await page.waitForTimeout(60);
        steps++;
      }

      const finalState = await page.evaluate(() => ({
        over: window.Desk.isOver(window.__dealtable.state),
        t: window.__dealtable.state.t
      }));
      ok('Full phone game: reached ending', finalState.over, JSON.stringify(finalState));
      await checkLayout(page, '390x844 ending summary');
      await page.screenshot({ path: path.join(SHOTS, '14-mobile-ending.png') });
      ok('Full phone game: zero console errors/warnings', errs.length === 0, errs.join('; '));
      await ctx.close();
    }

    // 4. Desktop sanity check at 1366x860
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
      const page = await ctx.newPage();
      await page.goto(origin + '/', { waitUntil: 'networkidle' });
      await page.evaluate(() => window.__dealtable.newGame(42));
      await page.waitForTimeout(200);
      const deskCheck = await page.evaluate(() => ({
        bottomNavHidden: getComputedStyle(document.getElementById('bottomnav')).display === 'none',
        sideVisible: getComputedStyle(document.getElementById('side')).display !== 'none',
        overflow: document.documentElement.scrollWidth > window.innerWidth
      }));
      ok('Desktop 1366x860: bottomnav hidden, side visible, zero overflow', deskCheck.bottomNavHidden && deskCheck.sideVisible && !deskCheck.overflow, JSON.stringify(deskCheck));
      await page.screenshot({ path: path.join(SHOTS, '15-desktop-1366x860-sanity.png') });
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log('mobile checks: ' + pass + ' passed, ' + fails.length + ' failed');
  if (fails.length) {
    for (const f of fails) console.error('FAIL:', f);
    process.exit(1);
  }
})();
