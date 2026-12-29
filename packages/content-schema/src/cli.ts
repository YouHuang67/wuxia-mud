import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { scanForbiddenGraphicFields, validateContentBundle } from './schemas.js';
import {
  CONTENT_SCHEMA_VERSION,
  type BalanceOverridesDef,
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
export const DEFAULT_DIST_DIR = path.join(REPO_ROOT, 'packages/content-schema/dist');
export const DEFAULT_BUNDLE_OUTPUT_PATH = path.join(DEFAULT_DIST_DIR, 'anping-demo.bundle.json');

const SafeBundleIdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_-]+$/, 'bundle_id must match /^[a-z0-9_-]+$/');

const SafePackIdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_]+$/, 'pack_id must match /^[a-z0-9_]+$/');

const SafeNodeIdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_]+$/, 'node_id must match /^[a-z0-9_]+$/');

export const BalanceOverridesSchema = z
  .object({
    character: z
      .object({
        starter_node_id: SafeNodeIdSchema.optional(),
        respawn_node_id: SafeNodeIdSchema.optional(),
        max_learned_skills: z.number().int().min(1).optional(),
      })
      .strict()
      .optional(),
    clock: z
      .object({
        real_age_year_sec: z.number().int().min(1).optional(),
        offline_advances_age: z.boolean().optional(),
      })
      .strict()
      .optional(),
    economy: z
      .object({
        tuition_mode: z.enum(['per_tick', 'per_level']).optional(),
        literacy_tuition_tiers: z
          .array(
            z
              .object({
                max_level: z.number().int().min(1),
                gold_cost: z.number().int().min(0),
              })
              .strict(),
          )
          .min(1)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const BundleTargetBodySchema = z
  .object({
    packs: z.array(SafePackIdSchema).min(1),
    output: z.string().min(1).optional(),
    balance_overrides: BalanceOverridesSchema.optional(),
  })
  .strict();

const BundleTargetArrayItemSchema = BundleTargetBodySchema.extend({
  id: SafeBundleIdSchema,
}).strict();

const BundlesManifestSchema = z
  .object({
    bundles: z.union([
      z.array(BundleTargetArrayItemSchema).min(1),
      z.record(SafeBundleIdSchema, BundleTargetBodySchema),
    ]),
  })
  .strict();

export interface BundleTargetConfig {
  id: string;
  packs: string[];
  outputPath: string;
  balanceOverrides?: BalanceOverridesDef;
}

export interface CompileContentOptions {
  contentDir?: string;
  packIds?: string[];
  bundleId?: string;
  balanceOverrides?: BalanceOverridesDef;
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

function resolveSafeOutputPath(rawOutput: string | undefined, bundleId: string, outDir: string): string {
  const resolvedOutDir = path.resolve(outDir);
  if (!rawOutput) {
    return path.join(resolvedOutDir, `${bundleId}.bundle.json`);
  }
  if (
    path.isAbsolute(rawOutput) ||
    rawOutput.includes('..') ||
    rawOutput.includes('\\') ||
    rawOutput.endsWith('/')
  ) {
    throw new Error(`Invalid bundle output path "${rawOutput}": must be a safe relative POSIX file path without ".."`);
  }
  const normalized = rawOutput.replace(/^\.\//, '');
  let candidate: string;
  if (normalized.includes('/')) {
    const repoCandidate = path.resolve(REPO_ROOT, normalized);
    const relFromDefaultDist = path.relative(DEFAULT_DIST_DIR, repoCandidate);
    if (
      relFromDefaultDist === '' ||
      relFromDefaultDist.startsWith('..') ||
      path.isAbsolute(relFromDefaultDist)
    ) {
      throw new Error(
        `Bundle output path "${rawOutput}" escapes allowed dist directory "${DEFAULT_DIST_DIR}"`,
      );
    }
    candidate = path.resolve(resolvedOutDir, relFromDefaultDist);
  } else {
    candidate = path.resolve(resolvedOutDir, normalized);
  }
  const relToOut = path.relative(resolvedOutDir, candidate);
  if (relToOut === '' || relToOut.startsWith('..') || path.isAbsolute(relToOut)) {
    throw new Error(`Bundle output path "${rawOutput}" escapes allowed output directory "${resolvedOutDir}"`);
  }
  return candidate;
}

export function loadBundleTargets(options?: {
  contentDir?: string;
  outDir?: string;
}): BundleTargetConfig[] {
  const contentDir = options?.contentDir ?? DEFAULT_CONTENT_DIR;
  const outDir = options?.outDir ?? DEFAULT_DIST_DIR;
  const manifestPath = path.join(contentDir, 'bundles.yaml');

  if (!fs.existsSync(manifestPath)) {
    return [
      {
        id: 'anping-demo',
        packs: ['anping_demo'],
        outputPath: path.join(outDir, 'anping-demo.bundle.json'),
      },
    ];
  }

  const rawDoc = readYamlFile(manifestPath);
  const preIssues: ContentValidationIssue[] = [];
  scanForbiddenGraphicFields(rawDoc, 'bundles.yaml', preIssues);
  if (preIssues.length > 0) {
    throw new Error(preIssues.map((i) => `[${i.code}] ${i.path}: ${i.message}`).join('; '));
  }

  const parsed = BundlesManifestSchema.safeParse(rawDoc);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid bundles.yaml manifest: ${details}`);
  }

  const entries = Array.isArray(parsed.data.bundles)
    ? parsed.data.bundles
    : Object.entries(parsed.data.bundles).map(([id, body]) => ({ id, ...body }));

  if (entries.length === 0) {
    throw new Error('bundles.yaml must declare at least one bundle target');
  }

  const seenIds = new Set<string>();
  const targets: BundleTargetConfig[] = [];
  for (const entry of entries) {
    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate bundle id "${entry.id}" in bundles.yaml`);
    }
    seenIds.add(entry.id);
    const outputPath = resolveSafeOutputPath(entry.output, entry.id, outDir);
    const target: BundleTargetConfig = {
      id: entry.id,
      packs: [...entry.packs],
      outputPath,
    };
    if (entry.balance_overrides) {
      target.balanceOverrides = entry.balance_overrides as BalanceOverridesDef;
    }
    targets.push(target);
  }

  return targets;
}

function applyBalanceOverrides(
  balanceRaw: unknown,
  overrides: BalanceOverridesDef | undefined,
  preIssues: ContentValidationIssue[],
): unknown {
  if (!overrides) return balanceRaw;

  const parsedOverrides = BalanceOverridesSchema.safeParse(overrides);
  if (!parsedOverrides.success) {
    for (const issue of parsedOverrides.error.issues) {
      preIssues.push({
        level: 'error',
        code: 'L1_SCHEMA_INVALID',
        path: `balance_overrides.${issue.path.join('.')}`,
        message: issue.message,
      });
    }
    return balanceRaw;
  }

  if (balanceRaw === null || typeof balanceRaw !== 'object' || Array.isArray(balanceRaw)) {
    return balanceRaw;
  }

  const base = structuredClone(balanceRaw) as Record<string, unknown>;
  const ov = parsedOverrides.data;

  if (ov.character) {
    const cur =
      base.character !== null && typeof base.character === 'object' && !Array.isArray(base.character)
        ? (base.character as Record<string, unknown>)
        : {};
    base.character = { ...cur, ...ov.character };
  }
  if (ov.clock) {
    const cur =
      base.clock !== null && typeof base.clock === 'object' && !Array.isArray(base.clock)
        ? (base.clock as Record<string, unknown>)
        : {};
    base.clock = { ...cur, ...ov.clock };
  }
  if (ov.economy) {
    const cur =
      base.economy !== null && typeof base.economy === 'object' && !Array.isArray(base.economy)
        ? (base.economy as Record<string, unknown>)
        : {};
    base.economy = { ...cur, ...ov.economy };
  }

  return base;
}

export function compileContentFromDir(options: CompileContentOptions = {}): ContentValidationResult {
  const contentDir = options.contentDir ?? DEFAULT_CONTENT_DIR;
  const coreDir = path.join(contentDir, 'core');
  const packsRootDir = path.join(contentDir, 'packs');

  const namingRaw = readYamlFile(path.join(coreDir, 'naming.yaml'));
  const realmsRaw = readYamlFile(path.join(coreDir, 'realms.yaml'));
  const balanceRawOrig = readYamlFile(path.join(coreDir, 'balance.yaml'));
  const basicSkillsDoc = readYamlFile(path.join(coreDir, 'basic-skills.yaml'));
  const commonItemsDoc = readYamlFile(path.join(coreDir, 'common-items.yaml'));

  const preIssues: ContentValidationIssue[] = [];
  scanForbiddenGraphicFields(namingRaw, 'core/naming.yaml', preIssues);
  scanForbiddenGraphicFields(realmsRaw, 'core/realms.yaml', preIssues);
  scanForbiddenGraphicFields(balanceRawOrig, 'core/balance.yaml', preIssues);
  scanForbiddenGraphicFields(basicSkillsDoc, 'core/basic-skills.yaml', preIssues);
  scanForbiddenGraphicFields(commonItemsDoc, 'core/common-items.yaml', preIssues);
  if (options.balanceOverrides) {
    scanForbiddenGraphicFields(options.balanceOverrides, 'balance_overrides', preIssues);
  }

  const balanceRaw = applyBalanceOverrides(balanceRawOrig, options.balanceOverrides, preIssues);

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

  const initialHash = computeContentBundleHash(draftWithoutHash);
  const candidateBundle = {
    ...draftWithoutHash,
    content_hash: initialHash,
  };

  const validated = validateContentBundle(candidateBundle);
  if (!validated.ok || !validated.bundle) {
    return validated;
  }

  // Recompute canonical content_hash over the schema-normalized bundle (including Zod defaults)
  const { content_hash: _discarded, ...normalizedWithoutHash } = validated.bundle;
  void _discarded;
  const finalHash = computeContentBundleHash(normalizedWithoutHash);
  return {
    ok: true,
    issues: [],
    bundle: {
      ...normalizedWithoutHash,
      content_hash: finalHash,
    },
  };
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
    console.error('Usage: tsx packages/content-schema/src/cli.ts <lint|build> [--bundle <id>]');
    return 1;
  }

  let contentDir = DEFAULT_CONTENT_DIR;
  let outDir = DEFAULT_DIST_DIR;
  let filterBundleId: string | undefined;

  for (let i = 1; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === '--bundle' && i + 1 < argv.length) {
      filterBundleId = argv[i + 1];
      i += 1;
    } else if (tok === '--content-dir' && i + 1 < argv.length) {
      contentDir = path.resolve(argv[i + 1] ?? contentDir);
      i += 1;
    } else if (tok === '--out-dir' && i + 1 < argv.length) {
      outDir = path.resolve(argv[i + 1] ?? outDir);
      i += 1;
    }
  }

  let targets: BundleTargetConfig[];
  try {
    targets = loadBundleTargets({ contentDir, outDir });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[CONTENT-FAIL] Failed to load bundle manifest: ${msg}`);
    return 1;
  }

  if (filterBundleId) {
    targets = targets.filter((t) => t.id === filterBundleId);
    if (targets.length === 0) {
      console.error(`[CONTENT-FAIL] Unknown bundle target "${filterBundleId}"`);
      return 1;
    }
  }

  let hasFailure = false;
  for (const target of targets) {
    let result: ContentValidationResult;
    try {
      result = compileContentFromDir({
        contentDir,
        packIds: target.packs,
        bundleId: target.id,
        ...(target.balanceOverrides ? { balanceOverrides: target.balanceOverrides } : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[CONTENT-FAIL] [${target.id}] Failed to load YAML content: ${msg}`);
      hasFailure = true;
      continue;
    }

    if (!result.ok || !result.bundle) {
      console.error(
        `[CONTENT-LINT-FAIL] [${target.id}] Found ${result.issues.length} validation error(s):`,
      );
      for (const issue of result.issues) {
        console.error(`  - [${issue.code}] ${issue.path || '<root>'}: ${issue.message}`);
      }
      hasFailure = true;
      continue;
    }

    const b = result.bundle;
    console.log(
      `[CONTENT-LINT-OK] [${b.bundle_id}] Validated packs=[${b.pack_ids.join(', ')}] (nodes=${b.nodes.length}, npcs=${b.npcs.length}, skills=${b.skills.length}, items=${b.items.length}, dialogues=${b.dialogues.length}, hash=${b.content_hash.slice(0, 12)}…)`,
    );

    if (subcommand === 'build') {
      writeBundleAtomic(target.outputPath, b);
      const relOut = path.relative(REPO_ROOT, target.outputPath).split(path.sep).join('/');
      console.log(`[CONTENT-BUILD-OK] [${b.bundle_id}] Wrote ${relOut} (sha256=${b.content_hash})`);
    }
  }

  return hasFailure ? 1 : 0;
}

const isDirectEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  const code = runCli(process.argv.slice(2));
  process.exit(code);
}
