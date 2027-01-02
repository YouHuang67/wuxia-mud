import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DIST_PWA_DIR = path.join(ROOT_DIR, 'apps', 'mobile-web', 'dist-pwa');
const DIST_CAP_DIR = path.join(ROOT_DIR, 'apps', 'mobile-web', 'dist-cap');

const MAX_CODE_GZIP_BYTES = 192_512; // 188 KiB hard ceiling for JS+CSS code bundle (v1.2.0 living-jianghu social & banter engine)
const MAX_WORLD_GZIP_BYTES = 262_144; // 256 KiB hard ceiling for externalized 44-node world JSON
const MIN_WORLD_NODES = 44;
const EXPECTED_PRECACHE_COUNT = 6;
const WORLD_FILE_PATTERN = /^wuxia-world\.[0-9a-f]{12}\.json$/;
const SW_FORBIDDEN_PATTERN = /^(?:sw\.js|registerSW\.js|workbox-[A-Za-z0-9_-]+\.js)$/;

function gzip9Size(buffer) {
  return zlib.gzipSync(buffer, { level: 9 }).length;
}

function sha256Integrity(buffer) {
  return `sha256-${crypto.createHash('sha256').update(buffer).digest('base64')}`;
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function extractPrecacheEntries(swSource) {
  const startMatch = /\.precacheAndRoute\(\s*\[/.exec(swSource);
  if (!startMatch) {
    throw new Error('Could not find precacheAndRoute([...]) array in dist-pwa/sw.js');
  }
  const arrayStart = startMatch.index + startMatch[0].length - 1;
  let depth = 0;
  let inString = false;
  let quoteChar = '';
  let escaped = false;
  let arrayEnd = -1;

  for (let i = arrayStart; i < swSource.length; i += 1) {
    const ch = swSource[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quoteChar) {
        inString = false;
        quoteChar = '';
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quoteChar = ch;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        arrayEnd = i;
        break;
      }
    }
  }

  if (arrayEnd < 0) {
    throw new Error('Unterminated precacheAndRoute([...]) array in dist-pwa/sw.js');
  }

  const rawArray = swSource.slice(arrayStart + 1, arrayEnd);
  const objectBlocks = rawArray.match(/\{[^{}]*\}/g) ?? [];
  return objectBlocks.map((block, index) => {
    const urlMatch = /url\s*:\s*["']([^"']+)["']/.exec(block);
    const integrityMatch = /integrity\s*:\s*["']([^"']+)["']/.exec(block);
    if (!urlMatch) {
      throw new Error(`Precache entry #${index + 1} is missing url: ${block}`);
    }
    return {
      url: urlMatch[1],
      integrity: integrityMatch ? integrityMatch[1] : null,
    };
  });
}

function resolveInside(baseDir, relUrl) {
  const cleanRel = relUrl.replace(/^\.?\//, '').split('?')[0];
  const resolved = path.resolve(baseDir, cleanRel);
  const normalizedBase = path.resolve(baseDir) + path.sep;
  if (!resolved.startsWith(normalizedBase)) {
    throw new Error(`Precache entry path escapes output directory: ${relUrl}`);
  }
  return { cleanRel, resolved };
}

function verifyWorldBundleDir(distDir, label, errors) {
  const contentDir = path.join(distDir, 'content');
  if (!fs.existsSync(contentDir)) {
    errors.push(`[${label}] Missing content/ directory (${contentDir})`);
    return null;
  }

  const worldFiles = fs
    .readdirSync(contentDir)
    .filter((name) => WORLD_FILE_PATTERN.test(name))
    .sort();

  if (worldFiles.length !== 1) {
    errors.push(
      `[${label}] Expected exactly 1 externalized wuxia-world.<hash12>.json in content/, found ${worldFiles.length} (${worldFiles.join(', ') || 'none'})`,
    );
    return null;
  }

  const worldFile = worldFiles[0];
  const worldPath = path.join(contentDir, worldFile);
  const rawBuf = fs.readFileSync(worldPath);
  const gzipBytes = gzip9Size(rawBuf);

  if (gzipBytes > MAX_WORLD_GZIP_BYTES) {
    errors.push(
      `[${label}] Externalized world bundle ${worldFile} gzip-9=${gzipBytes} B exceeds limit ${MAX_WORLD_GZIP_BYTES} B (256 KiB)`,
    );
  }

  let parsed = null;
  try {
    parsed = JSON.parse(rawBuf.toString('utf8'));
  } catch (err) {
    errors.push(
      `[${label}] Invalid JSON in ${worldFile}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (parsed !== null) {
    if (parsed.bundle_id !== 'wuxia-world') {
      errors.push(
        `[${label}] Expected bundle_id="wuxia-world" in ${worldFile}, got ${JSON.stringify(parsed.bundle_id)}`,
      );
    }
    const nodeCount = Array.isArray(parsed.nodes) ? parsed.nodes.length : 0;
    if (nodeCount < MIN_WORLD_NODES) {
      errors.push(
        `[${label}] Expected >= ${MIN_WORLD_NODES} nodes in ${worldFile}, got ${nodeCount}`,
      );
    }
  }

  return {
    fileName: worldFile,
    relUrl: `content/${worldFile}`,
    rawBytes: rawBuf.length,
    gzipBytes,
  };
}

function checkPwaArtifacts() {
  const errors = [];
  if (!fs.existsSync(DIST_PWA_DIR)) {
    throw new Error(`Missing PWA build output directory: ${DIST_PWA_DIR}`);
  }

  // 1. Verify JS + CSS code bundle budget and zero-Zod leakage
  const assetsDir = path.join(DIST_PWA_DIR, 'assets');
  if (!fs.existsSync(assetsDir)) {
    errors.push(`[pwa] Missing assets/ directory (${assetsDir})`);
  }

  const assetFiles = fs.existsSync(assetsDir)
    ? fs
        .readdirSync(assetsDir)
        .filter((name) => name.endsWith('.js') || name.endsWith('.css'))
        .sort()
    : [];

  const jsFiles = assetFiles.filter((name) => name.endsWith('.js'));
  const cssFiles = assetFiles.filter((name) => name.endsWith('.css'));
  if (jsFiles.length === 0) errors.push('[pwa] Missing JS bundle under dist-pwa/assets/');
  if (cssFiles.length === 0) errors.push('[pwa] Missing CSS bundle under dist-pwa/assets/');

  let codeGzipSum = 0;
  const assetDetails = [];
  for (const name of assetFiles) {
    const fullPath = path.join(assetsDir, name);
    const buf = fs.readFileSync(fullPath);
    const gz = gzip9Size(buf);
    codeGzipSum += gz;
    assetDetails.push(`${name}=${gz}B`);
    if (name.endsWith('.js') && buf.toString('utf8').includes('ZodError')) {
      errors.push(`[pwa] Forbidden Zod runtime leaked into client JS bundle: assets/${name}`);
    }
  }

  if (codeGzipSum >= MAX_CODE_GZIP_BYTES) {
    errors.push(
      `[pwa] Code bundle gzip-9 sum=${codeGzipSum} B must be < ${MAX_CODE_GZIP_BYTES} B (188 KiB) [${assetDetails.join(', ')}]`,
    );
  }

  // 2. Verify externalized wuxia-world.<hash12>.json
  const worldInfo = verifyWorldBundleDir(DIST_PWA_DIR, 'pwa', errors);

  // 3. Verify index.html preload tag matches emitted world bundle
  const indexHtmlPath = path.join(DIST_PWA_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    errors.push('[pwa] Missing dist-pwa/index.html');
  } else if (worldInfo) {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    const expectedHref = `./${worldInfo.relUrl}`;
    if (!html.includes('rel="preload"') || !html.includes('as="fetch"') || !html.includes(expectedHref)) {
      errors.push(
        `[pwa] dist-pwa/index.html is missing preload link for ${expectedHref}`,
      );
    }
  }

  // 4. Verify Workbox sw.js precache entries & per-file sha256 SRI
  const swPath = path.join(DIST_PWA_DIR, 'sw.js');
  let verifiedSriCount = 0;
  let totalPrecacheCount = 0;
  if (!fs.existsSync(swPath)) {
    errors.push('[pwa] Missing dist-pwa/sw.js');
  } else {
    const swSrc = fs.readFileSync(swPath, 'utf8');
    const entries = extractPrecacheEntries(swSrc);
    totalPrecacheCount = entries.length;

    if (entries.length < EXPECTED_PRECACHE_COUNT) {
      errors.push(
        `[pwa] Expected at least ${EXPECTED_PRECACHE_COUNT} precache entries in sw.js, found ${entries.length}`,
      );
    }

    const seenUrls = new Set();
    for (const entry of entries) {
      if (seenUrls.has(entry.url)) {
        errors.push(`[pwa] Duplicate precache entry in sw.js: ${entry.url}`);
        continue;
      }
      seenUrls.add(entry.url);

      if (!entry.integrity || !entry.integrity.startsWith('sha256-')) {
        errors.push(`[pwa] Precache entry missing sha256 SRI integrity: ${entry.url}`);
        continue;
      }

      const { resolved } = resolveInside(DIST_PWA_DIR, entry.url);
      if (!fs.existsSync(resolved)) {
        errors.push(`[pwa] Precache entry file does not exist on disk: ${entry.url}`);
        continue;
      }

      const actualIntegrity = sha256Integrity(fs.readFileSync(resolved));
      if (actualIntegrity !== entry.integrity) {
        errors.push(
          `[pwa] SRI mismatch for ${entry.url}: expected ${entry.integrity}, computed ${actualIntegrity}`,
        );
      } else {
        verifiedSriCount += 1;
      }
    }

    const requiredPrecacheUrls = [
      'index.html',
      'manifest.webmanifest',
      'registerSW.js',
      ...assetFiles.map((name) => `assets/${name}`),
      ...(worldInfo ? [worldInfo.relUrl] : []),
    ];
    for (const reqUrl of requiredPrecacheUrls) {
      if (!seenUrls.has(reqUrl)) {
        errors.push(`[pwa] Required artifact missing from sw.js precache manifest: ${reqUrl}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`[PWA-ARTIFACTS-FAIL] ${errors.length} error(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `[PWA-ARTIFACTS-OK] code_gzip9=${codeGzipSum} B (< ${MAX_CODE_GZIP_BYTES} B; ${assetDetails.join(', ')}); world_gzip9=${worldInfo?.gzipBytes ?? 0} B (<= ${MAX_WORLD_GZIP_BYTES} B; ${worldInfo?.fileName}); sw_sri=${verifiedSriCount}/${totalPrecacheCount} sha256 verified (0 mismatches); zod_leaks=0.`,
  );
}

function checkCapArtifacts() {
  const errors = [];
  if (!fs.existsSync(DIST_CAP_DIR)) {
    throw new Error(`Missing Capacitor build output directory: ${DIST_CAP_DIR}`);
  }

  const allFiles = walkFiles(DIST_CAP_DIR);
  const forbiddenSwFiles = allFiles
    .filter((filePath) => SW_FORBIDDEN_PATTERN.test(path.basename(filePath)))
    .map((filePath) => path.relative(DIST_CAP_DIR, filePath).split(path.sep).join('/'));

  if (forbiddenSwFiles.length > 0) {
    errors.push(
      `[cap] dist-cap must contain 0 service worker files, found ${forbiddenSwFiles.length}: ${forbiddenSwFiles.join(', ')}`,
    );
  }

  if (!fs.existsSync(path.join(DIST_CAP_DIR, 'index.html'))) {
    errors.push('[cap] Missing dist-cap/index.html');
  }

  const capAssetsDir = path.join(DIST_CAP_DIR, 'assets');
  const capAssets = fs.existsSync(capAssetsDir) ? fs.readdirSync(capAssetsDir) : [];
  if (!capAssets.some((n) => n.endsWith('.js'))) {
    errors.push('[cap] Missing JS bundle under dist-cap/assets/');
  }
  if (!capAssets.some((n) => n.endsWith('.css'))) {
    errors.push('[cap] Missing CSS bundle under dist-cap/assets/');
  }

  const worldInfo = verifyWorldBundleDir(DIST_CAP_DIR, 'cap', errors);

  if (errors.length > 0) {
    console.error(`[CAP-ARTIFACTS-FAIL] ${errors.length} error(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `[CAP-ARTIFACTS-OK] sw_files=0; total_files=${allFiles.length}; world_gzip9=${worldInfo?.gzipBytes ?? 0} B (${worldInfo?.fileName}).`,
  );
}

const args = new Set(process.argv.slice(2));
const runAll = args.has('--all');
const runPwa = runAll || args.has('--pwa') || !args.has('--cap');
const runCap = runAll || args.has('--cap');

if (runPwa) checkPwaArtifacts();
if (runCap) checkCapArtifacts();
