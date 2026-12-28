import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { scanForbiddenGraphicFields, validateContentBundle } from './schemas.js';
import {
  CONTENT_SCHEMA_VERSION,
  type ContentBundle,
  type ContentValidationIssue,
  type ContentValidationResult,
  type DialogueDef,
  type ItemDef,
  type NodeDef,
  type NpcDef,
  type RegionMapDef,
  type SkillDef,
} from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '../../..');
export const DEFAULT_CONTENT_DIR = path.join(REPO_ROOT, 'content');
export const DEFAULT_BUNDLE_OUTPUT_PATH = path.join(
  REPO_ROOT,
  'packages/content-schema/dist/anping-demo.bundle.json',
);

export interface CompileContentOptions {
  contentDir?: string;
  packIds?: string[];
  bundleId?: string;
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (value !== null && typeof value === 'object') {
    const sortedKeys = Object.keys(value as Record<string, unknown>).sort();
    const out: Record<string, unknown> = {};
    for (const k of sortedKeys) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = canonicalizeValue(v);
      }
    }
    return out;
  }
  return value;
}

export function computeContentBundleHash(bundleWithoutFinalHash: Omit<ContentBundle, 'content_hash'>): string {
  const canonicalJson = JSON.stringify(canonicalizeValue(bundleWithoutFinalHash));
  return crypto.createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
}

function readYamlFile(filePath: string): unknown {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required content YAML file not found: ${filePath}`);
  }
  const text = fs.readFileSync(filePath, 'utf8');
  return parseYaml(text);
}

function listPackIds(packsDir: string): string[] {
  if (!fs.existsSync(packsDir)) {
    return [];
  }
  return fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
}

function listYamlFilesInDir(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.isSymbolicLink() &&
        (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')),
    )
    .map((entry) => path.join(dirPath, entry.name))
    .sort();
}

export function compileContentFromDir(options: CompileContentOptions = {}): ContentValidationResult {
  const contentDir = options.contentDir ?? DEFAULT_CONTENT_DIR;
  const coreDir = path.join(contentDir, 'core');
  const packsRootDir = path.join(contentDir, 'packs');

  const namingRaw = readYamlFile(path.join(coreDir, 'naming.yaml'));
  const realmsRaw = readYamlFile(path.join(coreDir, 'realms.yaml'));
  const balanceRaw = readYamlFile(path.join(coreDir, 'balance.yaml'));
  const basicSkillsDoc = readYamlFile(path.join(coreDir, 'basic-skills.yaml'));
  const commonItemsDoc = readYamlFile(path.join(coreDir, 'common-items.yaml'));

  const preIssues: ContentValidationIssue[] = [];
  scanForbiddenGraphicFields(namingRaw, 'core/naming.yaml', preIssues);
  scanForbiddenGraphicFields(realmsRaw, 'core/realms.yaml', preIssues);
  scanForbiddenGraphicFields(balanceRaw, 'core/balance.yaml', preIssues);
  scanForbiddenGraphicFields(basicSkillsDoc, 'core/basic-skills.yaml', preIssues);
  scanForbiddenGraphicFields(commonItemsDoc, 'core/common-items.yaml', preIssues);

  const basicSkillsRaw =
    basicSkillsDoc !== null && typeof basicSkillsDoc === 'object' && !Array.isArray(basicSkillsDoc)
      ? (basicSkillsDoc as Record<string, unknown>)
      : null;
  if (!basicSkillsRaw || !Array.isArray(basicSkillsRaw.skills) || Object.keys(basicSkillsRaw).some((k) => k !== 'skills')) {
    preIssues.push({
      level: 'error',
      code: 'L1_SCHEMA_INVALID',
      path: 'core/basic-skills.yaml',
      message: 'core/basic-skills.yaml must be an object with sole key "skills" (array)',
    });
  }

  const commonItemsRaw =
    commonItemsDoc !== null && typeof commonItemsDoc === 'object' && !Array.isArray(commonItemsDoc)
      ? (commonItemsDoc as Record<string, unknown>)
      : null;
  if (!commonItemsRaw || !Array.isArray(commonItemsRaw.items) || Object.keys(commonItemsRaw).some((k) => k !== 'items')) {
    preIssues.push({
      level: 'error',
      code: 'L1_SCHEMA_INVALID',
      path: 'core/common-items.yaml',
      message: 'core/common-items.yaml must be an object with sole key "items" (array)',
    });
  }

  const packIds = options.packIds ?? listPackIds(packsRootDir);
  const bundleId = options.bundleId ?? 'anping-demo';

  const regions: unknown[] = [];
  const nodes: unknown[] = [];
  const npcs: unknown[] = [];
  const skills: unknown[] = [...((basicSkillsRaw?.skills as unknown[] | undefined) ?? [])];
  const items: unknown[] = [...((commonItemsRaw?.items as unknown[] | undefined) ?? [])];
  const dialogues: unknown[] = [];

  for (const packId of packIds) {
    if (!/^[a-z0-9_]+$/.test(packId)) {
      preIssues.push({
        level: 'error',
        code: 'L1_SCHEMA_INVALID',
        path: `pack_ids`,
        message: `Invalid packId "${packId}": must match /^[a-z0-9_]+$/ (path separators and ".." are prohibited)`,
      });
      continue;
    }
    const packDir = path.join(packsRootDir, packId);
    if (!fs.existsSync(packDir)) {
      preIssues.push({
        level: 'error',
        code: 'L1_SCHEMA_INVALID',
        path: `packs.${packId}`,
        message: `Pack directory "${packDir}" does not exist`,
      });
      continue;
    }

    const yamlFiles = listYamlFilesInDir(packDir);
    for (const yamlPath of yamlFiles) {
      const relYamlPath = path.relative(contentDir, yamlPath).split(path.sep).join('/');
      const doc = readYamlFile(yamlPath);
      scanForbiddenGraphicFields(doc, relYamlPath, preIssues);

      if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
        preIssues.push({
          level: 'error',
          code: 'L1_SCHEMA_INVALID',
          path: relYamlPath,
          message: 'Pack YAML root must be a mapping object',
        });
        continue;
      }

      const record = doc as Record<string, unknown>;

      // Region + map nodes file (contains region_id + nodes)
      if ('region_id' in record) {
        const regionId = typeof record.region_id === 'string' ? record.region_id : undefined;
        const rawRegionNodes = Array.isArray(record.nodes) ? record.nodes : [];
        const normalizedNodes = rawRegionNodes.map((n) => {
          if (n !== null && typeof n === 'object' && !Array.isArray(n) && regionId) {
            const nodeObj = n as Record<string, unknown>;
            return nodeObj.region_id === undefined ? { ...nodeObj, region_id: regionId } : nodeObj;
          }
          return n;
        });

        regions.push({
          ...record,
          nodes: normalizedNodes,
        });
        nodes.push(...normalizedNodes);
        continue;
      }

      let matchedRecognizedSection = false;
      if (Array.isArray(record.npcs)) {
        npcs.push(...record.npcs);
        matchedRecognizedSection = true;
      }
      if (Array.isArray(record.skills)) {
        skills.push(...record.skills);
        matchedRecognizedSection = true;
      }
      if (Array.isArray(record.items)) {
        items.push(...record.items);
        matchedRecognizedSection = true;
      }
      if (Array.isArray(record.dialogues)) {
        dialogues.push(...record.dialogues);
        matchedRecognizedSection = true;
      }

      const allowedPackKeys = new Set(['npcs', 'skills', 'items', 'dialogues']);
      const unknownKeys = Object.keys(record).filter((k) => !allowedPackKeys.has(k));
      if (!matchedRecognizedSection || unknownKeys.length > 0) {
        preIssues.push({
          level: 'error',
          code: 'L1_SCHEMA_INVALID',
          path: path.relative(contentDir, yamlPath).split(path.sep).join('/'),
          message: `Unrecognized top-level keys in pack YAML: [${unknownKeys.join(', ')}]`,
        });
      }
    }
  }

  if (preIssues.length > 0) {
    return { ok: false, issues: preIssues };
  }

  const draftWithoutHash = {
    schema_version: CONTENT_SCHEMA_VERSION,
    bundle_id: bundleId,
    pack_ids: packIds,
    naming: namingRaw as ContentBundle['naming'],
    realms: realmsRaw as ContentBundle['realms'],
    balance: balanceRaw as ContentBundle['balance'],
    regions: regions as RegionMapDef[],
    nodes: nodes as NodeDef[],
    npcs: npcs as NpcDef[],
    skills: skills as SkillDef[],
    items: items as ItemDef[],
    dialogues: dialogues as DialogueDef[],
  };

  const contentHash = computeContentBundleHash(draftWithoutHash);
  const candidateBundle = {
    ...draftWithoutHash,
    content_hash: contentHash,
  };

  return validateContentBundle(candidateBundle);
}

export function writeBundleAtomic(outputPath: string, bundle: ContentBundle): void {
  const outDir = path.dirname(outputPath);
  fs.mkdirSync(outDir, { recursive: true });

  const jsonPayload = `${JSON.stringify(bundle, null, 2)}\n`;
  const tmpPath = path.join(
    outDir,
    `.${path.basename(outputPath)}.${process.pid}.${Date.now()}.tmp`,
  );

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o644);
    fs.writeFileSync(fd, jsonPayload, { encoding: 'utf8' });
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, outputPath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close failure during cleanup
      }
    }
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore temp unlink failure
      }
    }
    throw err;
  }
}

export function runCli(argv: string[]): number {
  const subcommand = argv[0];
  if (subcommand !== 'lint' && subcommand !== 'build') {
    console.error('Usage: tsx packages/content-schema/src/cli.ts <lint|build>');
    return 1;
  }

  let result: ContentValidationResult;
  try {
    result = compileContentFromDir({
      contentDir: DEFAULT_CONTENT_DIR,
      packIds: ['anping_demo'],
      bundleId: 'anping-demo',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[CONTENT-FAIL] Failed to load YAML content: ${msg}`);
    return 1;
  }

  if (!result.ok || !result.bundle) {
    console.error(`[CONTENT-LINT-FAIL] Found ${result.issues.length} validation error(s):`);
    for (const issue of result.issues) {
      console.error(`  - [${issue.code}] ${issue.path || '<root>'}: ${issue.message}`);
    }
    return 1;
  }

  const b = result.bundle;
  console.log(
    `[CONTENT-LINT-OK] Validated packs=[${b.pack_ids.join(', ')}] (nodes=${b.nodes.length}, npcs=${b.npcs.length}, skills=${b.skills.length}, items=${b.items.length}, dialogues=${b.dialogues.length}, hash=${b.content_hash.slice(0, 12)}…)`,
  );

  if (subcommand === 'build') {
    writeBundleAtomic(DEFAULT_BUNDLE_OUTPUT_PATH, b);
    const relOut = path.relative(REPO_ROOT, DEFAULT_BUNDLE_OUTPUT_PATH).split(path.sep).join('/');
    console.log(`[CONTENT-BUILD-OK] Wrote ${relOut} (sha256=${b.content_hash})`);
  }

  return 0;
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  const code = runCli(process.argv.slice(2));
  process.exit(code);
}
