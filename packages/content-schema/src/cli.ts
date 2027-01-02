import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import {
  PackManifestDefSchema,
  PackPatchesDefSchema,
  SocialBanterShardFileSchema,
  scanForbiddenGraphicFields,
  validateContentBundle,
} from './schemas.js';
import {
  CONTENT_SCHEMA_VERSION,
  type BalanceOverridesDef,
  type BountyPoolDef,
  type CombatBanterBankDef,
  type CombatBanterShardDef,
  type CombatProseBankDef,
  type ContentBundle,
  type ContentValidationIssue,
  type ContentValidationResult,
  type DialogueDef,
  type ItemDef,
  type JianghuSocialBankDef,
  type JianghuSocialShardDef,
  type NodeDef,
  type NpcDef,
  type PackPatchesDef,
  type RegionMapDef,
  type RumorGuideDef,
  type SkillDef,
  type WorldCopyBundle,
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
        luck_cap: z.number().int().min(1).max(255).optional(),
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
  const pendingPatches: Array<{ packId: string; relPath: string; patches: PackPatchesDef }> = [];
  const pendingSocialShards: Array<{ relPath: string; shard: JianghuSocialShardDef }> = [];
  const pendingBanterShards: Array<{ relPath: string; shard: CombatBanterShardDef }> = [];
  const loadedPackSet = new Set<string>();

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
      const fileBase = path.basename(yamlPath);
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

      // Pack manifest metadata file (pack.yaml / pack.yml)
      if (fileBase === 'pack.yaml' || fileBase === 'pack.yml' || 'pack_id' in record) {
        const parsedManifest = PackManifestDefSchema.safeParse(record);
        if (!parsedManifest.success) {
          for (const zIssue of parsedManifest.error.issues) {
            preIssues.push({
              level: 'error',
              code: 'L1_SCHEMA_INVALID',
              path: `${relYamlPath}.${zIssue.path.join('.')}`,
              message: zIssue.message,
            });
          }
          continue;
        }
        if (parsedManifest.data.pack_id !== packId) {
          preIssues.push({
            level: 'error',
            code: 'L1_SCHEMA_INVALID',
            path: `${relYamlPath}.pack_id`,
            message: `pack.yaml pack_id "${parsedManifest.data.pack_id}" does not match directory "${packId}"`,
          });
        }
        for (const dep of parsedManifest.data.depends_on ?? []) {
          if (!loadedPackSet.has(dep)) {
            preIssues.push({
              level: 'error',
              code: 'L2A_DANGLING_REF',
              path: `${relYamlPath}.depends_on`,
              message: `Pack "${packId}" depends_on "${dep}", which was not loaded earlier in pack_ids`,
            });
          }
        }
        continue;
      }

      // Cross-pack append-only patches file (patches.yaml / patches.yml)
      if (
        fileBase === 'patches.yaml' ||
        fileBase === 'patches.yml' ||
        'node_patches' in record ||
        'dialogue_patches' in record ||
        'npc_patches' in record ||
        'skill_patches' in record ||
        'ui_guide' in record ||
        'combat_prose' in record ||
        'world_copy' in record ||
        'bounty_pool' in record ||
        'rumor_guides' in record
      ) {
        const parsedPatches = PackPatchesDefSchema.safeParse(record);
        if (!parsedPatches.success) {
          for (const zIssue of parsedPatches.error.issues) {
            preIssues.push({
              level: 'error',
              code: 'L1_SCHEMA_INVALID',
              path: `${relYamlPath}.${zIssue.path.join('.')}`,
              message: zIssue.message,
            });
          }
          continue;
        }
        pendingPatches.push({ packId, relPath: relYamlPath, patches: parsedPatches.data });
        continue;
      }

      // Pack-generic social graph / combat banter shard routing (zero hardcoded pack path)
      if ('jianghu_social' in record || 'combat_banter' in record) {
        const parsedShard = SocialBanterShardFileSchema.safeParse(record);
        if (!parsedShard.success) {
          for (const zIssue of parsedShard.error.issues) {
            preIssues.push({
              level: 'error',
              code: 'L1_SCHEMA_INVALID',
              path: `${relYamlPath}.${zIssue.path.join('.')}`,
              message: zIssue.message,
            });
          }
          continue;
        }
        if (parsedShard.data.jianghu_social) {
          pendingSocialShards.push({ relPath: relYamlPath, shard: parsedShard.data.jianghu_social });
        }
        if (parsedShard.data.combat_banter) {
          pendingBanterShards.push({ relPath: relYamlPath, shard: parsedShard.data.combat_banter });
        }
        continue;
      }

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
          path: relYamlPath,
          message: `Unrecognized top-level keys in pack YAML: [${unknownKeys.join(', ')}]`,
        });
      }
    }

    loadedPackSet.add(packId);
  }

  // Apply append-only cross-pack patches in pack declaration order, keeping bundle.nodes and regions[].nodes 100% synced ([ENG-V100-02])
  let uiGuide: string | undefined;
  let combatProse: CombatProseBankDef | undefined;
  let worldCopy: WorldCopyBundle | undefined;
  let bountyPool: BountyPoolDef | undefined;
  let rumorGuides: Record<string, RumorGuideDef> | undefined;
  if (preIssues.length === 0 && pendingPatches.length > 0) {
    const patchMeta = applyPendingPatchesInPlace(
      pendingPatches,
      regions as Array<Record<string, unknown>>,
      nodes as Array<Record<string, unknown>>,
      npcs as Array<Record<string, unknown>>,
      dialogues as Array<Record<string, unknown>>,
      skills as Array<Record<string, unknown>>,
      preIssues,
    );
    uiGuide = patchMeta.uiGuide;
    combatProse = patchMeta.combatProse;
    worldCopy = patchMeta.worldCopy;
    bountyPool = patchMeta.bountyPool;
    rumorGuides = patchMeta.rumorGuides;
  }

  let jianghuSocial: JianghuSocialBankDef | undefined;
  if (preIssues.length === 0 && pendingSocialShards.length > 0) {
    jianghuSocial = mergeSocialShards(pendingSocialShards, preIssues);
  }
  let combatBanter: CombatBanterBankDef | undefined;
  if (preIssues.length === 0 && pendingBanterShards.length > 0) {
    combatBanter = mergeBanterShards(pendingBanterShards, preIssues);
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
    ...(uiGuide !== undefined ? { ui_guide: uiGuide } : {}),
    ...(combatProse !== undefined ? { combat_prose: combatProse } : {}),
    ...(worldCopy !== undefined ? { world_copy: worldCopy } : {}),
    ...(bountyPool !== undefined ? { bounty_pool: bountyPool } : {}),
    ...(rumorGuides !== undefined ? { rumor_guides: rumorGuides } : {}),
    ...(jianghuSocial !== undefined ? { jianghu_social: jianghuSocial } : {}),
    ...(combatBanter !== undefined ? { combat_banter: combatBanter } : {}),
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
    ...(validated.warnings && validated.warnings.length > 0 ? { warnings: validated.warnings } : {}),
    bundle: {
      ...normalizedWithoutHash,
      content_hash: finalHash,
    },
  };
}

function mergeUniqueRecord<V>(
  target: Record<string, V>,
  source: Record<string, V> | undefined,
  relPath: string,
  section: string,
  issues: ContentValidationIssue[],
): void {
  if (!source) return;
  for (const [k, v] of Object.entries(source)) {
    if (Object.prototype.hasOwnProperty.call(target, k)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${relPath}.${section}.${k}`,
        message: `Duplicate key "${k}" across shards in ${section}`,
      });
      continue;
    }
    target[k] = structuredClone(v);
  }
}

function mergeUniqueArray<T extends { id: string }>(
  target: T[],
  seenIds: Set<string>,
  source: readonly T[] | undefined,
  relPath: string,
  section: string,
  issues: ContentValidationIssue[],
): void {
  if (!source) return;
  source.forEach((item, idx) => {
    if (seenIds.has(item.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${relPath}.${section}[${idx}].id`,
        message: `Duplicate id "${item.id}" across shards in ${section}`,
      });
      return;
    }
    seenIds.add(item.id);
    target.push(structuredClone(item));
  });
}

function mergeSocialShards(
  shards: ReadonlyArray<{ relPath: string; shard: JianghuSocialShardDef }>,
  issues: ContentValidationIssue[],
): JianghuSocialBankDef {
  const nodes: JianghuSocialBankDef['nodes'] = {};
  const hubs: JianghuSocialBankDef['hubs'] = {};
  const ties: JianghuSocialBankDef['ties'] = [];
  const deeds: JianghuSocialBankDef['deeds'] = [];
  const social_lines: JianghuSocialBankDef['social_lines'] = [];
  const minor_echoes: NonNullable<JianghuSocialBankDef['minor_echoes']> = [];
  const seenTieIds = new Set<string>();
  const seenDeedIds = new Set<string>();
  const seenLineIds = new Set<string>();
  const seenEchoIds = new Set<string>();

  for (const { relPath, shard } of shards) {
    mergeUniqueRecord(nodes, shard.nodes, relPath, 'jianghu_social.nodes', issues);
    mergeUniqueRecord(hubs, shard.hubs, relPath, 'jianghu_social.hubs', issues);
    mergeUniqueArray(ties, seenTieIds, shard.ties, relPath, 'jianghu_social.ties', issues);
    mergeUniqueArray(deeds, seenDeedIds, shard.deeds, relPath, 'jianghu_social.deeds', issues);
    mergeUniqueArray(social_lines, seenLineIds, shard.social_lines, relPath, 'jianghu_social.social_lines', issues);
    mergeUniqueArray(minor_echoes, seenEchoIds, shard.minor_echoes, relPath, 'jianghu_social.minor_echoes', issues);
  }

  return {
    nodes,
    ties,
    deeds,
    hubs,
    social_lines,
    ...(minor_echoes.length > 0 ? { minor_echoes } : {}),
  };
}

function mergeBanterShards(
  shards: ReadonlyArray<{ relPath: string; shard: CombatBanterShardDef }>,
  issues: ContentValidationIssue[],
): CombatBanterBankDef {
  const meta: CombatBanterBankDef['meta'] = {};
  const addr_table: Record<string, unknown> = {};
  const settlements: Record<string, unknown> = {};
  const voices: Record<string, unknown> = {};
  const overrides: CombatBanterBankDef['overrides'] = {};
  const rules: CombatBanterBankDef['rules'] = [];
  const seenRuleIds = new Set<string>();

  for (const { relPath, shard } of shards) {
    mergeUniqueRecord(meta, shard.meta, relPath, 'combat_banter.meta', issues);
    mergeUniqueRecord(addr_table, shard.addr_table as Record<string, unknown> | undefined, relPath, 'combat_banter.addr_table', issues);
    mergeUniqueRecord(settlements, shard.settlements as Record<string, unknown> | undefined, relPath, 'combat_banter.settlements', issues);
    mergeUniqueRecord(voices, shard.voices as Record<string, unknown> | undefined, relPath, 'combat_banter.voices', issues);
    mergeUniqueRecord(overrides, shard.overrides, relPath, 'combat_banter.overrides', issues);
    mergeUniqueArray(rules, seenRuleIds, shard.rules, relPath, 'combat_banter.rules', issues);
  }

  return {
    meta,
    addr_table: addr_table as CombatBanterBankDef['addr_table'],
    settlements: settlements as CombatBanterBankDef['settlements'],
    voices: voices as CombatBanterBankDef['voices'],
    overrides,
    rules,
  };
}

function applyPendingPatchesInPlace(
  pendingPatches: Array<{ packId: string; relPath: string; patches: PackPatchesDef }>,
  regions: Array<Record<string, unknown>>,
  nodes: Array<Record<string, unknown>>,
  npcs: Array<Record<string, unknown>>,
  dialogues: Array<Record<string, unknown>>,
  skills: Array<Record<string, unknown>>,
  issues: ContentValidationIssue[],
): {
  uiGuide?: string;
  combatProse?: CombatProseBankDef;
  worldCopy?: WorldCopyBundle;
  bountyPool?: BountyPoolDef;
  rumorGuides?: Record<string, RumorGuideDef>;
} {
  const nodeById = new Map<string, Record<string, unknown>>();
  const regionNodeById = new Map<string, Record<string, unknown>>();
  for (const n of nodes) {
    if (typeof n.id === 'string') nodeById.set(n.id, n);
  }
  for (const r of regions) {
    const rNodes = Array.isArray(r.nodes) ? (r.nodes as Array<Record<string, unknown>>) : [];
    for (const rn of rNodes) {
      if (typeof rn.id === 'string') regionNodeById.set(rn.id, rn);
    }
  }

  const npcById = new Map<string, Record<string, unknown>>();
  for (const npc of npcs) {
    if (typeof npc.id === 'string') npcById.set(npc.id, npc);
  }

  const dialogueById = new Map<string, Record<string, unknown>>();
  for (const dlg of dialogues) {
    if (typeof dlg.id === 'string') dialogueById.set(dlg.id, dlg);
  }

  const skillById = new Map<string, Record<string, unknown>>();
  for (const sk of skills) {
    if (typeof sk.id === 'string') skillById.set(sk.id, sk);
  }

  let uiGuide: string | undefined;
  let combatProse: CombatProseBankDef | undefined;
  let worldCopy: WorldCopyBundle | undefined;
  let bountyPool: BountyPoolDef | undefined;
  let rumorGuides: Record<string, RumorGuideDef> | undefined;

  for (const { relPath, patches } of pendingPatches) {
    if (patches.ui_guide !== undefined) {
      uiGuide = patches.ui_guide;
    }
    if (patches.combat_prose !== undefined) {
      combatProse = structuredClone(patches.combat_prose);
    }
    if (patches.world_copy !== undefined) {
      worldCopy = structuredClone(patches.world_copy);
    }
    if (patches.bounty_pool !== undefined) {
      bountyPool = structuredClone(patches.bounty_pool);
    }
    if (patches.rumor_guides !== undefined) {
      rumorGuides = {
        ...(rumorGuides ?? {}),
        ...structuredClone(patches.rumor_guides),
      };
    }

    patches.skill_patches?.forEach((sp, pIdx) => {
      const basePath = `${relPath}.skill_patches[${pIdx}]`;
      const targetSkill = skillById.get(sp.skill_id);
      if (!targetSkill) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.skill_id`,
          message: `skill_patch targets unknown skill_id "${sp.skill_id}"`,
        });
        return;
      }
      if (sp.desc !== undefined) targetSkill.desc = sp.desc;
      if (sp.add_actives) {
        const curActives = Array.isArray(targetSkill.actives)
          ? ([...targetSkill.actives] as Array<Record<string, unknown>>)
          : [];
        sp.add_actives.forEach((mv, aIdx) => {
          if (curActives.some((old) => old.id === mv.id)) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_actives[${aIdx}].id`,
              message: `skill_patch for "${sp.skill_id}" duplicates existing active id "${mv.id}"`,
            });
            return;
          }
          curActives.push(structuredClone(mv) as unknown as Record<string, unknown>);
        });
        targetSkill.actives = curActives;
      }
    });

    // 1. node_patches (sync both bundle.nodes AND regions[].nodes)
    patches.node_patches?.forEach((np, pIdx) => {
      const basePath = `${relPath}.node_patches[${pIdx}]`;
      const targetNode = nodeById.get(np.node_id);
      if (!targetNode) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.node_id`,
          message: `node_patch targets unknown node_id "${np.node_id}"`,
        });
        return;
      }
      const targetRegionNode = regionNodeById.get(np.node_id);

      if (np.add_exits) {
        const curExits = Array.isArray(targetNode.exits)
          ? ([...targetNode.exits] as Array<Record<string, unknown>>)
          : [];
        np.add_exits.forEach((ex, eIdx) => {
          const dupDir = curExits.some((old) => old.dir === ex.dir);
          const dupTarget = curExits.some((old) => old.target === ex.target);
          if (dupDir || dupTarget) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_exits[${eIdx}]`,
              message: `node_patch for "${np.node_id}" duplicates existing exit dir "${ex.dir}" or target "${ex.target}"`,
            });
            return;
          }
          curExits.push(structuredClone(ex) as unknown as Record<string, unknown>);
        });
        targetNode.exits = curExits;
        if (targetRegionNode && targetRegionNode !== targetNode) {
          targetRegionNode.exits = structuredClone(curExits);
        }
      }

      if (np.add_npcs) {
        const curNpcs = Array.isArray(targetNode.npcs) ? ([...targetNode.npcs] as string[]) : [];
        np.add_npcs.forEach((npcId, nIdx) => {
          if (curNpcs.includes(npcId)) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_npcs[${nIdx}]`,
              message: `node_patch for "${np.node_id}" duplicates existing npc "${npcId}"`,
            });
            return;
          }
          curNpcs.push(npcId);
        });
        targetNode.npcs = curNpcs;
        if (targetRegionNode && targetRegionNode !== targetNode) {
          targetRegionNode.npcs = [...curNpcs];
        }
      }

      if (np.add_inline_inspectables) {
        const curIns = Array.isArray(targetNode.inline_inspectables)
          ? ([...targetNode.inline_inspectables] as Array<Record<string, unknown>>)
          : [];
        np.add_inline_inspectables.forEach((ins, iIdx) => {
          const dupAction = curIns.some((old) => old.action_id === ins.action_id);
          const dupKw = curIns.some((old) => old.keyword === ins.keyword);
          if (dupAction || dupKw) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_inline_inspectables[${iIdx}]`,
              message: `node_patch for "${np.node_id}" duplicates inspectable action_id "${ins.action_id}" or keyword "${ins.keyword}"`,
            });
            return;
          }
          curIns.push(structuredClone(ins) as unknown as Record<string, unknown>);
        });
        targetNode.inline_inspectables = curIns;
        if (targetRegionNode && targetRegionNode !== targetNode) {
          targetRegionNode.inline_inspectables = structuredClone(curIns);
        }
      }
    });

    // 2. dialogue_patches (add_nodes first, then append_choices)
    patches.dialogue_patches?.forEach((dp, pIdx) => {
      const basePath = `${relPath}.dialogue_patches[${pIdx}]`;
      const targetDlg = dialogueById.get(dp.dialogue_id);
      if (!targetDlg) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.dialogue_id`,
          message: `dialogue_patch targets unknown dialogue_id "${dp.dialogue_id}"`,
        });
        return;
      }
      const dlgNodes =
        targetDlg.nodes !== null && typeof targetDlg.nodes === 'object' && !Array.isArray(targetDlg.nodes)
          ? ({ ...(targetDlg.nodes as Record<string, unknown>) })
          : {};

      if (dp.add_nodes) {
        for (const [nodeKey, newNode] of Object.entries(dp.add_nodes)) {
          if (Object.prototype.hasOwnProperty.call(dlgNodes, nodeKey)) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_nodes.${nodeKey}`,
              message: `dialogue_patch for "${dp.dialogue_id}" cannot overwrite existing dialogue node "${nodeKey}"`,
            });
            continue;
          }
          dlgNodes[nodeKey] = structuredClone(newNode);
        }
      }

      if (dp.append_choices) {
        for (const [nodeKey, newChoices] of Object.entries(dp.append_choices)) {
          const existingNode = dlgNodes[nodeKey];
          if (!existingNode || typeof existingNode !== 'object' || Array.isArray(existingNode)) {
            issues.push({
              level: 'error',
              code: 'L2A_DANGLING_REF',
              path: `${basePath}.append_choices.${nodeKey}`,
              message: `dialogue_patch for "${dp.dialogue_id}" targets unknown dialogue node "${nodeKey}"`,
            });
            continue;
          }
          const nodeRec = structuredClone(existingNode) as Record<string, unknown>;
          const curChoices = Array.isArray(nodeRec.choices)
            ? ([...nodeRec.choices] as Array<Record<string, unknown>>)
            : [];
          newChoices.forEach((ch, cIdx) => {
            if (curChoices.some((old) => old.id === ch.id)) {
              issues.push({
                level: 'error',
                code: 'L1_DUPLICATE_ID',
                path: `${basePath}.append_choices.${nodeKey}[${cIdx}].id`,
                message: `dialogue_patch for "${dp.dialogue_id}.${nodeKey}" duplicates choice id "${ch.id}"`,
              });
              return;
            }
            curChoices.push(structuredClone(ch) as unknown as Record<string, unknown>);
          });
          nodeRec.choices = curChoices;
          dlgNodes[nodeKey] = nodeRec;
        }
      }

      targetDlg.nodes = dlgNodes;
    });

    // 3. npc_patches (set_bounty_board, set_forge_smith, add_drops, add_shop_stock, add_teachable_skills with monotonic max_level expansion)
    patches.npc_patches?.forEach((np, pIdx) => {
      const basePath = `${relPath}.npc_patches[${pIdx}]`;
      const targetNpc = npcById.get(np.npc_id);
      if (!targetNpc) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.npc_id`,
          message: `npc_patch targets unknown npc_id "${np.npc_id}"`,
        });
        return;
      }

      if (np.set_bounty_board !== undefined) {
        if (targetNpc.bounty_board !== undefined) {
          issues.push({
            level: 'error',
            code: 'L1_DUPLICATE_ID',
            path: `${basePath}.set_bounty_board`,
            message: `npc_patch for "${np.npc_id}" cannot overwrite existing bounty_board "${String(targetNpc.bounty_board)}"`,
          });
        } else {
          targetNpc.bounty_board = np.set_bounty_board;
        }
      }

      if (np.set_forge_smith !== undefined) {
        if (targetNpc.forge_smith !== undefined) {
          issues.push({
            level: 'error',
            code: 'L1_DUPLICATE_ID',
            path: `${basePath}.set_forge_smith`,
            message: `npc_patch for "${np.npc_id}" cannot overwrite existing forge_smith`,
          });
        } else {
          targetNpc.forge_smith = np.set_forge_smith;
        }
      }

      if (np.set_forge_condition !== undefined) {
        if (targetNpc.forge_condition !== undefined && targetNpc.forge_condition !== null) {
          issues.push({
            level: 'error',
            code: 'L1_DUPLICATE_ID',
            path: `${basePath}.set_forge_condition`,
            message: `npc_patch for "${np.npc_id}" cannot overwrite existing forge_condition`,
          });
        } else {
          targetNpc.forge_condition = structuredClone(np.set_forge_condition);
        }
      }

      if (np.add_drops) {
        const curDrops = Array.isArray(targetNpc.drops)
          ? ([...targetNpc.drops] as Array<Record<string, unknown>>)
          : [];
        np.add_drops.forEach((drop, dIdx) => {
          if (curDrops.some((old) => old.item_id === drop.item_id)) {
            issues.push({
              level: 'error',
              code: 'L1_DUPLICATE_ID',
              path: `${basePath}.add_drops[${dIdx}].item_id`,
              message: `npc_patch for "${np.npc_id}" duplicates existing drop item_id "${drop.item_id}"`,
            });
            return;
          }
          curDrops.push(structuredClone(drop) as unknown as Record<string, unknown>);
        });
        targetNpc.drops = curDrops;
      }

      if (np.add_shop_stock) {
        const curShop = targetNpc.shop;
        if (
          !curShop ||
          typeof curShop !== 'object' ||
          Array.isArray(curShop) ||
          (curShop as Record<string, unknown>).mode === 'pawn'
        ) {
          issues.push({
            level: 'error',
            code: 'L1_SCHEMA_INVALID',
            path: `${basePath}.add_shop_stock`,
            message: `npc_patch add_shop_stock requires target NPC "${np.npc_id}" to have a buy/both shop`,
          });
        } else {
          const shopRec = structuredClone(curShop) as Record<string, unknown>;
          const curStock = Array.isArray(shopRec.stock)
            ? ([...shopRec.stock] as Array<Record<string, unknown>>)
            : [];
          np.add_shop_stock.forEach((entry, sIdx) => {
            if (curStock.some((old) => old.item_id === entry.item_id)) {
              issues.push({
                level: 'error',
                code: 'L1_DUPLICATE_ID',
                path: `${basePath}.add_shop_stock[${sIdx}].item_id`,
                message: `npc_patch for "${np.npc_id}" duplicates existing shop stock item_id "${entry.item_id}"`,
              });
              return;
            }
            curStock.push(structuredClone(entry) as unknown as Record<string, unknown>);
          });
          shopRec.stock = curStock;
          targetNpc.shop = shopRec;
        }
      }

      if (np.add_teachable_skills) {
        const curTeach = Array.isArray(targetNpc.teachable_skills)
          ? (structuredClone(targetNpc.teachable_skills) as Array<Record<string, unknown>>)
          : [];
        np.add_teachable_skills.forEach((entry, tIdx) => {
          const existing = curTeach.find((old) => old.skill_id === entry.skill_id);
          if (existing) {
            const oldMax = typeof existing.max_level === 'number' ? existing.max_level : 0;
            if (entry.max_level <= oldMax) {
              issues.push({
                level: 'error',
                code: 'L1_DUPLICATE_ID',
                path: `${basePath}.add_teachable_skills[${tIdx}]`,
                message: `npc_patch for "${np.npc_id}" skill "${entry.skill_id}" only allows strictly monotonic max_level expansion (${oldMax} -> ${entry.max_level} rejected)`,
              });
              return;
            }
            if (entry.condition !== undefined && JSON.stringify(entry.condition) !== JSON.stringify(existing.condition ?? null)) {
              issues.push({
                level: 'error',
                code: 'L1_SCHEMA_INVALID',
                path: `${basePath}.add_teachable_skills[${tIdx}].condition`,
                message: `npc_patch monotonic skill expansion for "${np.npc_id}.${entry.skill_id}" cannot modify existing condition`,
              });
              return;
            }
            existing.max_level = entry.max_level;
            return;
          }
          curTeach.push(structuredClone(entry) as unknown as Record<string, unknown>);
        });
        targetNpc.teachable_skills = curTeach;
      }
    });
  }
  return {
    ...(uiGuide !== undefined ? { uiGuide } : {}),
    ...(combatProse !== undefined ? { combatProse } : {}),
    ...(worldCopy !== undefined ? { worldCopy } : {}),
    ...(bountyPool !== undefined ? { bountyPool } : {}),
    ...(rumorGuides !== undefined ? { rumorGuides } : {}),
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
    if (result.warnings && result.warnings.length > 0) {
      for (const warn of result.warnings) {
        console.warn(`  [CONTENT-WARN] [${b.bundle_id}] [${warn.code}] ${warn.path || '<root>'}: ${warn.message}`);
      }
    }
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
