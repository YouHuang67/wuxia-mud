import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const ICON_AND_GRAPHICS_PACKAGES = [
  'lucide-react',
  'react-icons',
  'react-icons/*',
  '@heroicons/*',
  '@fortawesome/*',
  '@mui/icons-material',
  '@ant-design/icons',
  'framer-motion',
  'motion',
  'gsap',
  'lottie-web',
  'lottie-react',
  'three',
  'pixi.js',
  'konva',
  'react-konva',
  'd3',
  'echarts',
  'recharts',
  'chart.js',
];

const NODE_BUILTIN_MODULES = [
  'node:*',
  'fs',
  'fs/promises',
  'path',
  'os',
  'url',
  'crypto',
  'child_process',
  'readline',
  'stream',
  'buffer',
];

export default tseslint.config(
  {
    ignores: [
      'refs/**',
      'workspace/**',
      'docs/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-pwa/**',
      '**/dist-cap/**',
      '**/coverage/**',
      'apps/cli-runner/.saves/**',
      'content/.generated/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.{mjs,js}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['packages/**/*.{ts,tsx,mts,cts}', 'apps/**/*.{ts,tsx,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*refs/*', '*RMXP-Hero*'],
              message: 'Clean-room redline: never import anything from refs/ or RMXP-Hero.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/content-schema/src/{index,types,bundle,registry,schemas}.{ts,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['*refs/*', '*RMXP-Hero*', 'yaml', ...NODE_BUILTIN_MODULES],
              message:
                'Browser/engine shared entry boundary: packages/content-schema shared runtime exports must stay zero-Node and zero-YAML (keep YAML/fs in src/cli.ts).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/engine/src/**/*.{ts,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '*refs/*',
                '*RMXP-Hero*',
                'react',
                'react-dom',
                'react-dom/*',
                'zustand',
                'zustand/*',
                'vite',
                '@capacitor/*',
                '@wuxia/content-schema/bundle',
                'yaml',
                ...NODE_BUILTIN_MODULES,
                ...ICON_AND_GRAPHICS_PACKAGES,
              ],
              message:
                'Engine purity boundary: packages/engine/src must stay zero-DOM, zero-UI, zero-Node, and receive ContentRegistry via dependency injection.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'HTMLElement',
        'fetch',
        'WebSocket',
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the deterministic Xoshiro128** PRNG stored in GameState.rngState instead of Math.random().',
        },
        {
          object: 'Date',
          property: 'now',
          message: 'Inject timestamps (nowUnixMs) or advance virtualTimeSec instead of calling Date.now() in core engine.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Literal[value=/^(anping_|pingan_|sect_(?:bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan|tianshi|xiaoyao)|npc_(?:wu_|evil_|liu_|baishu_|maoshan_|bagua_|bounty_)|key_(?:stone_tablet|old_spectacles|maoshan_token)|anchor_(?:anping|pingan|bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan)|dlg_(?:wu_|evil_|baishu|maoshan|anping|pingan))/]',
          message:
            'Engine purity (M0-G3): do not hardcode pack-specific content IDs in packages/engine/src; read metadata from ContentRegistry.',
        },
        {
          selector:
            'TemplateLiteral[expressions.length=0] > TemplateElement[value.cooked=/^(anping_|pingan_|sect_(?:bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan|tianshi|xiaoyao)|npc_(?:wu_|evil_|liu_|baishu_|maoshan_|bagua_|bounty_)|key_(?:stone_tablet|old_spectacles|maoshan_token)|anchor_(?:anping|pingan|bagua|huajian|chilian|xuanying|xuanzhen|lingxue|wanshou|maoshan)|dlg_(?:wu_|evil_|baishu|maoshan|anping|pingan))/]',
          message:
            'Engine purity (M0-G3): do not hardcode pack-specific content IDs via static template literals in packages/engine/src.',
        },
      ],
    },
  },
  {
    files: ['apps/mobile-web/src/**/*.{ts,tsx,mts,cts}'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '*refs/*',
                '*RMXP-Hero*',
                'yaml',
                ...NODE_BUILTIN_MODULES,
                ...ICON_AND_GRAPHICS_PACKAGES,
              ],
              message:
                'Zero-graphics & browser boundary: apps/mobile-web/src must not import Node builtins, icon packs, or graphics/animation libraries.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/cli-runner/src/**/*.{ts,mts,cts}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '*refs/*',
                '*RMXP-Hero*',
                'react',
                'react-dom',
                ...ICON_AND_GRAPHICS_PACKAGES,
              ],
              message: 'CLI runner must remain pure terminal text with zero React/UI/graphics imports.',
            },
          ],
        },
      ],
    },
  },
);
