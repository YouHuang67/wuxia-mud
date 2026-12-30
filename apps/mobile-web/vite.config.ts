import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const appRootDir = path.dirname(fileURLToPath(import.meta.url));
const appVersion = (
  JSON.parse(fs.readFileSync(path.join(appRootDir, 'package.json'), 'utf8')) as {
    version: string;
  }
).version;
const localRequire = createRequire(import.meta.url);
const VIRTUAL_WORLD_URL_ID = 'virtual:wuxia-world-url';
const RESOLVED_VIRTUAL_WORLD_URL_ID = '\0virtual:wuxia-world-url';
const RESOLVED_VIRTUAL_RUMOR_EXTRACTOR_ID = '\0virtual:wuxia-rumor-extractor';
const worldBundleFsPath = fileURLToPath(
  new URL('../../packages/content-schema/dist/wuxia-world.bundle.json', import.meta.url),
);
const registryFsPath = fileURLToPath(
  new URL('../../packages/content-schema/src/registry.ts', import.meta.url),
);
const normalizedRegistryFsPath = registryFsPath.split(path.sep).join('/');

const ZERO_ZOD_RUMOR_EXTRACTOR_CODE = `
function walkEffects(effects, visitor) {
  if (!Array.isArray(effects)) return;
  for (const eff of effects) {
    if (!eff || typeof eff !== 'object') continue;
    visitor(eff);
    if (eff.type === 'random_branch' && Array.isArray(eff.branches)) {
      for (const b of eff.branches) {
        if (b && Array.isArray(b.effects)) walkEffects(b.effects, visitor);
      }
    }
  }
}
export function extractRumorTextMap(bundle) {
  const map = new Map();
  const rec = (eff) => {
    if (eff.type === 'add_rumor' && typeof eff.rumor_id === 'string' && !map.has(eff.rumor_id)) {
      map.set(eff.rumor_id, String(eff.text ?? ''));
    }
  };
  for (const n of bundle.nodes ?? []) {
    for (const ins of n.inline_inspectables ?? []) walkEffects(ins.effects, rec);
  }
  for (const it of bundle.items ?? []) walkEffects(it.use_effects, rec);
  for (const dlg of bundle.dialogues ?? []) {
    for (const dn of Object.values(dlg.nodes ?? {})) {
      for (const ch of dn.choices ?? []) walkEffects(ch.effects, rec);
    }
  }
  return map;
}
`;

function loadWorldBundleAsset(): { source: string; fileName: string; publicUrl: string } {
  const raw = fs.readFileSync(worldBundleFsPath, 'utf8');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const source = JSON.stringify(parsed);
  const hash12 = crypto.createHash('sha256').update(source).digest('hex').slice(0, 12);
  const fileName = `content/wuxia-world.${hash12}.json`;
  return { source, fileName, publicUrl: `./${fileName}` };
}

/**
 * Externalizes `wuxia-world.<hash12>.json` into `content/` (physically isolated from `assets/*.{js,css}`),
 * re-exports ONLY `createContentRegistry` from `registry.ts` (zero Zod in browser bundle [ENG-V020-01]),
 * serves it cleanly in `vite dev`, emits it for both `dist-pwa` (Workbox 6/6 sha256 SRI) and `dist-cap` (0 sw.js),
 * and injects a same-origin `<link rel="preload" as="fetch">` without `crossorigin` ([ENG-V020-02]).
 */
function externalWorldBundlePlugin(): PluginOption {
  let assetCache: { source: string; fileName: string; publicUrl: string } | null = null;
  const getAsset = () => {
    if (!assetCache) assetCache = loadWorldBundleAsset();
    return assetCache;
  };

  return {
    name: 'wuxia-external-world-bundle',
    enforce: 'pre',
    buildStart() {
      assetCache = loadWorldBundleAsset();
    },
    resolveId(source, importer) {
      if (source === VIRTUAL_WORLD_URL_ID) {
        return RESOLVED_VIRTUAL_WORLD_URL_ID;
      }
      // [ENG-V020-01] Isolate client bundle from Zod: registry.ts imports only `extractRumorTextMap` from ./schemas.js
      if (
        (source === './schemas.js' || source === './schemas.ts') &&
        importer &&
        importer.split(path.sep).join('/').endsWith('/packages/content-schema/src/registry.ts')
      ) {
        return RESOLVED_VIRTUAL_RUMOR_EXTRACTOR_ID;
      }
      return null;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_RUMOR_EXTRACTOR_ID) {
        return ZERO_ZOD_RUMOR_EXTRACTOR_CODE;
      }
      if (id === RESOLVED_VIRTUAL_WORLD_URL_ID) {
        const { publicUrl } = getAsset();
        return [
          `export { createContentRegistry } from ${JSON.stringify(normalizedRegistryFsPath)};`,
          `export const WORLD_BUNDLE_URL = ${JSON.stringify(publicUrl)};`,
        ].join('\n');
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const asset = loadWorldBundleAsset();
        assetCache = asset;
        const reqPath = (req.url ?? '').split('?')[0];
        if (reqPath === `/${asset.fileName}`) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(asset.source);
          return;
        }
        next();
      });
    },
    generateBundle() {
      const { fileName, source } = getAsset();
      this.emitFile({
        type: 'asset',
        fileName,
        source,
      });
    },
    transformIndexHtml(html) {
      const { publicUrl } = getAsset();
      const preloadTag = `    <link rel="preload" as="fetch" href="${publicUrl}" crossorigin="anonymous" />`;
      return html.replace('</head>', `${preloadTag}\n  </head>`);
    },
  };
}

function toTreeShakeableEsm(src: string): string {
  const exported: string[] = [];
  const transformed = src.replace(/^exports\.([A-Za-z0-9_$]+)\s*=/gm, (_, name: string) => {
    exported.push(name);
    return `const _esm_${name} =`;
  });
  const exportStmt =
    exported.length > 0
      ? `\nexport { ${exported.map((n) => `_esm_${n} as ${n}`).join(', ')} };\n`
      : '';
  return transformed + exportStmt;
}

export const SUPPORTED_REACT_DOM_PRUNE_VERSION = '19.3.1';

function replaceExact(
  src: string,
  pattern: string | RegExp,
  replacement: string | ((match: string) => string),
  expectedCount: number,
  ruleName: string,
): string {
  let count = 0;
  const rx =
    typeof pattern === 'string'
      ? new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
      : new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  const out = src.replace(rx, (match) => {
    count += 1;
    return typeof replacement === 'function' ? replacement(match) : replacement;
  });
  if (count !== expectedCount) {
    throw new Error(
      `[wuxia-react-client-esm-treeshake:${ruleName}] expected ${expectedCount} matches for react-dom@${SUPPORTED_REACT_DOM_PRUNE_VERSION}, got ${count}`,
    );
  }
  return out;
}

/**
 * Pure, version-pinned, match-count-asserted client-only tree-shake transform for
 * `react-dom/cjs/react-dom-client.production.js`:
 * - Strictly preserves ClassComponent (<ErrorBoundary>), <Suspense>, <SuspenseList>, and <Offscreen>.
 * - Only prunes client-createRoot-unreachable SSR hydration dead functions, SVG attribute table,
 *   <head> hoistable/singleton checks (0 in client JSX), and experimental ViewTransition single-token flags.
 * - Falls back safely to pure ESM wrapping on any other react-dom version (never emits partial rewrites).
 */
export function transformReactDomClientProd(src: string, reactDomVersion: string): string {
  let s = replaceExact(
    src,
    /var Scheduler\s*=\s*require\("scheduler"\),\s*React\s*=\s*require\("react"\),\s*ReactDOM\s*=\s*require\("react-dom"\);/g,
    'import * as Scheduler from "scheduler";\nimport React from "react";\nimport * as ReactDOM from "react-dom";',
    1,
    'esm-imports',
  );

  if (reactDomVersion !== SUPPORTED_REACT_DOM_PRUNE_VERSION) {
    return toTreeShakeableEsm(s);
  }

  // 1) Client-only createRoot: disable SSR hydration roots, findDOMNode, resource preinit dispatcher, DevTools hook
  s = replaceExact(
    s,
    'ReactDOMHydrationRoot.prototype.render = ReactDOMRoot.prototype.render =',
    'ReactDOMRoot.prototype.render =',
    1,
    'hydration-render',
  );
  s = replaceExact(
    s,
    'ReactDOMHydrationRoot.prototype.unmount = ReactDOMRoot.prototype.unmount =',
    'ReactDOMRoot.prototype.unmount =',
    1,
    'hydration-unmount',
  );
  s = replaceExact(
    s,
    'ReactDOMHydrationRoot.prototype.unstable_scheduleHydration = function',
    'var _unusedScheduleHydration = function',
    1,
    'hydration-sched',
  );
  s = replaceExact(
    s,
    'ReactDOMSharedInternals.findDOMNode = function',
    'var _unusedFindDOMNode = function',
    1,
    'findDOMNode',
  );
  s = replaceExact(
    s,
    /ReactDOMSharedInternals\.d\s*=\s*\{[\s\S]*?M:\s*preinitModuleScript\s*\};/g,
    'ReactDOMSharedInternals.d = Object.assign({}, previousDispatcher, { f: flushSyncWork });',
    1,
    'internals-d',
  );
  s = replaceExact(s, '(isHydrating = !0)', '(!1)', 3, 'isHydrating-paren');
  s = replaceExact(s, /\bisHydrating\s*=\s*!0/g, 'isHydrating = !1', 2, 'isHydrating-assign');
  s = replaceExact(s, /\bisHydrating\$jscomp\$0\s*=\s*isHydrating\b/g, 'isHydrating$jscomp$0 = !1', 1, 'isHydrating-jscomp');
  s = replaceExact(s, /if\s*\(isHydrating\)/g, 'if (!1)', 7, 'if-isHydrating');
  s = replaceExact(s, /if\s*\(!isHydrating\)/g, 'if (!0)', 2, 'if-not-isHydrating');
  s = replaceExact(s, /if\s*\(isHydrating\$jscomp\$0\)/g, 'if (!1)', 1, 'if-isHydrating-jscomp');
  s = replaceExact(s, /\bisHydrating\s*&&/g, '!1 &&', 14, 'isHydrating-and');
  s = replaceExact(s, /\bisHydrating\s*\|\|/g, '!1 ||', 3, 'isHydrating-or');
  s = replaceExact(s, /\bisHydrating\$jscomp\$0\s*\|\|/g, '!1 ||', 1, 'isHydrating-jscomp-or');
  s = replaceExact(s, /\bisHydrating\s*\?/g, '!1 ?', 4, 'isHydrating-ternary');
  s = replaceExact(s, 'if ("undefined" !== typeof __REACT_DEVTOOLS_GLOBAL_HOOK__)', 'if (!1)', 1, 'devtools-hook');
  s = replaceExact(s, /[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$]+)*\.isDehydrated\b/g, '!1', 7, 'isDehydrated');
  s = replaceExact(s, /[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$]+)*\.dehydrated\b/g, 'null', 18, 'dehydrated');
  s = replaceExact(
    s,
    /,\s*\["accentHeight",\s*"accent-height"\][\s\S]*?\["xHeight",\s*"x-height"\]/g,
    '',
    1,
    'svg-attr-table',
  );

  // 2) Pure SSR Hydration-only & Float HostHoistable/HostSingleton dead functions (0 <html/head/body/link precedence> in SPA JSX; exact return types preserved)
  s = replaceExact(
    s,
    '"html" === type || "head" === type || "body" === type',
    '!1',
    1,
    'host-singleton-tags',
  );
  const ssrAndFloatPrunes: ReadonlyArray<readonly [string, string]> = [
    ['updateDehydratedSuspenseComponent', 'null'],
    ['canHydrateInstance', 'null'],
    ['canHydrateTextInstance', 'null'],
    ['canHydrateHydrationBoundary', 'null'],
    ['getNextHydratable', 'null'],
    ['getNextHydratableInstanceAfterHydrationBoundary', 'null'],
    ['getParentHydrationBoundary', 'null'],
    ['getHydratableHoistableCache', 'null'],
    ['createFiberFromDehydratedFragment', 'null'],
    ['prepareToHydrateHostInstance', '!1'],
    ['popHydrationState', '!1'],
    ['clearHydrationBoundary', 'void 0'],
    ['hideOrUnhideDehydratedBoundary', 'void 0'],
    ['attemptExplicitHydrationTarget', 'void 0'],
    ['retryDehydratedSuspenseBoundary', 'void 0'],
    ['commitActivityHydrationCallbacks', 'void 0'],
    ['commitSuspenseHydrationCallbacks', 'void 0'],
    ['isHostHoistableType', '!1'],
    ['isSingletonScope', '!1'],
    ['getResource', 'null'],
    ['acquireResource', 'null'],
    ['preloadResource', '!0'],
    ['suspendResource', 'void 0'],
    ['mountHoistable', 'void 0'],
    ['createHoistableInstance', 'null'],
    ['preloadResourceAndSuspendIfNeeded', 'void 0'],
    ['commitHostSingletonAcquisition', 'void 0'],
    ['resolveSingletonInstance', 'null'],
    ['releaseSingletonInstance', 'void 0'],
    ['clearSingletonPreambleContribution', 'void 0'],
    ['insertSuspendedStylesheets', 'void 0'],
  ];
  for (const [fn, ret] of ssrAndFloatPrunes) {
    s = replaceExact(
      s,
      new RegExp(`function ${fn}\\([^)]*\\) \\{`, 'g'),
      (m) => `${m}return ${ret};`,
      1,
      `dead-fn-${fn}`,
    );
  }

  // 3) Experimental ViewTransition single-token boolean folds (Terser AST eliminates unreachable branches safely)
  s = replaceExact(s, 'shouldStartViewTransition = !0', 'shouldStartViewTransition = !1', 2, 'vt-flag-set');
  s = replaceExact(
    s,
    '  shouldStartViewTransition\n    ? (pendingViewTransition =',
    '  !1\n    ? (pendingViewTransition =',
    1,
    'vt-commit-gate',
  );
  s = replaceExact(s, /\([A-Za-z0-9_$]+ & 335544064\) === [A-Za-z0-9_$]+/g, '!1', 7, 'vt-eligible-lanes');
  s = replaceExact(s, /\b30 === [A-Za-z0-9_$]+\.tag\b/g, '!1', 13, 'vt-tag30');
  s = replaceExact(
    s,
    /0 !== \([A-Za-z0-9_$]+\.(?:subtreeFlags|flags) & (?:33554432|18874368)\)/g,
    '!1',
    13,
    'vt-flags',
  );

  return toTreeShakeableEsm(s);
}

export default defineConfig(({ command }) => {
  const buildTarget = process.env['BUILD_TARGET'] === 'cap' ? 'cap' : 'pwa';
  const outDir = buildTarget === 'cap' ? 'dist-cap' : 'dist-pwa';
  const cacheDir = process.env['WUXIA_VITE_CACHE_DIR'] || 'node_modules/.vite';
  const isWsl = Boolean(process.env['WSL_DISTRO_NAME']);
  const reactDir = path.dirname(localRequire.resolve('react/package.json'));
  const reactDomPkg = localRequire.resolve('react-dom/package.json');
  const reactDomVersion = (
    JSON.parse(fs.readFileSync(reactDomPkg, 'utf8')) as { version: string }
  ).version;
  const reactDomDir = path.dirname(reactDomPkg);
  const schedulerDir = path.dirname(createRequire(reactDomPkg).resolve('scheduler/package.json'));

  const prodReactAliases =
    command === 'build'
      ? [
          {
            find: /^react-dom\/client$/,
            replacement: path.join(reactDomDir, 'cjs/react-dom-client.production.js'),
          },
          {
            find: /^react-dom$/,
            replacement: path.join(reactDomDir, 'cjs/react-dom.production.js'),
          },
          {
            find: /^react\/jsx-runtime$/,
            replacement: path.join(reactDir, 'cjs/react-jsx-runtime.production.js'),
          },
          {
            find: /^react$/,
            replacement: path.join(reactDir, 'cjs/react.production.js'),
          },
          {
            find: /^scheduler$/,
            replacement: path.join(schedulerDir, 'cjs/scheduler.production.js'),
          },
        ]
      : [];

  const reactProdPath = path
    .join(reactDir, 'cjs/react.production.js')
    .split(path.sep)
    .join('/');
  const reactJsxProdPath = path
    .join(reactDir, 'cjs/react-jsx-runtime.production.js')
    .split(path.sep)
    .join('/');
  const reactDomClientProdPath = path
    .join(reactDomDir, 'cjs/react-dom-client.production.js')
    .split(path.sep)
    .join('/');
  const reactDomProdPath = path
    .join(reactDomDir, 'cjs/react-dom.production.js')
    .split(path.sep)
    .join('/');

  const schedulerProdPath = path
    .join(schedulerDir, 'cjs/scheduler.production.js')
    .split(path.sep)
    .join('/');

  const plugins: PluginOption[] = [
    externalWorldBundlePlugin(),
    ...(command === 'build'
      ? [
          {
            name: 'wuxia-react-client-esm-treeshake',
            enforce: 'pre' as const,
            load(id: string) {
              const norm = id.split(path.sep).join('/');
              if (norm === schedulerProdPath) {
                return (
                  toTreeShakeableEsm(
                    fs
                      .readFileSync(id, 'utf8')
                      .replace(/exports\.unstable_now\s*=\s*void 0;/, 'let _nowFn;')
                      .replace(/exports\.unstable_now\s*=\s*function/g, '_nowFn = function')
                      .replace(/exports\.unstable_now\(\)/g, '_nowFn()') +
                      '\nexports.unstable_now = _nowFn;\n',
                  ) + '\nexport const log = undefined, unstable_setDisableYieldValue = undefined;\n'
                );
              }
              if (norm === reactProdPath) {
                return (
                  toTreeShakeableEsm(fs.readFileSync(id, 'utf8')) +
                  '\nexport default { version: _esm_version, useSyncExternalStore: _esm_useSyncExternalStore, useCallback: _esm_useCallback, useDebugValue: _esm_useDebugValue, __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: _esm___CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE };\n'
                );
              }
              if (norm === reactJsxProdPath) {
                return toTreeShakeableEsm(fs.readFileSync(id, 'utf8'));
              }
              if (norm === reactDomClientProdPath) {
                return transformReactDomClientProd(fs.readFileSync(id, 'utf8'), reactDomVersion);
              }
              if (norm === reactDomProdPath) {
                return toTreeShakeableEsm(
                  fs
                    .readFileSync(id, 'utf8')
                    .replace(
                      /var React\s*=\s*require\("react"\);/,
                      'import React from "react";',
                    ),
                );
              }
              return null;
            },
          },
        ]
      : []),
    react(),
  ];

  if (buildTarget === 'pwa') {
    plugins.push(
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: [],
        manifest: false,
        workbox: {
          globPatterns: ['**/*.{js,css,html,json,webmanifest}'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          manifestTransforms: [
            (entries) => ({
              manifest: entries.map((entry) => {
                const relUrl = entry.url.replace(/^\.?\//, '').split('?')[0] ?? entry.url;
                const absFile = path.resolve(appRootDir, outDir, relUrl);
                if (!fs.existsSync(absFile)) return entry;
                const digest = crypto.createHash('sha256').update(fs.readFileSync(absFile)).digest('base64');
                return { ...entry, integrity: `sha256-${digest}` };
              }),
              warnings: [],
            }),
          ],
        },
      }),
    );
  }

  return {
    base: './',
    cacheDir,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    resolve: {
      alias: prodReactAliases,
    },
    plugins,
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2022',
      modulePreload: { polyfill: false },
      cssMinify: 'lightningcss',
      minify: 'terser',
      terserOptions: {
        module: true,
        toplevel: true,
        compress: {
          ecma: 2020,
          module: true,
          toplevel: true,
          passes: 5,
          inline: false,
          keep_fargs: false,
          hoist_props: true,
          pure_getters: true,
          hoist_funs: true,
          unsafe_arrows: true,
          unsafe_methods: true,
          collapse_vars: false,
          reduce_vars: false,
        },
        mangle: {
          toplevel: true,
        },
        format: {
          comments: false,
          ecma: 2020,
        },
      },
      rollupOptions: {
        treeshake: {
          moduleSideEffects: (id) => id.endsWith('.css'),
          propertyReadSideEffects: false,
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      ...(isWsl ? { watch: { usePolling: true, interval: 300 } } : {}),
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
    },
  };
});
