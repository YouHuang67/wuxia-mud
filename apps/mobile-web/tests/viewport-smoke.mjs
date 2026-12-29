/* global process, console, setTimeout, clearTimeout, fetch, WebSocket, Buffer */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const DIST_PWA_INDEX = path.join(APP_ROOT, 'dist-pwa', 'index.html');
const VITE_BIN = path.join(APP_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

const DEFAULT_HEADLESS_CANDIDATES = [
  process.env['CHROME_BIN'],
  '/home/hy/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell',
].filter(Boolean);

function resolveHeadlessChromiumBin() {
  for (const candidate of DEFAULT_HEADLESS_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  const cacheRoot = '/home/hy/.cache/ms-playwright';
  if (fs.existsSync(cacheRoot)) {
    for (const entry of fs.readdirSync(cacheRoot)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const bin = path.join(
          cacheRoot,
          entry,
          'chrome-headless-shell-linux64',
          'chrome-headless-shell',
        );
        if (fs.existsSync(bin)) return bin;
      }
    }
  }
  throw new Error('Cached chrome-headless-shell binary not found in WSL Playwright cache.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to allocate ephemeral localhost port.'));
        return;
      }
      const port = addr.port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpOk(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch (err) {
      lastErr = err;
    }
    await sleep(120);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastErr ? String(lastErr) : 'no response'}`);
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageExceptions = [];

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      if (typeof msg.id === 'number') {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP error (${msg.error.code}): ${msg.error.message}`));
          } else {
            entry.resolve(msg.result);
          }
        }
        return;
      }

      if (msg.method === 'Fetch.requestPaused') {
        const reqId = msg.params?.requestId;
        const reqUrl = msg.params?.request?.url;
        void (async () => {
          try {
            const upstream = await fetch(reqUrl);
            const buf = Buffer.from(await upstream.arrayBuffer());
            const responseHeaders = [];
            upstream.headers.forEach((value, name) => {
              responseHeaders.push({ name, value });
            });
            ws.send(
              JSON.stringify({
                id: this.nextId++,
                method: 'Fetch.fulfillRequest',
                params: {
                  requestId: reqId,
                  responseCode: upstream.status,
                  responseHeaders,
                  body: buf.toString('base64'),
                },
              }),
            );
          } catch (err) {
            ws.send(
              JSON.stringify({
                id: this.nextId++,
                method: 'Fetch.failRequest',
                params: {
                  requestId: reqId,
                  errorReason: 'Failed',
                },
              }),
            );
            this.consoleErrors.push(`CDP Fetch bridge error for ${reqUrl}: ${String(err)}`);
          }
        })();
        return;
      }

      if (msg.method === 'Runtime.exceptionThrown') {
        const detail = msg.params?.exceptionDetails;
        this.pageExceptions.push(detail?.text ?? JSON.stringify(detail));
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        if (msg.params?.type === 'error') {
          const text = (msg.params.args ?? [])
            .map((a) => a.value ?? a.description ?? '')
            .join(' ');
          this.consoleErrors.push(text);
        }
      } else if (msg.method === 'Log.entryAdded') {
        const entry = msg.params?.entry;
        if (entry?.level === 'error') {
          this.consoleErrors.push(`${entry.source}: ${entry.text} (${entry.url ?? ''})`);
        }
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket connect timeout')), 8000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    return new CdpSession(ws);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, 10000);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJson(expression) {
    const wrapped = `(async () => { ${expression} })()`;
    const res = await this.send('Runtime.evaluate', {
      expression: wrapped,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res?.exceptionDetails) {
      const desc =
        res.result?.description ?? res.exceptionDetails.text ?? 'Runtime.evaluate exception';
      throw new Error(desc);
    }
    return res?.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // Ignore close error
    }
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[VIEWPORT-ASSERT-FAIL] ${message}`);
  }
}

async function waitForSelector(cdp, selector, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await cdp.evalJson(
      `return Boolean(document.querySelector(${JSON.stringify(selector)}));`,
    );
    if (found) return;
    await sleep(80);
  }
  const diag = await cdp.evalJson(`
    return {
      href: location.href,
      readyState: document.readyState,
      htmlSample: document.body ? document.body.innerHTML.slice(0, 400) : 'NO_BODY',
    };
  `);
  throw new Error(
    `Timed out waiting for selector: ${selector} | diag=${JSON.stringify(diag)} | consoleErrors=${JSON.stringify(cdp.consoleErrors)} | pageExceptions=${JSON.stringify(cdp.pageExceptions)}`,
  );
}

async function clickSelector(cdp, selector) {
  await waitForSelector(cdp, selector);
  await cdp.evalJson(`
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Missing element ' + ${JSON.stringify(selector)});
    el.click();
    return true;
  `);
}

async function terminateChild(proc) {
  if (!proc || proc.exitCode !== null) return;
  proc.kill('SIGTERM');
  const deadline = Date.now() + 2500;
  while (proc.exitCode === null && Date.now() < deadline) {
    await sleep(60);
  }
  if (proc.exitCode === null) {
    proc.kill('SIGKILL');
  }
}

async function main() {
  if (!fs.existsSync(DIST_PWA_INDEX)) {
    console.log('[viewport-smoke] dist-pwa not found; running BUILD_TARGET=pwa vite build...');
    const buildRes = spawnSync(process.execPath, [VITE_BIN, 'build'], {
      cwd: APP_ROOT,
      env: { ...process.env, BUILD_TARGET: 'pwa' },
      stdio: 'inherit',
    });
    if (buildRes.status !== 0) {
      throw new Error(`vite build failed with status ${buildRes.status}`);
    }
  }

  const chromeBin = resolveHeadlessChromiumBin();
  const previewPort = await getFreePort();
  const cdpPort = await getFreePort();
  const tmpProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wuxia-cdp-smoke-'));

  let previewProc = null;
  let chromeProc = null;
  let cdp = null;

  const cleanLocalEnv = {
    ...process.env,
    DBUS_SESSION_BUS_ADDRESS: '/dev/null',
    NO_PROXY: '127.0.0.1,localhost',
    no_proxy: '127.0.0.1,localhost',
    HTTP_PROXY: '',
    HTTPS_PROXY: '',
    ALL_PROXY: '',
    http_proxy: '',
    https_proxy: '',
    all_proxy: '',
  };
  process.env['NO_PROXY'] = '127.0.0.1,localhost';
  process.env['no_proxy'] = '127.0.0.1,localhost';
  delete process.env['HTTP_PROXY'];
  delete process.env['HTTPS_PROXY'];
  delete process.env['ALL_PROXY'];
  delete process.env['http_proxy'];
  delete process.env['https_proxy'];
  delete process.env['all_proxy'];

  try {
    previewProc = spawn(
      process.execPath,
      [
        VITE_BIN,
        'preview',
        '--outDir',
        'dist-pwa',
        '--host',
        '127.0.0.1',
        '--port',
        String(previewPort),
        '--strictPort',
      ],
      {
        cwd: APP_ROOT,
        env: cleanLocalEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    const previewUrl = `http://127.0.0.1:${previewPort}/`;
    await waitForHttpOk(previewUrl, 10000);

    chromeProc = spawn(
      chromeBin,
      [
        '--no-sandbox',
        '--no-proxy-server',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-default-browser-check',
        '--remote-debugging-address=127.0.0.1',
        `--remote-debugging-port=${cdpPort}`,
        '--window-size=360,780',
        `--user-data-dir=${tmpProfileDir}`,
        'about:blank',
      ],
      {
        cwd: APP_ROOT,
        env: cleanLocalEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    const listRes = await waitForHttpOk(`http://127.0.0.1:${cdpPort}/json/list`, 10000);
    const targets = await listRes.json();
    let pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) {
      const newRes = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, {
        method: 'PUT',
      });
      pageTarget = await newRes.json();
    }
    assert(pageTarget?.webSocketDebuggerUrl, 'No CDP page target WebSocket URL available');

    cdp = await CdpSession.connect(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Fetch.enable', {
      patterns: [{ urlPattern: `http://127.0.0.1:${previewPort}*` }],
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 780,
      deviceScaleFactor: 2,
      mobile: true,
      screenWidth: 360,
      screenHeight: 780,
    });
    await cdp.send('Page.navigate', { url: previewUrl });

    // Ensure page loaded on create view & fits cleanly within 1 single 360x780 screen
    await waitForSelector(cdp, '[data-testid="character-create-view"]');

    const createMetrics = await cdp.evalJson(`
      const startBtn = document.querySelector('[data-testid="start-game-btn"]');
      const r = startBtn.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        startBtnBottom: Math.round(r.bottom),
        startBtnHeight: Math.round(r.height),
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(
      createMetrics.scrollWidth <= 360,
      `Create view scrollWidth overflow: ${createMetrics.scrollWidth} > 360`,
    );
    assert(
      createMetrics.startBtnBottom <= 780 && createMetrics.startBtnHeight >= 44,
      `Create view start button fell below 780px first screen: bottom=${createMetrics.startBtnBottom}, h=${createMetrics.startBtnHeight}`,
    );
    assert(
      createMetrics.graphicCount === 0,
      `Expected 0 graphic tags on create view, found ${createMetrics.graphicCount}`,
    );

    // 1. Start new game -> Enter Exploration at 17px default font
    await clickSelector(cdp, '[data-testid="start-game-btn"]');
    await waitForSelector(cdp, '[data-testid="pure-text-scroll-stage"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    const explore17 = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      const entityRow = document.querySelector('[data-testid="exploration-entity-row"]');
      const quickRow = document.querySelector('[data-testid="exploration-quick-row"]');
      const tabNav = document.querySelector('[data-testid="bottom-tab-nav"]');
      const bottomBtns = [
        ...(entityRow ? entityRow.querySelectorAll('button') : []),
        ...quickRow.querySelectorAll('button'),
        ...tabNav.querySelectorAll('button'),
      ];
      const minBtnHeight = Math.min(...bottomBtns.map((b) => b.getBoundingClientRect().height));
      const entityTops = entityRow
        ? [...entityRow.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top))
        : [0];
      const quickTops = [...quickRow.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top));
      const tabTops = [...tabNav.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top));
      return {
        scrollWidth: document.documentElement.scrollWidth,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        stageHeight: Math.round(stage.getBoundingClientRect().height),
        quickHeight: Math.round(quickRow.getBoundingClientRect().height),
        tabHeight: Math.round(tabNav.getBoundingClientRect().height),
        tabCount: tabNav.querySelectorAll('button').length,
        minBtnHeight: Math.round(minBtnHeight),
        entitySingleRow: new Set(entityTops).size === 1,
        quickSingleRow: new Set(quickTops).size === 1,
        tabSingleRow: new Set(tabTops).size === 1,
        hasZeroFpNoise: header.textContent.includes('内0/0') || header.textContent.includes('内 0/0'),
        hasDuplicateScrollExitList: stage.textContent.includes('去向：') || stage.textContent.includes('此处人物：'),
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);

    assert(explore17.scrollWidth <= 360, `17px explore scrollWidth ${explore17.scrollWidth} > 360`);
    assert(
      explore17.headerHeight >= 44 && explore17.headerHeight <= 48,
      `17px single-row headerHeight expected 44..48px, got ${explore17.headerHeight}`,
    );
    assert(
      explore17.stageHeight >= 580,
      `17px scroll stage expected >= 580px, got ${explore17.stageHeight}`,
    );
    assert(
      explore17.minBtnHeight >= 44,
      `17px bottom button touch height expected >= 44px, got ${explore17.minBtnHeight}`,
    );
    assert(explore17.tabCount === 4, `Expected 4 minimalist bottom tabs, got ${explore17.tabCount}`);
    assert(explore17.entitySingleRow, '17px exploration entity row wrapped onto multiple lines');
    assert(explore17.quickSingleRow, '17px exploration quick row wrapped onto multiple lines');
    assert(explore17.tabSingleRow, '17px bottom tab nav wrapped onto multiple lines');
    assert(!explore17.hasZeroFpNoise, '17px header leaked 内0/0 when maxfp === 0');
    assert(!explore17.hasDuplicateScrollExitList, '17px scroll stage still duplicates NPC/Exit list');
    assert(explore17.graphicCount === 0, 'Found graphic element in 17px explore view');

    // Tap top-right HP capsule -> opens minimalist 2-3 row [休整] drawer & verifies zero street inn-rest leak & zero legacy offline button
    await clickSelector(cdp, '[data-testid="header-resource-line"]');
    await waitForSelector(cdp, '[data-testid="quick-cultivate-drawer"]');
    const restDrawerStreet = await cdp.evalJson(`
      const drawer = document.querySelector('[data-testid="quick-cultivate-drawer"]');
      const rateNote = document.querySelector('[data-testid="rest-idle-rate-note"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        hasAutoRecover: Boolean(document.querySelector('[data-testid="quick-auto-recover-btn"]')),
        hasIdleRateNote: Boolean(rateNote && rateNote.textContent.includes('不限时长')),
        hasLegacyOfflineLeak: Boolean(document.querySelector('[data-testid="quick-offline-btn"]')),
        hasStreetRestLeak: Boolean(document.querySelector('[data-testid="quick-rest-inn-btn"]')),
        drawerWidth: Math.round(drawer.getBoundingClientRect().width),
      };
    `);
    assert(restDrawerStreet.scrollWidth <= 360, 'Rest drawer overflowed 360px');
    assert(
      restDrawerStreet.hasAutoRecover && restDrawerStreet.hasIdleRateNote,
      'Rest drawer missing AUTO_RECOVER or unlimited Zhoutian idle rate note',
    );
    assert(!restDrawerStreet.hasLegacyOfflineLeak, 'Rest drawer leaked removed offline button');
    assert(!restDrawerStreet.hasStreetRestLeak, 'Rest drawer leaked inn rest command on open street');
    await clickSelector(cdp, '[data-testid="header-resource-line"]');

    // 2. Inspect inline 老水井, 1-tap move to 悦来客栈 via bottom contextual dock, open 斑驳木箱, verify inn rest appears, and return
    await cdp.evalJson(`
      const spans = [...document.querySelectorAll('.span-inspect-link')];
      const well = spans.find((s) => s.textContent.includes('老水井'));
      if (!well) throw new Error('Inline inspectable 老水井 not found');
      well.click();
    `);
    await sleep(60);

    await clickSelector(cdp, '[data-testid="quick-exit-anping_inn"]');
    await waitForSelector(cdp, '[data-testid="quick-back-btn"]');

    await cdp.evalJson(`
      const spans = [...document.querySelectorAll('.span-inspect-link')];
      const chest = spans.find((s) => s.textContent.includes('斑驳木箱'));
      if (!chest) throw new Error('Inline inspectable 斑驳木箱 not found');
      chest.click();
    `);
    await sleep(60);

    // Inside 悦来客栈 (rest_spot: 'inn'), [休整] drawer MUST expose 歇息 · 安全宿歇
    await clickSelector(cdp, '[data-testid="quick-cultivate-btn"]');
    await waitForSelector(cdp, '[data-testid="quick-rest-inn-btn"]');
    await clickSelector(cdp, '[data-testid="quick-cultivate-btn"]');

    // Return via ← 安平镇西街 to 安平镇西街 -> verify revisit 环顾 link restores active 老水井 (M0-UX-D-01 / E-01)
    await clickSelector(cdp, '[data-testid="quick-back-btn"]');
    await sleep(60);
    await cdp.evalJson(`
      const links = [...document.querySelectorAll('.span-inspect-link[data-voronoi-target="true"]')];
      const look = links.find((s) => s.textContent === '环顾');
      if (!look) throw new Error('Revisit inline 环顾 link not found');
      look.click();
    `);
    await sleep(60);
    await cdp.evalJson(`
      const links = [...document.querySelectorAll('.span-inspect-link[data-voronoi-target="true"]')];
      const well = links.find((s) => s.textContent.includes('老水井'));
      if (!well) throw new Error('Active 老水井 not restored after clicking 环顾');
      well.click();
    `);
    await sleep(60);

    // Open 14-column AsciiGridBox map at 17px via 更多 -> 舆图
    await clickSelector(cdp, '[data-testid="tab-more"]');
    await clickSelector(cdp, '[data-testid="more-open-map"]');
    await waitForSelector(cdp, '[data-testid="overlay-ascii-grid-box"]');

    const map17 = await cdp.evalJson(`
      const grid = document.querySelector('[data-testid="overlay-ascii-grid-box"]');
      const rect = grid.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        gridWidth: Math.round(rect.width),
        gridOverflow: grid.scrollWidth > grid.clientWidth + 1,
        cellCount: grid.querySelectorAll('.ascii-grid-cell').length,
      };
    `);
    assert(map17.scrollWidth <= 360, `17px map scrollWidth ${map17.scrollWidth} > 360`);
    assert(
      map17.gridWidth <= 328,
      `17px AsciiGridBox width expected <= 328px, got ${map17.gridWidth}`,
    );
    assert(!map17.gridOverflow, '17px AsciiGridBox overflowed horizontally');
    assert(map17.cellCount % 14 === 0 && map17.cellCount >= 14, 'AsciiGridBox cell count not multiple of 14');

    // 3. Return to 更多 -> test 21px XL font size, then open 卷宗存档 for WXM1 export
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await waitForSelector(cdp, '[data-testid="pref-fontsize-cycle"]');

    // 17px -> 19px -> 21px
    await clickSelector(cdp, '[data-testid="pref-fontsize-cycle"]');
    await clickSelector(cdp, '[data-testid="pref-fontsize-cycle"]');

    await clickSelector(cdp, '[data-testid="more-open-settings"]');
    await clickSelector(cdp, '[data-testid="export-wxm1-btn"]');
    await waitForSelector(cdp, '[data-testid="wxm1-export-output"]');

    const settings21 = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const sheet = document.querySelector('[data-testid="overlay-sheet-settings"]');
      const wxm1 = document.querySelector('[data-testid="wxm1-export-output"]').value;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        headerFontPx: getComputedStyle(header).fontSize,
        sheetFontPx: getComputedStyle(sheet).fontSize,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        wxm1Length: wxm1.length,
        wxm1ValidPrefix: wxm1.startsWith('WXM1.'),
      };
    `);

    assert(settings21.scrollWidth <= 360, `21px settings scrollWidth ${settings21.scrollWidth} > 360`);
    assert(
      settings21.headerFontPx === '14px',
      `Expected header chrome font decoupled at 14px, got ${settings21.headerFontPx}`,
    );
    assert(
      settings21.sheetFontPx === '21px',
      `Expected overlay sheet body font at 21px, got ${settings21.sheetFontPx}`,
    );
    assert(
      settings21.headerHeight >= 44 && settings21.headerHeight <= 48,
      `21px header broke 44..48px budget: ${settings21.headerHeight}px`,
    );
    assert(
      settings21.wxm1ValidPrefix && settings21.wxm1Length <= 3000,
      `Invalid WXM1 export (len=${settings21.wxm1Length})`,
    );

    // Verify 江湖指南 (help) sub-tab at 21px XL font: 0 overflow, 0 graphics, 4 bottom tabs unchanged
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await clickSelector(cdp, '[data-testid="more-open-help"]');
    await waitForSelector(cdp, '[data-testid="overlay-sheet-help"]');
    const help21 = await cdp.evalJson(`
      const body = document.querySelector('[data-testid="help-guide-body"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        cardCount: body ? body.querySelectorAll('.soft-card').length : 0,
        hasUnlimitedCopy: Boolean(body && body.textContent.includes('不限时长')),
        tabCount: document.querySelectorAll('[data-testid="bottom-tab-nav"] button').length,
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(help21.scrollWidth <= 360, `21px help guide scrollWidth ${help21.scrollWidth} > 360`);
    assert(help21.cardCount === 5 && help21.hasUnlimitedCopy, `Help guide missing cards: ${JSON.stringify(help21)}`);
    assert(help21.tabCount === 4 && help21.graphicCount === 0, 'Help guide violated 4-tab or zero-graphics rule');

    // Re-check 14-column AsciiGridBox at 21px XL font!
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await clickSelector(cdp, '[data-testid="more-open-map"]');
    await waitForSelector(cdp, '[data-testid="overlay-ascii-grid-box"]');
    const map21 = await cdp.evalJson(`
      const grid = document.querySelector('[data-testid="overlay-ascii-grid-box"]');
      const rect = grid.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        gridWidth: Math.round(rect.width),
        gridOverflow: grid.scrollWidth > grid.clientWidth + 1,
      };
    `);
    assert(map21.scrollWidth <= 360, `21px map scrollWidth ${map21.scrollWidth} > 360`);
    assert(
      map21.gridWidth <= 328 && !map21.gridOverflow,
      `21px AsciiGridBox broke 328px budget: ${map21.gridWidth}px`,
    );

    // Close overlay -> check 21px exploration mode & talk to 周教头 via direct 1-tap contextual button
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    const explore21 = await cdp.evalJson(`
      const entityRow = document.querySelector('[data-testid="exploration-entity-row"]');
      const quickRow = document.querySelector('[data-testid="exploration-quick-row"]');
      const tabNav = document.querySelector('[data-testid="bottom-tab-nav"]');
      const entityTops = entityRow
        ? [...entityRow.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top))
        : [0];
      const quickTops = [...quickRow.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top));
      const tabTops = [...tabNav.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top));
      return {
        scrollWidth: document.documentElement.scrollWidth,
        entitySingleRow: new Set(entityTops).size === 1,
        quickSingleRow: new Set(quickTops).size === 1,
        tabSingleRow: new Set(tabTops).size === 1,
      };
    `);
    assert(explore21.scrollWidth <= 360, `21px explore scrollWidth ${explore21.scrollWidth} > 360`);
    assert(explore21.entitySingleRow, '21px entity row wrapped');
    assert(explore21.quickSingleRow, '21px quick row wrapped');
    assert(explore21.tabSingleRow, '21px tab nav wrapped');

    // Talk to 周教头 (Mode B) via direct 1-tap contextual NPC pill
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_wu_instructor"]');
    await waitForSelector(cdp, '[data-testid="npc-action-TALK_NPC"]');
    await clickSelector(cdp, '[data-testid="npc-action-TALK_NPC"]');
    await sleep(80);

    // Verify Mode B folded bottom chrome -> scroll stage >= 700px (>90% of 780px!)
    const dialogue21 = await cdp.evalJson(`
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      return {
        stageHeight: Math.round(stage.getBoundingClientRect().height),
        hasBottomTab: Boolean(document.querySelector('[data-testid="bottom-tab-nav"]')),
      };
    `);
    assert(!dialogue21.hasBottomTab, 'Mode B dialogue failed to fold bottom tab nav');
    assert(
      dialogue21.stageHeight >= 700,
      `Mode B dialogue stage expected >= 700px, got ${dialogue21.stageHeight}`,
    );

    // Advance lines and claim 青钢长剑, then leave dialogue
    for (let i = 0; i < 4; i += 1) {
      const hasCont = await cdp.evalJson(`
        const links = [...document.querySelectorAll('.span-entity-link')];
        const cont = links.find((s) => s.textContent.includes('继续'));
        if (cont) { cont.click(); return true; }
        return false;
      `);
      if (!hasCont) break;
      await sleep(50);
    }
    await cdp.evalJson(`
      const links = [...document.querySelectorAll('.span-entity-link')];
      const grant = links.find((s) => s.textContent.includes('领受习武木牌'));
      if (grant) grant.click();
    `);
    await sleep(60);
    await clickSelector(cdp, '[data-testid="header-leave-dialogue-btn"]');
    await waitForSelector(cdp, '[data-testid="tab-inventory"]');

    // Equip 青钢长剑 in Inventory
    await clickSelector(cdp, '[data-testid="tab-inventory"]');
    await waitForSelector(cdp, '[data-testid="equip-item-item_long_sword"]');
    await clickSelector(cdp, '[data-testid="equip-item-item_long_sword"]');
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');

    // 4. Move north to 北郊林道 via 1-tap contextual exit -> Fight 疤面恶徒 in 生死决斗 at 21px XL font
    await clickSelector(cdp, '[data-testid="quick-exit-anping_north_road"]');
    await sleep(80);

    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_evil_ruffian"]');
    await waitForSelector(cdp, '[data-testid="npc-action-START_COMBAT"]');
    await cdp.evalJson(`
      const btns = [...document.querySelectorAll('[data-testid="quick-npc-sheet"] button')];
      const duel = btns.find((b) => b.textContent.includes('决斗'));
      if (!duel) throw new Error('Duel button not found');
      duel.click();
    `);
    await waitForSelector(cdp, '[data-testid="combat-command-deck"]');

    const combatDeck21 = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const selfLine = document.querySelector('[data-testid="combat-self-line"]');
      const enemyLine = document.querySelector('[data-testid="combat-enemy-line"]');
      const replayBtn = document.querySelector('[data-testid="combat-replay-btn"]');
      const r1 = [...document.querySelectorAll('[data-testid="combat-deck-row-1"] button')];
      const r2 = [...document.querySelectorAll('[data-testid="combat-deck-row-2"] button')];
      const all = [...r1, ...r2];
      return {
        scrollWidth: document.documentElement.scrollWidth,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        hasPinnedBanner: Boolean(selfLine && enemyLine && header.contains(selfLine) && header.contains(enemyLine)),
        hasReplayBtn: Boolean(replayBtn),
        selfWidth: selfLine ? Math.round(selfLine.getBoundingClientRect().width) : 0,
        enemyWidth: enemyLine ? Math.round(enemyLine.getBoundingClientRect().width) : 0,
        minHeight: Math.round(Math.min(...all.map((b) => b.getBoundingClientRect().height))),
        row1SingleLine: new Set(r1.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
        row2SingleLine: r2.length === 0 || new Set(r2.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
        hasHiddenZeroFpPlus: !document.querySelector('[data-testid="combat-fp-plus-cycle"]'),
      };
    `);
    assert(combatDeck21.scrollWidth <= 360, `21px combat scrollWidth ${combatDeck21.scrollWidth} > 360`);
    assert(
      combatDeck21.headerHeight >= 90 && combatDeck21.headerHeight <= 94,
      `21px combat 2-row pinned headerHeight broke 90..94px budget: ${combatDeck21.headerHeight}px`,
    );
    assert(
      combatDeck21.hasPinnedBanner && combatDeck21.hasReplayBtn,
      '21px combat header missing pinned two-row versus banner or replay button',
    );
    assert(
      combatDeck21.selfWidth <= 334 && combatDeck21.enemyWidth <= 334,
      `21px combat versus row exceeded 332px net width: self=${combatDeck21.selfWidth}, enemy=${combatDeck21.enemyWidth}`,
    );
    assert(
      combatDeck21.minHeight >= 44,
      `21px combat button minHeight expected >= 44px, got ${combatDeck21.minHeight}`,
    );
    assert(
      combatDeck21.row1SingleLine && combatDeck21.row2SingleLine,
      '21px combat command deck row wrapped onto two lines',
    );
    assert(
      combatDeck21.hasHiddenZeroFpPlus,
      '21px combat deck rendered useless 加力 control when maxfp === 0',
    );

    // Switch speed to 瞬出 (beat -> fast -> instant) so duel finishes swiftly
    await clickSelector(cdp, '[data-testid="combat-speed-cycle"]');
    await clickSelector(cdp, '[data-testid="combat-speed-cycle"]');

    // Execute Round 1, then test in-combat read-only [回放(1)] isolation (V11-E1-05)
    await clickSelector(cdp, '[data-testid="combat-attack-btn"]');
    await sleep(40);
    const stillFighting = await cdp.evalJson(
      `return Boolean(document.querySelector('[data-testid="combat-attack-btn"]'));`,
    );
    if (stillFighting) {
      await clickSelector(cdp, '[data-testid="combat-replay-btn"]');
      await waitForSelector(cdp, '[data-testid="overlay-sheet-replay"]');
      const replayIsolation = await cdp.evalJson(`
        const closeBtn = document.querySelector('[data-testid="close-overlay-btn"]');
        return {
          hasBackToMore: Boolean(document.querySelector('[data-testid="back-to-more-btn"]')),
          hasBottomTabs: Boolean(document.querySelector('[data-testid="bottom-tab-nav"]')),
          closeLabel: closeBtn ? closeBtn.textContent.trim() : '',
          hasRound1: Boolean(document.querySelector('[data-testid="replay-round-1"]')),
        };
      `);
      assert(
        !replayIsolation.hasBackToMore && !replayIsolation.hasBottomTabs,
        'In-combat replay leaked More/BottomTab escape hatch!',
      );
      assert(
        replayIsolation.closeLabel === '返回战局' && replayIsolation.hasRound1,
        `Unexpected in-combat replay state: ${JSON.stringify(replayIsolation)}`,
      );
      await clickSelector(cdp, '[data-testid="close-overlay-btn"]');
      await waitForSelector(cdp, '[data-testid="combat-attack-btn"]');
    }

    for (let round = 0; round < 35; round += 1) {
      const hasDangerChoice = await cdp.evalJson(
        `return Boolean(document.querySelector('[data-testid$="-trigger-danger"]'));`,
      );
      if (hasDangerChoice) break;
      const canAttack = await cdp.evalJson(
        `return Boolean(document.querySelector('[data-testid="combat-attack-btn"]'));`,
      );
      if (!canAttack) break;
      await clickSelector(cdp, '[data-testid="combat-attack-btn"]');
      await sleep(30);
    }

    await waitForSelector(cdp, '[data-testid$="-trigger-danger"]');
    const triggerLayout21 = await cdp.evalJson(`
      const btn = document.querySelector('[data-testid$="-trigger-danger"]');
      const r = btn.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        isReviewing: Boolean(document.querySelector('[data-testid="back-to-present-btn"]')),
      };
    `);
    assert(
      triggerLayout21.top >= 46 && triggerLayout21.bottom <= 780,
      `21px post-combat danger trigger off-screen vertically: top=${triggerLayout21.top}, bottom=${triggerLayout21.bottom}`,
    );
    assert(
      !triggerLayout21.isReviewing,
      `21px post-combat stage unexpectedly entered .is-reviewing during rapid combat clicks`,
    );

    // Wait past Cooldown 1 (400ms silent mount lock)
    await sleep(460);
    await clickSelector(cdp, '[data-testid$="-trigger-danger"]');
    await waitForSelector(cdp, '[data-testid$="-confirm-box"]');

    const confirmLayout21 = await cdp.evalJson(`
      const cancelBtn = document.querySelector('[data-testid$="-cancel-btn"]');
      const acceptBtn = document.querySelector('[data-testid$="-accept-btn"]');
      const cRect = cancelBtn.getBoundingClientRect();
      const aRect = acceptBtn.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        cancelTop: Math.round(cRect.top),
        acceptTop: Math.round(aRect.top),
        cancelLeft: Math.round(cRect.left),
        cancelRight: Math.round(cRect.right),
        acceptLeft: Math.round(aRect.left),
        acceptRight: Math.round(aRect.right),
        cancelHeight: Math.round(cRect.height),
        acceptHeight: Math.round(aRect.height),
        isReviewing: Boolean(document.querySelector('[data-testid="back-to-present-btn"]')),
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);

    assert(
      confirmLayout21.scrollWidth <= 360,
      `21px post-combat confirm scrollWidth ${confirmLayout21.scrollWidth} > 360`,
    );
    assert(
      confirmLayout21.cancelTop >= 56 &&
        confirmLayout21.cancelTop + confirmLayout21.cancelHeight <= 780,
      `21px post-combat confirm cancel button off-screen vertically: top=${confirmLayout21.cancelTop}, bottom=${confirmLayout21.cancelTop + confirmLayout21.cancelHeight}`,
    );
    assert(
      confirmLayout21.acceptTop >= 56 &&
        confirmLayout21.acceptTop + confirmLayout21.acceptHeight <= 780,
      `21px post-combat confirm accept button off-screen vertically: top=${confirmLayout21.acceptTop}, bottom=${confirmLayout21.acceptTop + confirmLayout21.acceptHeight}`,
    );
    assert(
      !confirmLayout21.isReviewing,
      `21px post-combat confirm unexpectedly stuck in .is-reviewing mode`,
    );
    assert(
      Math.abs(confirmLayout21.cancelTop - confirmLayout21.acceptTop) <= 1,
      `21px post-combat confirm buttons wrapped onto 2 lines! cancelTop=${confirmLayout21.cancelTop}, acceptTop=${confirmLayout21.acceptTop}`,
    );
    assert(
      confirmLayout21.acceptLeft >= confirmLayout21.cancelRight + 12,
      `21px post-combat confirm buttons lack left/right separation: cancelRight=${confirmLayout21.cancelRight}, acceptLeft=${confirmLayout21.acceptLeft}`,
    );
    assert(
      confirmLayout21.cancelHeight >= 44 && confirmLayout21.acceptHeight >= 44,
      `21px post-combat confirm touch height < 44px`,
    );
    assert(
      confirmLayout21.cancelLeft >= 0 && confirmLayout21.acceptRight <= 360,
      `21px post-combat confirm buttons out of 360px viewport bounds`,
    );
    assert(confirmLayout21.graphicCount === 0, 'Found graphic element in post-combat confirm');

    // Wait past Cooldown 2 (400ms morph lock) and complete execution
    await sleep(460);
    await clickSelector(cdp, '[data-testid$="-accept-btn"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    // Verify post-combat spoils & inline replay button stay retained on exploration stage (V11-E1-03)
    const postSpoilsCheck = await cdp.evalJson(`
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      const inlineReplay = document.querySelector('[data-testid="post-combat-inline-replay-btn"]');
      return {
        hasSpoilsText: stage.textContent.includes('斩杀了【疤面恶徒】'),
        hasInlineReplay: Boolean(inlineReplay),
      };
    `);
    assert(
      postSpoilsCheck.hasSpoilsText && postSpoilsCheck.hasInlineReplay,
      `Post-combat spoils or inline replay unexpectedly cleared: ${JSON.stringify(postSpoilsCheck)}`,
    );

    assert(
      cdp.pageExceptions.length === 0,
      `Uncaught page exceptions: ${cdp.pageExceptions.join(' | ')}`,
    );
    assert(
      cdp.consoleErrors.length === 0,
      `Browser console errors: ${cdp.consoleErrors.join(' | ')}`,
    );

    console.log(
      JSON.stringify({
        status: 'VIEWPORT_SMOKE_OK',
        viewport: '360x780@2x',
        createMetrics,
        explore17,
        map17,
        settings21,
        map21,
        dialogue21,
        combatDeck21,
        triggerLayout21,
        confirmLayout21,
        consoleErrors: 0,
        pageExceptions: 0,
      }),
    );
  } finally {
    if (cdp) cdp.close();
    await terminateChild(chromeProc);
    await terminateChild(previewProc);
    await sleep(150);
    try {
      fs.rmSync(tmpProfileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // Ignore temp dir cleanup error
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
