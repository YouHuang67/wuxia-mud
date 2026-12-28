import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-pwa',
  'dist-cap',
  'build',
  'coverage',
  '.saves',
  '.generated',
  '.git',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.yaml',
  '.yml',
  '.html',
  '.css',
  '.webmanifest',
]);

const FORBIDDEN_BINARY_EXTENSIONS = new Set([
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.ico',
]);

const FORBIDDEN_PACKAGES = [
  'lucide-react',
  'react-icons',
  '@heroicons/',
  '@fortawesome/',
  '@mui/icons-material',
  '@ant-design/icons',
  'framer-motion',
  'motion',
  'gsap',
  'lottie',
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

const TEXT_PATTERNS = [
  { name: 'inline <svg> element', regex: /<\s*svg\b/i },
  { name: 'inline <canvas> element', regex: /<\s*canvas\b/i },
  { name: 'SVG data URI', regex: /data:image\/svg\+xml/i },
  {
    name: 'graphic map_coord field',
    regex: /\bmap_coord\b/,
    exemptPrefix: 'packages/content-schema/src/',
  },
  {
    name: 'Emoji or dingbat/misc symbol (U+1F000..U+1FAFF / U+2600..U+27BF)',
    regex: /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
  },
];

// PM-R1-05: scan only source, HTML/public assets, content, and package manifests;
// explicitly exempt scripts/ and packages/content-schema/tests/ negative fixtures.
const TARGET_PATHS = [
  'packages/content-schema/src',
  'packages/engine/src',
  'apps/cli-runner/src',
  'apps/mobile-web/src',
  'apps/mobile-web/public',
  'apps/mobile-web/index.html',
  'apps/mobile-web/vite.config.ts',
  'content',
];

const MANIFEST_PATHS = [
  'package.json',
  'packages/content-schema/package.json',
  'packages/engine/package.json',
  'apps/cli-runner/package.json',
  'apps/mobile-web/package.json',
];

function collectPath(targetPath, textFiles, binaryViolations) {
  if (!fs.existsSync(targetPath)) return;
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink()) return;

  if (stat.isFile()) {
    const ext = path.extname(targetPath).toLowerCase();
    const relPath = path.relative(ROOT_DIR, targetPath).split(path.sep).join('/');
    if (FORBIDDEN_BINARY_EXTENSIONS.has(ext)) {
      binaryViolations.push(`${relPath} forbidden graphic asset extension "${ext}"`);
    } else if (TEXT_EXTENSIONS.has(ext)) {
      textFiles.push(targetPath);
    }
    return;
  }

  if (stat.isDirectory()) {
    const entries = fs.readdirSync(targetPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue;
      collectPath(path.join(targetPath, entry.name), textFiles, binaryViolations);
    }
  }
}

const violations = [];

// 1. Check package manifests for banned icon/graphics/animation packages
for (const relManifest of MANIFEST_PATHS) {
  const absManifest = path.join(ROOT_DIR, relManifest);
  if (!fs.existsSync(absManifest)) continue;
  const pkg = JSON.parse(fs.readFileSync(absManifest, 'utf8'));
  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
    ...(pkg.peerDependencies ?? {}),
    ...(pkg.optionalDependencies ?? {}),
  };
  for (const depName of Object.keys(allDeps)) {
    for (const banned of FORBIDDEN_PACKAGES) {
      if (banned.endsWith('/') ? depName.startsWith(banned) : depName === banned) {
        violations.push(`${relManifest} contains forbidden graphics/icon/animation dependency "${depName}"`);
      }
    }
  }
}

// 2. Check source, HTML/public assets, and content files
const textFiles = [];
for (const relTarget of TARGET_PATHS) {
  collectPath(path.join(ROOT_DIR, relTarget), textFiles, violations);
}

for (const filePath of textFiles) {
  const relPath = path.relative(ROOT_DIR, filePath).split(path.sep).join('/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of TEXT_PATTERNS) {
      if (rule.exemptPrefix && relPath.startsWith(rule.exemptPrefix)) continue;
      if (rule.regex.test(line)) {
        violations.push(`${relPath}:${i + 1} matched ${rule.name}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`[ZERO-GRAPHICS-FAIL] Found ${violations.length} zero-graphics violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `[ZERO-GRAPHICS-OK] Audited ${MANIFEST_PATHS.length} manifest(s) and ${textFiles.length} source/content file(s), 0 violations.`,
);
