/* global process, console, setTimeout, clearTimeout, fetch, WebSocket, Buffer */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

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

function crc32Hex(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let b = 0; b < 8; b += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

function decodeWxm1Payload(code) {
  const parts = code.trim().split('.');
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const compressed = Buffer.from(b64 + pad, 'base64');
  return JSON.parse(zlib.inflateRawSync(compressed).toString('utf8'));
}

function encodeWxm1Payload(payloadObj) {
  const compressed = zlib.deflateRawSync(Buffer.from(JSON.stringify(payloadObj), 'utf8'), { level: 9 });
  const encoded = compressed.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `WXM1.${encoded}.${crc32Hex(compressed)}`;
}

async function importWxm1ViaSettings(cdp, wxm1Code) {
  await clickSelector(cdp, '[data-testid="tab-more"]');
  await clickSelector(cdp, '[data-testid="more-open-settings"]');
  const inputExists = await cdp.evalJson(`return Boolean(document.querySelector('[data-testid="wxm1-import-input"]'));`);
  if (!inputExists) {
    await clickSelector(cdp, '[data-testid="toggle-import-panel-btn"]');
    await waitForSelector(cdp, '[data-testid="wxm1-import-input"]');
  }
  await cdp.evalJson(`
    const el = document.querySelector('[data-testid="wxm1-import-input"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(wxm1Code)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  `);
  await clickSelector(cdp, '[data-testid="wxm1-import-submit-btn"]');
  await waitForSelector(cdp, '[data-testid="exploration-quick-row"]', 8000);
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
    this.worldBundleRequests = 0;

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
        if (typeof reqUrl === 'string' && reqUrl.includes('/content/wuxia-world.')) {
          this.worldBundleRequests += 1;
        }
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
        if (msg.params?.type === 'error' || msg.params?.type === 'warning') {
          const text = (msg.params.args ?? [])
            .map((a) => a.value ?? a.description ?? '')
            .join(' ');
          if (msg.params.type === 'error' || text.includes('preloaded')) {
            this.consoleErrors.push(`[${msg.params.type}] ${text}`);
          }
        }
      } else if (msg.method === 'Log.entryAdded') {
        const entry = msg.params?.entry;
        if (entry?.level === 'error' || (entry?.level === 'warning' && entry.text?.includes('preloaded'))) {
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

async function moveToRoom(cdp, targetNodeId) {
  await clickSelector(cdp, `[data-testid="quick-exit-${targetNodeId}"]`);
  await sleep(60);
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

    // 0. Ensure external wuxia-world JSON loaded cleanly & create view fits 1 single 360x780 screen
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
    assert(createMetrics.scrollWidth <= 360, `Create view overflow: ${createMetrics.scrollWidth} > 360`);
    assert(
      createMetrics.startBtnBottom <= 780 && createMetrics.startBtnHeight >= 44,
      `Create start btn off-screen: bottom=${createMetrics.startBtnBottom}, h=${createMetrics.startBtnHeight}`,
    );
    assert(createMetrics.graphicCount === 0, `Graphic tag found on create view`);

    // 1. Start new game -> Enters 安平小院 (anping_home) in 12-node wuxia-world at 17px default font
    await clickSelector(cdp, '[data-testid="start-game-btn"]');
    await waitForSelector(cdp, '[data-testid="pure-text-scroll-stage"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    const explore17 = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      const hint = document.querySelector('[data-testid="next-step-hint"]');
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
      const eastExit = document.querySelector('[data-testid="quick-exit-anping_west"]');
      const centerAnchor = document.querySelector('[data-testid="compass-center-anchor"]');
      const liveBar = document.querySelector('[data-testid="header-live-resources"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        stageHeight: Math.round(stage.getBoundingClientRect().height),
        tabCount: tabNav.querySelectorAll('button').length,
        minBtnHeight: Math.round(minBtnHeight),
        entitySingleRow: new Set(entityTops).size === 1,
        quickSingleRow: new Set(quickTops).size === 1,
        tabSingleRow: new Set(tabTops).size === 1,
        eastLockedRight: Boolean(eastExit && centerAnchor && eastExit.getBoundingClientRect().left >= centerAnchor.getBoundingClientRect().right),
        hasCenterAnchor: Boolean(centerAnchor && centerAnchor.textContent.includes('安平小院')),
        hasLiveBar: Boolean(liveBar && liveBar.textContent.includes('实战经验') && liveBar.textContent.includes('潜能')),
        hasNextHint: Boolean(hint && hint.textContent.includes('安平武馆')),
        hasZeroFpNoise: header.textContent.includes('内0/0') || header.textContent.includes('内 0/0'),
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(explore17.scrollWidth <= 360, `17px explore overflow: ${explore17.scrollWidth}`);
    assert(explore17.headerHeight >= 58 && explore17.headerHeight <= 64, `Header height ${explore17.headerHeight}`);
    assert(explore17.stageHeight >= 520, `Explore stage height ${explore17.stageHeight}`);
    assert(explore17.minBtnHeight >= 44, `Bottom button minHeight ${explore17.minBtnHeight}`);
    assert(
      explore17.tabCount === 5 &&
        explore17.entitySingleRow &&
        explore17.quickSingleRow &&
        explore17.tabSingleRow &&
        explore17.eastLockedRight &&
        explore17.hasCenterAnchor &&
        explore17.hasLiveBar,
      `Explore dock layout error: ${JSON.stringify(explore17)}`,
    );
    assert(explore17.hasNextHint && !explore17.hasZeroFpNoise && explore17.graphicCount === 0, `Explore flags failed: ${JSON.stringify(explore17)}`);

    // Check [休整] drawer at 安平小院 (strict mutual exclusion hides .context-dock; dual idle rates shown)
    await clickSelector(cdp, '[data-testid="header-resource-line"]');
    await waitForSelector(cdp, '[data-testid="quick-cultivate-drawer"]');
    const restHome = await cdp.evalJson(`
      const rate = document.querySelector('[data-testid="rest-idle-rate-note"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        dockHidden: !document.querySelector('.context-dock'),
        hasAutoRecover: Boolean(document.querySelector('[data-testid="quick-auto-recover-btn"]')?.textContent.includes('一键恢复')),
        hasBedRest: Boolean(document.querySelector('[data-testid="quick-rest-inn-btn"]')?.textContent.includes('床榻小憩')),
        hasIdleRate: Boolean(rate && rate.textContent.includes('实战经验') && rate.textContent.includes('离线不限时')),
      };
    `);
    assert(restHome.scrollWidth <= 360 && restHome.dockHidden && restHome.hasAutoRecover && restHome.hasBedRest && restHome.hasIdleRate, `Home rest drawer check failed: ${JSON.stringify(restHome)}`);
    await clickSelector(cdp, '[data-testid="header-resource-line"]');

    // 2. Move East to 安平镇西街 -> verify 1A center-anchored 4-way compass geometry, street rest has NO inn rest, inspect 青石老井 -> move East to 安平武馆
    await clickSelector(cdp, '[data-testid="quick-exit-anping_west"]');
    await sleep(60);
    const compassWest17 = await cdp.evalJson(`
      const n = document.querySelector('[data-testid="quick-exit-anping_north_road"]');
      const w = document.querySelector('[data-testid="quick-exit-anping_home"]');
      const c = document.querySelector('[data-testid="compass-center-anchor"]');
      const e = document.querySelector('[data-testid="quick-exit-anping_wuguan"]');
      const s = document.querySelector('[data-testid="quick-exit-anping_market"]');
      const nr = n?.getBoundingClientRect();
      const wr = w?.getBoundingClientRect();
      const cr = c?.getBoundingClientRect();
      const er = e?.getBoundingClientRect();
      const sr = s?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        hasFoldExits: Boolean(document.querySelector('[data-testid="quick-exits-btn"]')),
        allPresent: Boolean(nr && wr && cr && er && sr),
        centerText: c?.textContent?.trim() ?? '',
        nTop: nr ? Math.round(nr.top) : -1,
        wTop: wr ? Math.round(wr.top) : -1,
        eTop: er ? Math.round(er.top) : -1,
        sTop: sr ? Math.round(sr.top) : -1,
        wRight: wr ? Math.round(wr.right) : -1,
        cLeft: cr ? Math.round(cr.left) : -1,
        cRight: cr ? Math.round(cr.right) : -1,
        eLeft: er ? Math.round(er.left) : -1,
        westIsBack: w?.getAttribute('data-back') === 'true' && Boolean(w?.textContent?.includes('(回)')) && !w?.textContent?.includes('←'),
        minH: Math.round(Math.min(nr?.height ?? 0, wr?.height ?? 0, er?.height ?? 0, sr?.height ?? 0)),
      };
    `);
    assert(
      compassWest17.scrollWidth <= 360 &&
        !compassWest17.hasFoldExits &&
        compassWest17.allPresent &&
        compassWest17.centerText.includes('安平镇西街') &&
        compassWest17.nTop < compassWest17.wTop &&
        Math.abs(compassWest17.wTop - compassWest17.eTop) <= 1 &&
        compassWest17.wTop < compassWest17.sTop &&
        compassWest17.wRight <= compassWest17.cLeft &&
        compassWest17.cRight <= compassWest17.eLeft &&
        compassWest17.westIsBack &&
        compassWest17.minH >= 44,
      `4-way compass geometry error at 安平镇西街: ${JSON.stringify(compassWest17)}`,
    );
    await clickSelector(cdp, '[data-testid="quick-cultivate-btn"]');
    await waitForSelector(cdp, '[data-testid="quick-cultivate-drawer"]');
    const hasStreetRestLeak = await cdp.evalJson(`return Boolean(document.querySelector('[data-testid="quick-rest-inn-btn"]'));`);
    assert(!hasStreetRestLeak, 'Street rest drawer leaked inn/bed button');
    await clickSelector(cdp, '[data-testid="quick-cultivate-drawer"] .drawer-close-btn');

    await cdp.evalJson(`
      const well = [...document.querySelectorAll('.span-inspect-link')].find((s) => s.textContent.includes('青石老井'));
      if (!well) throw new Error('Inline inspectable 青石老井 not found');
      well.click();
    `);
    await sleep(60);

    // Move East to 安平武馆 -> verify 周教头 Realm Fog + talk + claim starter sword & badge + 1-tap dialogue-to-learn + equip sword
    await moveToRoom(cdp, 'anping_wuguan');
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_wu_instructor"]');
    await waitForSelector(cdp, '[data-testid="npc-sheet-realm"]');
    const wuFog = await cdp.evalJson(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        realmText: document.querySelector('[data-testid="npc-sheet-realm"]')?.textContent ?? '',
      };
    `);
    assert(wuFog.scrollWidth <= 360 && /不可估量|看不透深浅/.test(wuFog.realmText), `Expected realm fog on 周教头: ${JSON.stringify(wuFog)}`);

    await clickSelector(cdp, '[data-testid="npc-action-TALK_NPC"]');
    await sleep(80);
    const dialogue17 = await cdp.evalJson(`
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      return {
        stageHeight: Math.round(stage.getBoundingClientRect().height),
        hasBottomTab: Boolean(document.querySelector('[data-testid="bottom-tab-nav"]')),
      };
    `);
    assert(!dialogue17.hasBottomTab && dialogue17.stageHeight >= 700, `Dialogue mode height error: ${JSON.stringify(dialogue17)}`);

    for (let i = 0; i < 4; i += 1) {
      const moved = await cdp.evalJson(`
        const c = [...document.querySelectorAll('.span-entity-link')].find((s) => s.textContent.includes('继续'));
        if (c) { c.click(); return true; }
        return false;
      `);
      if (!moved) break;
      await sleep(50);
    }
    await waitForSelector(cdp, '[data-testid="dialogue-shortcut-learn"]');
    const dialogueLearnShortcut = await cdp.evalJson(`
      const btn = document.querySelector('[data-testid="dialogue-shortcut-learn"]');
      const label = btn?.querySelector('.dialogue-service-label');
      const arrow = btn?.querySelector('.dialogue-service-arrow');
      const r = btn?.getBoundingClientRect();
      const lr = label?.getBoundingClientRect();
      const ar = arrow?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        text: btn?.textContent ?? '',
        height: r ? Math.round(r.height) : 0,
        hasDualSpans: Boolean(label && arrow),
        arrowRightOfLabel: Boolean(lr && ar && ar.left >= lr.right),
        arrowSameLine: Boolean(lr && ar && Math.abs((ar.top + ar.bottom) / 2 - (lr.top + lr.bottom) / 2) <= 4),
      };
    `);
    assert(
      dialogueLearnShortcut.scrollWidth <= 360 &&
        dialogueLearnShortcut.text.includes('学武') &&
        dialogueLearnShortcut.height >= 44 &&
        dialogueLearnShortcut.height <= 52 &&
        dialogueLearnShortcut.hasDualSpans &&
        dialogueLearnShortcut.arrowRightOfLabel &&
        dialogueLearnShortcut.arrowSameLine,
      `Dialogue learn shortcut error: ${JSON.stringify(dialogueLearnShortcut)}`,
    );

    await cdp.evalJson(`
      const grant = [...document.querySelectorAll('.span-entity-link')].find((s) => s.textContent.includes('领受'));
      if (grant) grant.click();
    `);
    await sleep(60);
    for (let i = 0; i < 4; i += 1) {
      const moved = await cdp.evalJson(`
        const c = [...document.querySelectorAll('.span-entity-link')].find((s) => s.textContent.includes('继续'));
        if (c) { c.click(); return true; }
        return false;
      `);
      if (!moved) break;
      await sleep(50);
    }
    // 1-tap jump from dialogue directly into 周教头 learn drawer!
    await clickSelector(cdp, '[data-testid="dialogue-shortcut-learn"]');
    await waitForSelector(cdp, '[data-testid="npc-learn-section"]');
    const learnDrawer17 = await cdp.evalJson(`
      const firstBtn = document.querySelector('[data-testid="npc-learn-section"] .rs-ls > button');
      const qingfengBtn = document.querySelector('[data-testid="learn-skill-skill_qingfeng_sword"]');
      const swordBtn = document.querySelector('[data-testid="learn-skill-basic_sword"]');
      const drawer = document.querySelector('[data-testid="quick-npc-sheet"]');
      const learnSec = document.querySelector('[data-testid="npc-learn-section"]');
      const granToggle = document.querySelector('[data-testid="npc-learn-granularity-toggle"]');
      const potLine = document.querySelector('[data-testid="npc-learn-pot-line"]');
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      const qr = qingfengBtn?.getBoundingClientRect();
      const dr = drawer?.getBoundingClientRect();
      const drawerStyle = drawer ? getComputedStyle(drawer) : null;
      const secStyle = learnSec ? getComputedStyle(learnSec) : null;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        dockHidden: !document.querySelector('.context-dock'),
        stageHeightWithDrawer: stage ? Math.round(stage.getBoundingClientRect().height) : 0,
        hasTabChar: Boolean(document.querySelector('[data-testid="tab-character"]')),
        firstIsQingfeng: firstBtn === qingfengBtn,
        qingfengText: qingfengBtn?.textContent ?? '',
        swordText: swordBtn?.textContent ?? '',
        potLineText: potLine?.textContent ?? '',
        qingfengVisibleInDrawer: Boolean(qr && dr && qr.top >= dr.top && qr.bottom <= dr.bottom + 2),
        focusedPaddingLeft: secStyle?.paddingLeft ?? '',
        drawerScrollPaddingTop: drawerStyle?.scrollPaddingTop ?? '',
        focusedScrollMarginTop: secStyle?.scrollMarginTop ?? '',
        hasSegmentedGran: Boolean(granToggle && granToggle.textContent.includes('学满') && granToggle.textContent.includes('升1级')),
      };
    `);
    assert(
      learnDrawer17.scrollWidth <= 360 &&
        learnDrawer17.dockHidden &&
        learnDrawer17.stageHeightWithDrawer >= 160 &&
        learnDrawer17.hasTabChar &&
        learnDrawer17.firstIsQingfeng &&
        learnDrawer17.qingfengText.includes('学 入·清风剑法') &&
        learnDrawer17.swordText.includes('学 · 基本剑法') &&
        learnDrawer17.potLineText.includes('实战经验') &&
        learnDrawer17.potLineText.includes('潜能') &&
        learnDrawer17.qingfengVisibleInDrawer &&
        learnDrawer17.focusedPaddingLeft === '10px' &&
        learnDrawer17.drawerScrollPaddingTop === '56px' &&
        learnDrawer17.focusedScrollMarginTop === '56px' &&
        learnDrawer17.hasSegmentedGran,
      `Dialogue->Learn drawer jump error: ${JSON.stringify(learnDrawer17)}`,
    );
    await clickSelector(cdp, '[data-testid="quick-npc-sheet"] .drawer-close-btn');

    // Equip 青钢长剑
    await clickSelector(cdp, '[data-testid="tab-inventory"]');
    await waitForSelector(cdp, '[data-testid="equip-item-item_long_sword"]');
    await clickSelector(cdp, '[data-testid="equip-item-item_long_sword"]');
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');

    // 3. Move West to 西街 (verify revisit 环顾 works!) -> South to 青石集市 -> test flat 3-NPC dock + Shop Buy & 70% Pawnshop Sell
    await moveToRoom(cdp, 'anping_west');
    await cdp.evalJson(`
      const look = [...document.querySelectorAll('.span-inspect-link[data-voronoi-target="true"]')].find((s) => s.textContent === '环顾');
      if (!look) throw new Error('Revisit inline 环顾 link not found');
      look.click();
    `);
    await sleep(60);

    await moveToRoom(cdp, 'anping_market');
    const market3Npc = await cdp.evalJson(`
      const tailor = document.querySelector('[data-testid="quick-npc-direct-npc_anping_zhang_tailor"]');
      const butcher = document.querySelector('[data-testid="quick-npc-direct-npc_anping_sun_butcher"]');
      const pawn = document.querySelector('[data-testid="quick-npc-direct-npc_anping_pawn_boss"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        hasFoldNpc: Boolean(document.querySelector('[data-testid="quick-npcs-btn"]')),
        hasFoldExit: Boolean(document.querySelector('[data-testid="quick-exits-btn"]')),
        tailorText: tailor?.textContent ?? '',
        butcherText: butcher?.textContent ?? '',
        pawnText: pawn?.textContent ?? '',
      };
    `);
    assert(
      market3Npc.scrollWidth <= 360 &&
        !market3Npc.hasFoldNpc &&
        !market3Npc.hasFoldExit &&
        market3Npc.tailorText.includes('·商') &&
        market3Npc.butcherText.includes('·商') &&
        market3Npc.pawnText.includes('·当'),
      `Market 3-NPC flat dock error: ${JSON.stringify(market3Npc)}`,
    );

    // Open 孙二屠夫 directly -> buy 1 item -> check 360px overflow
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_anping_sun_butcher"]');
    await waitForSelector(cdp, '[data-testid="shop-buy-section"]');
    await clickSelector(cdp, '[data-testid="shop-buy-item_fresh_pork"]');
    const shopBuyMetrics = await cdp.evalJson(`return { scrollWidth: document.documentElement.scrollWidth };`);
    assert(shopBuyMetrics.scrollWidth <= 360, `Shop buy drawer overflow: ${shopBuyMetrics.scrollWidth}`);

    // Close 孙二屠夫 drawer via 江湖 tab -> open 钱掌柜 directly -> verify 70% pawn section & pawn item_fresh_pork
    await clickSelector(cdp, '[data-testid="tab-jianghu"]');
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_anping_pawn_boss"]');
    await waitForSelector(cdp, '[data-testid="shop-pawn-section"]');
    await clickSelector(cdp, '[data-testid="shop-sell-item_fresh_pork"]');
    const shopPawnMetrics = await cdp.evalJson(`return { scrollWidth: document.documentElement.scrollWidth };`);
    assert(shopPawnMetrics.scrollWidth <= 360, `Shop pawn drawer overflow: ${shopPawnMetrics.scrollWidth}`);
    await clickSelector(cdp, '[data-testid="quick-npc-sheet"] .drawer-close-btn');

    // 4. Open 更多 -> verify top-of-screen check-update-btn + plain-language hub -> 12-node 14-column AsciiGridBox map at 17px, then switch to 21px XL font -> verify Map, Help, Settings WXM1
    await clickSelector(cdp, '[data-testid="tab-more"]');
    await waitForSelector(cdp, '[data-testid="more-version-card"]');
    const moreTop17 = await cdp.evalJson(`
      const sheet = document.querySelector('[data-testid="overlay-sheet-more"]');
      const card = document.querySelector('[data-testid="more-version-card"]');
      const btn = document.querySelector('[data-testid="check-update-btn"]');
      const cr = card?.getBoundingClientRect();
      const br = btn?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        zeroVerticalScroll: Boolean(sheet && sheet.scrollHeight <= sheet.clientHeight + 2),
        cardTop: cr ? Math.round(cr.top) : -1,
        btnBottom: br ? Math.round(br.bottom) : -1,
        btnHeight: br ? Math.round(br.height) : 0,
        menuCount: sheet ? sheet.querySelectorAll('.more-nav-item').length : 0,
        hasAdvToggle: Boolean(document.querySelector('[data-testid="toggle-advanced-prefs-btn"]')),
        settingsLabel: document.querySelector('[data-testid="more-open-settings"]')?.textContent ?? '',
      };
    `);
    assert(
      moreTop17.scrollWidth <= 360 &&
        moreTop17.zeroVerticalScroll &&
        moreTop17.cardTop >= 58 &&
        moreTop17.btnBottom <= 300 &&
        moreTop17.btnHeight >= 44 &&
        moreTop17.menuCount === 4 &&
        !moreTop17.hasAdvToggle &&
        moreTop17.settingsLabel.includes('存档'),
      `More tab top update card error: ${JSON.stringify(moreTop17)}`,
    );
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
    assert(map17.scrollWidth <= 360 && map17.gridWidth <= 328 && !map17.gridOverflow, `17px 12-node map error: ${JSON.stringify(map17)}`);
    assert(map17.cellCount === 14 * 9, `Expected 14x9=126 grid cells for 12-node Anping Town, got ${map17.cellCount}`);

    // Switch body font 17px -> 21px via segmented control
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await clickSelector(cdp, '[data-testid="pref-fontsize-21"]');

    // Settings + WXM1 export at 21px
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
    assert(settings21.scrollWidth <= 360 && settings21.headerFontPx === '14px' && settings21.sheetFontPx === '21px', `21px settings error: ${JSON.stringify(settings21)}`);
    assert(settings21.wxm1ValidPrefix && settings21.wxm1Length <= 3000, `Invalid WXM1: ${settings21.wxm1Length}`);

    // 玩法指南 (6 classic wuxia guide cards at 21px)
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await clickSelector(cdp, '[data-testid="more-open-help"]');
    await waitForSelector(cdp, '[data-testid="overlay-sheet-help"]');
    const help21 = await cdp.evalJson(`
      const body = document.querySelector('[data-testid="help-guide-body"]');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        cardCount: body ? body.querySelectorAll('.soft-card').length : 0,
        tabCount: document.querySelectorAll('[data-testid="bottom-tab-nav"] button').length,
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(help21.scrollWidth <= 360 && help21.cardCount === 6 && help21.tabCount === 5 && help21.graphicCount === 0, `21px help error: ${JSON.stringify(help21)}`);

    // 12-node map at 21px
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
    assert(map21.scrollWidth <= 360 && map21.gridWidth <= 328 && !map21.gridOverflow, `21px map error: ${JSON.stringify(map21)}`);
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');

    // 5. Move North to 西街 -> North to 北郊林道 -> Duel 疤面恶徒 at 21px using Auto-Combat!
    await moveToRoom(cdp, 'anping_west');
    await moveToRoom(cdp, 'anping_north_road');

    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_evil_ruffian"]');
    await waitForSelector(cdp, '[data-testid="npc-action-START_COMBAT"]');
    await cdp.evalJson(`
      const duel = [...document.querySelectorAll('[data-testid="quick-npc-sheet"] button')].find((b) => b.textContent.trim() === '决斗');
      if (!duel) throw new Error('Duel button not found');
      duel.click();
    `);
    await waitForSelector(cdp, '[data-testid="combat-command-deck"]');

    const combatDeck21 = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const stage = document.querySelector('[data-testid="pure-text-scroll-stage"]');
      const selfLine = document.querySelector('[data-testid="combat-self-line"]');
      const enemyLine = document.querySelector('[data-testid="combat-enemy-line"]');
      const barCount = document.querySelectorAll('.vs-bar, .vs-fill, .vs-cap, progress, meter').length;
      const r1 = [...document.querySelectorAll('[data-testid="combat-deck-row-1"] button')];
      const r2 = [...document.querySelectorAll('[data-testid="combat-deck-row-2"] button')];
      const all = [...r1, ...r2];
      return {
        scrollWidth: document.documentElement.scrollWidth,
        headerHeight: Math.round(header.getBoundingClientRect().height),
        selfWidth: selfLine ? Math.round(selfLine.getBoundingClientRect().width) : 0,
        enemyWidth: enemyLine ? Math.round(enemyLine.getBoundingClientRect().width) : 0,
        barCount,
        stageIsCombat: Boolean(stage && stage.classList.contains('is-combat')),
        stageFontPx: stage ? getComputedStyle(stage).fontSize : '',
        minHeight: Math.round(Math.min(...all.map((b) => b.getBoundingClientRect().height))),
        row1SingleLine: new Set(r1.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
        row2SingleLine: r2.length === 0 || new Set(r2.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1,
        hasAutoBtn: Boolean(document.querySelector('[data-testid="combat-auto-btn"]')),
      };
    `);
    assert(
      combatDeck21.scrollWidth <= 360 &&
        combatDeck21.headerHeight >= 95 &&
        combatDeck21.headerHeight <= 210 &&
        combatDeck21.selfWidth === combatDeck21.enemyWidth &&
        combatDeck21.barCount === 0 &&
        combatDeck21.stageIsCombat &&
        combatDeck21.stageFontPx === '21px' &&
        combatDeck21.row1SingleLine &&
        combatDeck21.row2SingleLine &&
        combatDeck21.minHeight >= 44 &&
        combatDeck21.hasAutoBtn,
      `21px combat deck error: ${JSON.stringify(combatDeck21)}`,
    );

    // Switch speed to 瞬 (慢 -> 快 -> 瞬), execute 1 attack to verify v1.1.6 dashed posture tag (.vs-pt) & headerHeight <= 210, then Auto-Combat!
    await clickSelector(cdp, '[data-testid="combat-speed-cycle"]');
    await clickSelector(cdp, '[data-testid="combat-speed-cycle"]');
    await clickSelector(cdp, '[data-testid="combat-attack-btn"]');
    const combatPtCheck = await cdp.evalJson(`
      const header = document.querySelector('[data-testid="pure-text-status-header"]');
      const pts = [...document.querySelectorAll('.vs-sts > .vs-pt')];
      const inCombat = Boolean(document.querySelector('[data-testid="combat-command-deck"]'));
      return {
        inCombat,
        scrollWidth: document.documentElement.scrollWidth,
        headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
        barCount: document.querySelectorAll('.vs-bar, .vs-fill, .vs-cap, progress, meter').length,
        ptCount: pts.length,
        ptDashed: pts.every((el) => getComputedStyle(el).borderStyle === 'dashed'),
        ptWeight: pts.every((el) => getComputedStyle(el).fontWeight === '400'),
      };
    `);
    assert(
      combatPtCheck.scrollWidth <= 360 &&
        combatPtCheck.barCount === 0 &&
        (!combatPtCheck.inCombat ||
          (combatPtCheck.headerHeight <= 210 &&
            combatPtCheck.ptCount >= 1 &&
            combatPtCheck.ptDashed &&
            combatPtCheck.ptWeight)),
      `v1.1.6 posture tag combat check error: ${JSON.stringify(combatPtCheck)}`,
    );
    if (combatPtCheck.inCombat) {
      await clickSelector(cdp, '[data-testid="combat-auto-btn"]');
    }

    // Wait up to 8s for auto-combat to finish duel & pause cleanly at post_combat_choice
    await waitForSelector(cdp, '[data-testid$="-trigger-danger"]', 8000);
    const triggerLayout21 = await cdp.evalJson(`
      const btn = document.querySelector('[data-testid$="-trigger-danger"]');
      const r = btn.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        isReviewing: Boolean(document.querySelector('[data-testid="back-to-present-btn"]')),
      };
    `);
    assert(triggerLayout21.top >= 46 && triggerLayout21.bottom <= 780 && !triggerLayout21.isReviewing, `Post-combat trigger error: ${JSON.stringify(triggerLayout21)}`);

    await sleep(460);
    await clickSelector(cdp, '[data-testid$="-trigger-danger"]');
    await waitForSelector(cdp, '[data-testid$="-confirm-box"]');
    const confirmLayout21 = await cdp.evalJson(`
      const cRect = document.querySelector('[data-testid$="-cancel-btn"]').getBoundingClientRect();
      const aRect = document.querySelector('[data-testid$="-accept-btn"]').getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        sameRow: Math.abs(cRect.top - aRect.top) <= 1,
        separated: aRect.left >= cRect.right + 12,
        minHeight: Math.round(Math.min(cRect.height, aRect.height)),
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(confirmLayout21.scrollWidth <= 360 && confirmLayout21.sameRow && confirmLayout21.separated && confirmLayout21.minHeight >= 44 && confirmLayout21.graphicCount === 0, `Confirm layout error: ${JSON.stringify(confirmLayout21)}`);

    await sleep(460);
    await clickSelector(cdp, '[data-testid$="-accept-btn"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    // 6. v1.0.0 Full 44-Node Features at 21px XL font:
    //    Bounty + Journal (6/6 steles, collapsed resolved rumors) + 9-Anchor Fly + Manual 400ms Xiaoyao + Forge/Reforge + Guixu Ending!
    await clickSelector(cdp, '[data-testid="tab-more"]');
    await clickSelector(cdp, '[data-testid="more-open-settings"]');
    await clickSelector(cdp, '[data-testid="export-wxm1-btn"]');
    await waitForSelector(cdp, '[data-testid="wxm1-export-output"]');
    const baseWxm1 = await cdp.evalJson(`return document.querySelector('[data-testid="wxm1-export-output"]').value;`);
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');

    const payload = decodeWxm1Payload(baseWxm1);
    const s = payload.s;
    const allAnchorNodes = [
      'anping_west',
      'central_crossroads',
      'hanmei_pass',
      'yuntai_foot',
      'zhenyuan_gate',
      'chilian_post',
      'huajian_path',
      'jianlu_gate',
      'xuanying_ferry',
    ];
    s.currentNodeId = 'anping_yamen';
    s.visitedNodeIds = Array.from(new Set([...s.visitedNodeIds, 'anping_yamen', 'jianlu_furnace', 'guixu_altar', ...allAnchorNodes]));
    s.player.exp = 600000;
    s.player.gold = 200000;
    s.player.potential = 2000;
    s.player.morals = 188;
    s.player.age = 100;
    s.player.maxfp = 1800;
    s.player.fp = 1800;
    s.player.skills['basic_dodge'] = { level: 140, progress: 0 };
    s.player.skills['basic_parry'] = { level: 140, progress: 0 };
    s.player.skills['skill_literacy'] = { level: 100, progress: 0 };
    s.inventory = [
      ...s.inventory.filter((i) => i.itemId !== 'item_manual_shenfa_scroll'),
      { itemId: 'item_manual_shenfa_scroll', quantity: 1 },
    ];
    s.keyCollectibles = [
      'key_p3_stele_xuanzhen',
      'key_p3_stele_bagua',
      'key_p3_stele_lingxue',
      'key_p3_stele_huajian',
      'key_p3_stele_chilian',
      'key_p3_stele_xuanying',
    ];
    s.flags['flag_p3_jianlu_trial_done'] = true;
    s.npcOverrides['npc_p3_guixu_shadow'] = { defeatedCount: 1 };
    s.rumors = [
      { id: 'rumor_anping_six_steles', text: '', status: 'active' },
      { id: 'rumor_wuguan_badge', text: '', status: 'resolved' },
    ];

    await importWxm1ViaSettings(cdp, encodeWxm1Payload(payload));

    // 6a. Accept righteous bounty from 陈捕头 -> auto-closes drawer & renders .gd-bar -> check Journal (第1/5环 + 6/6 steles + collapsed resolved rumors + 400ms abandon)
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_anping_chen_butou"]');
    await clickSelector(cdp, '[data-testid="npc-action-ACCEPT_BOUNTY"]');
    await waitForSelector(cdp, '[data-testid="map-guide-bar"]');
    const guideBarCheck = await cdp.evalJson(`
      const bar = document.querySelector('[data-testid="map-guide-bar"]');
      const btns = bar ? [...bar.querySelectorAll('button')] : [];
      return {
        scrollWidth: document.documentElement.scrollWidth,
        drawerClosed: !document.querySelector('[data-testid="quick-npc-sheet"]'),
        barText: bar?.textContent ?? '',
        btnCount: btns.length,
        hasStepSpan: Boolean(bar?.querySelector('.gd-st')),
      };
    `);
    assert(
      guideBarCheck.scrollWidth <= 360 &&
        guideBarCheck.drawerClosed &&
        guideBarCheck.barText.includes('赏·') &&
        guideBarCheck.btnCount <= 2 &&
        guideBarCheck.hasStepSpan,
      `v1.1.6 map-guide-bar error: ${JSON.stringify(guideBarCheck)}`,
    );
    await clickSelector(cdp, '[data-testid="tab-more"]');
    await clickSelector(cdp, '[data-testid="more-open-journal"]');
    await waitForSelector(cdp, '[data-testid="journal-active-bounty-card"]');
    const journalV100 = await cdp.evalJson(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        hasBounty: Boolean(document.querySelector('[data-testid="journal-active-bounty-card"]')),
        hasRingText: (document.querySelector('[data-testid="journal-active-bounty-card"]')?.textContent ?? '').includes('第1/5环'),
        stelesText: document.querySelector('[data-testid="journal-steles-progress"]')?.textContent ?? '',
        resolvedHidden: !document.querySelector('[data-testid="journal-resolved-rumors"]'),
      };
    `);
    assert(
      journalV100.scrollWidth <= 360 &&
        journalV100.hasBounty &&
        journalV100.hasRingText &&
        journalV100.stelesText.includes('6 / 6') &&
        journalV100.resolvedHidden,
      `v1.0.0 Journal check error: ${JSON.stringify(journalV100)}`,
    );
    await clickSelector(cdp, '[data-testid="journal-abandon-bounty-btn"]');
    await sleep(460);
    await clickSelector(cdp, '[data-testid="abandon-bounty-accept-btn"]');

    // 6b. Map -> 江湖总览 -> plain-text region list + quick landmarks above 10 fly anchors -> fly to 剑炉谷口
    await clickSelector(cdp, '[data-testid="back-to-more-btn"]');
    await clickSelector(cdp, '[data-testid="more-open-map"]');
    await clickSelector(cdp, '[data-testid="map-scope-world"]');
    await waitForSelector(cdp, '[data-testid="world-region-list"]');
    await waitForSelector(cdp, '[data-testid="map-quick-landmarks"]');
    await waitForSelector(cdp, '[data-testid="fly-anchor-list"]');
    const flyMetrics = await cdp.evalJson(`
      const regionList = document.querySelector('[data-testid="world-region-list"]');
      const lmRect = document.querySelector('[data-testid="map-quick-landmarks"]')?.getBoundingClientRect();
      const flyRect = document.querySelector('[data-testid="fly-anchor-list"]')?.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        hasRegionList: Boolean(regionList && regionList.textContent.includes('当前在此') && regionList.textContent.includes('已去过')),
        landmarksAboveFly: Boolean(lmRect && flyRect && lmRect.top < flyRect.top),
        anchorCount: document.querySelectorAll('[data-testid^="fly-anchor-anchor_"]').length,
      };
    `);
    assert(
      flyMetrics.scrollWidth <= 360 &&
        flyMetrics.hasRegionList &&
        flyMetrics.landmarksAboveFly &&
        flyMetrics.anchorCount === 10,
      `10-anchor fly check error: ${JSON.stringify(flyMetrics)}`,
    );
    await clickSelector(cdp, '[data-testid="fly-anchor-anchor_jianlu_gate"]');
    await waitForSelector(cdp, '[data-testid="exploration-quick-row"]');

    // 6c. Inventory -> Manual live pot + segmented granularity toggle + 400ms Xiaoyao confirmation -> accept -> 逍遥散人
    await clickSelector(cdp, '[data-testid="tab-inventory"]');
    await waitForSelector(cdp, '[data-testid="inventory-manual-pot-line"]');
    const manualBagMetrics = await cdp.evalJson(`
      return {
        scrollWidth: document.documentElement.scrollWidth,
        potText: document.querySelector('[data-testid="inventory-manual-pot-line"]')?.textContent ?? '',
        granText: document.querySelector('[data-testid="inventory-manual-granularity-toggle"]')?.textContent ?? '',
      };
    `);
    assert(
      manualBagMetrics.scrollWidth <= 360 &&
        manualBagMetrics.potText.includes('潜能') &&
        manualBagMetrics.granText.includes('学满'),
      `v1.0.0 Manual bag header error: ${JSON.stringify(manualBagMetrics)}`,
    );
    await clickSelector(cdp, '[data-testid="study-manual-item_manual_shenfa_scroll-skill_xiaoyao_liufeng_step"]');
    await waitForSelector(cdp, '[data-testid="study-manual-xiaoyao-confirm-box"]');
    await sleep(460);
    await clickSelector(cdp, '[data-testid="study-manual-xiaoyao-accept-btn"]');
    await clickSelector(cdp, '[data-testid="close-overlay-btn"]');

    // 6d. Move East to 百炼剑炉 -> Forge 青霜 + 400ms Reforge compare -> 换用新兵 -> check M1-PLAN-E-03 equipped display
    await moveToRoom(cdp, 'jianlu_furnace');
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_p3_jianlu_feng_bailian"]');
    await waitForSelector(cdp, '[data-testid="npc-forge-section"]');
    await cdp.evalJson(`
      const el = document.querySelector('[data-testid="forge-name-input"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, '青霜');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    `);
    await clickSelector(cdp, '[data-testid="forge-submit-btn"]');
    await waitForSelector(cdp, '[data-testid="forge-reforge-btn"]');
    await clickSelector(cdp, '[data-testid="forge-reforge-btn"]');
    await waitForSelector(cdp, '[data-testid="forge-reforge-confirm-confirm-box"]');
    await sleep(460);
    await clickSelector(cdp, '[data-testid="forge-reforge-confirm-accept-btn"]');
    await waitForSelector(cdp, '[data-testid="forge-compare-box"]');
    const forgeMetrics = await cdp.evalJson(`return { scrollWidth: document.documentElement.scrollWidth };`);
    assert(forgeMetrics.scrollWidth <= 360, `Forge compare overflow: ${forgeMetrics.scrollWidth}`);
    await clickSelector(cdp, '[data-testid="forge-use-new-btn"]');

    // 6e. Jump to 归墟古坛 via WXM1 -> Trigger 正道沧桑 Ending scroll & verify 11-tier epitaph + 继续游历江湖
    const payloadEnding = decodeWxm1Payload(encodeWxm1Payload(payload));
    payloadEnding.s.currentNodeId = 'guixu_altar';
    await importWxm1ViaSettings(cdp, encodeWxm1Payload(payloadEnding));
    await clickSelector(cdp, '[data-testid="quick-npc-direct-npc_p3_guixu_shadow"]');
    await clickSelector(cdp, '[data-testid="npc-action-TALK_NPC"]');
    for (let i = 0; i < 6; i += 1) {
      const done = await cdp.evalJson(`
        const end = [...document.querySelectorAll('.span-entity-link')].find((el) => el.textContent.includes('铭刻「正道沧桑」终局'));
        if (end) { end.click(); return 'DONE'; }
        const cont = [...document.querySelectorAll('.span-entity-link')].find((el) => el.textContent.includes('继续'));
        if (cont) { cont.click(); return 'NEXT'; }
        return 'NONE';
      `);
      await sleep(60);
      if (done === 'DONE' || done === 'NONE') break;
    }
    await waitForSelector(cdp, '[data-testid="overlay-sheet-ending"]');
    const endingMetrics21 = await cdp.evalJson(`
      const card = document.querySelector('.ending-epitaph-card');
      const cs = card ? getComputedStyle(card) : null;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        title: document.querySelector('[data-testid="ending-title"]')?.textContent ?? '',
        epitaph: document.querySelector('[data-testid="ending-epitaph-title"]')?.textContent ?? '',
        hasLeaveDialogueBtn: Boolean(document.querySelector('[data-testid="header-leave-dialogue-btn"]')),
        epitaphBorderLeftWidth: cs ? cs.borderLeftWidth : '',
        graphicCount: document.querySelectorAll('svg, canvas, img').length,
      };
    `);
    assert(
      endingMetrics21.scrollWidth <= 360 &&
        endingMetrics21.title.includes('正道沧桑') &&
        endingMetrics21.epitaph.length >= 4 &&
        !endingMetrics21.hasLeaveDialogueBtn &&
        endingMetrics21.epitaphBorderLeftWidth === '3px' &&
        endingMetrics21.graphicCount === 0,
      `Ending scroll 21px error: ${JSON.stringify(endingMetrics21)}`,
    );
    await clickSelector(cdp, '[data-testid="ending-continue-btn"]');

    assert(cdp.worldBundleRequests === 1, `Expected exactly 1 world bundle fetch (preload cache hit), got ${cdp.worldBundleRequests}`);
    assert(cdp.pageExceptions.length === 0, `Uncaught page exceptions: ${cdp.pageExceptions.join(' | ')}`);
    assert(cdp.consoleErrors.length === 0, `Browser console errors: ${cdp.consoleErrors.join(' | ')}`);

    console.log(
      JSON.stringify({
        status: 'VIEWPORT_SMOKE_OK',
        viewport: '360x780@2x',
        worldBundleRequests: cdp.worldBundleRequests,
        createMetrics,
        explore17,
        compassWest17,
        wuFog,
        dialogueLearnShortcut,
        learnDrawer17,
        market3Npc,
        moreTop17,
        shopBuyMetrics,
        shopPawnMetrics,
        map17,
        settings21,
        help21,
        map21,
        combatDeck21,
        triggerLayout21,
        confirmLayout21,
        journalV100,
        flyMetrics,
        forgeMetrics,
        endingMetrics21,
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
