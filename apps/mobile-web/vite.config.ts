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
const VIRTUAL_BUNDLE_ID = '\0wuxia:prevalidated-bundle';
const bundleJsonUrl = new URL(
  '../../packages/content-schema/dist/anping-demo.bundle.json',
  import.meta.url,
);
const registryModPath = new URL(
  '../../packages/content-schema/src/registry.ts',
  import.meta.url,
).pathname;

interface CompactBundleInput {
  regions: Array<{ region_id: string; nodes: Array<{ id: string }> } & Record<string, unknown>>;
  nodes: Array<{ id: string } & Record<string, unknown>>;
  realms: {
    realms: Array<{ index: number; title: string; min_score: number; tier_group: number }>;
    injury_levels: Array<{ min_pct: number; max_pct: number; external_desc: string; internal_desc: string }>;
    damage_words: Record<
      string,
      Array<{ min_damage: number; max_damage: number | null; word: string; prose: string }>
    >;
  } & Record<string, unknown>;
}

/**
 * Connects pre-validated build-time ContentBundle JSON directly to createContentRegistry
 * in browser bundles (tree-shaking Zod & schemas.ts out of client assets) while losslessly
 * deduplicating regions[].nodes and packing repetitive tables (100% identical runtime object).
 */
function prevalidatedContentBundlePlugin(): PluginOption {
  return {
    name: 'wuxia-prevalidated-content-bundle',
    enforce: 'pre',
    resolveId(source) {
      if (source === '@wuxia/content-schema/bundle') {
        return VIRTUAL_BUNDLE_ID;
      }
      return null;
    },
    load(id) {
      if (id === VIRTUAL_BUNDLE_ID) {
        const rawObj = JSON.parse(fs.readFileSync(bundleJsonUrl, 'utf8')) as CompactBundleInput &
          Record<string, unknown>;

        const compactRegions = rawObj.regions.map((r) => {
          const { nodes: rNodes, ...rest } = r;
          return { ...rest, _nids: rNodes.map((n) => n.id) };
        });

        for (let i = 0; i < rawObj.realms.realms.length; i += 1) {
          const r = rawObj.realms.realms[i]!;
          if (
            r.index !== i ||
            r.min_score !== i * 5 ||
            r.title.includes('|') ||
            !Number.isInteger(r.tier_group) ||
            r.tier_group < 0 ||
            r.tier_group > 9
          ) {
            throw new Error(`Unexpected realm table shape at index ${i}: ${JSON.stringify(r)}`);
          }
        }
        const realmTitlesPacked = rawObj.realms.realms.map((r) => r.title).join('|');
        const realmTierGroups = rawObj.realms.realms.map((r) => String(r.tier_group)).join('');
        const injuryTuples = rawObj.realms.injury_levels.map((l) => [
          l.min_pct,
          l.max_pct,
          l.external_desc,
          l.internal_desc,
        ]);
        const baseDmgArr =
          rawObj.realms.damage_words['generic'] ??
          Object.values(rawObj.realms.damage_words)[0] ??
          [];
        const dmgThresholds = baseDmgArr.map((d) => [d.min_damage, d.max_damage]);
        const dmgCompact: Record<string, string> = {};
        for (const [cat, arr] of Object.entries(rawObj.realms.damage_words)) {
          if (
            arr.length !== dmgThresholds.length ||
            arr.some(
              (d, idx) =>
                d.min_damage !== dmgThresholds[idx]![0] ||
                d.max_damage !== dmgThresholds[idx]![1] ||
                d.word.includes('\t') ||
                d.word.includes('\n') ||
                d.prose.includes('\t') ||
                d.prose.includes('\n'),
            )
          ) {
            throw new Error(`Unexpected damage_words shape in category ${cat}`);
          }
          dmgCompact[cat] = arr.map((d) => `${d.word}\t${d.prose}`).join('\n');
        }

        const { realms: _r, injury_levels: _il, damage_words: _dw, ...restRealms } = rawObj.realms;
        void _r;
        void _il;
        void _dw;

        const payload = {
          ...rawObj,
          regions: compactRegions,
          realms: restRealms,
        };

        return [
          `import { createContentRegistry } from ${JSON.stringify(registryModPath)};`,
          `const _p = ${JSON.stringify(payload)};`,
          `const _rt = ${JSON.stringify(realmTitlesPacked)}.split('|');`,
          `const _tg = ${JSON.stringify(realmTierGroups)};`,
          `const _it = ${JSON.stringify(injuryTuples)};`,
          `const _dt = ${JSON.stringify(dmgThresholds)};`,
          `const _dc = ${JSON.stringify(dmgCompact)};`,
          'const _nmap = new Map(_p.nodes.map((n) => [n.id, n]));',
          'const _regions = _p.regions.map(({ _nids, ...r }) => ({ ...r, nodes: _nids.map((id) => _nmap.get(id)).filter(Boolean) }));',
          'const _dw = Object.fromEntries(Object.entries(_dc).map(([k, s]) => [k, s.split("\\n").map((row, i) => { const [word, prose] = row.split("\\t"); return { min_damage: _dt[i][0], max_damage: _dt[i][1], word, prose }; })]));',
          'export const anpingDemoBundle = {',
          '  ..._p,',
          '  regions: _regions,',
          '  realms: {',
          '    ..._p.realms,',
          '    realms: _rt.map((title, i) => ({ index: i, title, min_score: i * 5, tier_group: Number(_tg[i]) })),',
          '    injury_levels: _it.map(([min_pct, max_pct, external_desc, internal_desc]) => ({ min_pct, max_pct, external_desc, internal_desc })),',
          '    damage_words: _dw,',
          '  },',
          '};',
          'let cachedRegistry = null;',
          'export function loadAnpingDemoRegistry() {',
          '  if (!cachedRegistry) cachedRegistry = createContentRegistry(anpingDemoBundle);',
          '  return cachedRegistry;',
          '}',
        ].join('\n');
      }
      return null;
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
    prevalidatedContentBundlePlugin(),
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
