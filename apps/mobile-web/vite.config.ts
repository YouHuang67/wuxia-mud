import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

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
 * deduplicating regions[].nodes and repetitive realm/damage tables (100% identical runtime object).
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

        // Lossless dedup: store only node IDs per region, rebuild exact node references at load time
        const compactRegions = rawObj.regions.map((r) => {
          const { nodes: rNodes, ...rest } = r;
          return { ...rest, _nids: rNodes.map((n) => n.id) };
        });

        // Lossless compact tuples for 50 realms, 11 injury levels, and 6x8 damage words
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

export default defineConfig(() => {
  const buildTarget = process.env['BUILD_TARGET'] === 'cap' ? 'cap' : 'pwa';
  const cacheDir = process.env['WUXIA_VITE_CACHE_DIR'] || 'node_modules/.vite';
  const isWsl = Boolean(process.env['WSL_DISTRO_NAME']);

  const plugins: PluginOption[] = [
    prevalidatedContentBundlePlugin(),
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
        },
      }),
    );
  }

  return {
    base: './',
    cacheDir,
    plugins,
    build: {
      outDir: buildTarget === 'cap' ? 'dist-cap' : 'dist-pwa',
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
