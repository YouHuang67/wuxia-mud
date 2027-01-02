import {
  CONTENT_SCHEMA_VERSION,
  type ActiveMoveLookupEntry,
  type ContentBundle,
  type ContentRegistry,
  type EquipSkillSlot,
  type FlyAnchorLookupEntry,
  type NodeDef,
  type RegionMapDef,
  type RumorGuideDef,
  type SkillDef,
  type WeaponType,
} from './types.js';
import { extractRumorTextMap } from './schemas.js';

export function createContentRegistry(bundle: ContentBundle): ContentRegistry {
  if (bundle.schema_version > CONTENT_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported newer content bundle schema_version=${bundle.schema_version} (supported=${CONTENT_SCHEMA_VERSION})`,
    );
  }

  const toMap = <T extends { id: string }>(arr: readonly T[]) => new Map(arr.map((x) => [x.id, x]));
  const sectsById = toMap(bundle.naming.sects);
  const regionsById = new Map<string, RegionMapDef>();
  const regionByNodeId = new Map<string, RegionMapDef>();
  for (const region of bundle.regions) {
    regionsById.set(region.region_id, region);
    for (const node of region.nodes) regionByNodeId.set(node.id, region);
  }

  const nodesById = new Map<string, NodeDef>();
  const flyAnchorsById = new Map<string, FlyAnchorLookupEntry>();
  for (const node of bundle.nodes) {
    nodesById.set(node.id, node);
    if (node.region_id && !regionByNodeId.has(node.id)) {
      const parentRegion = regionsById.get(node.region_id);
      if (parentRegion) regionByNodeId.set(node.id, parentRegion);
    }
    if (node.fly_anchor) flyAnchorsById.set(node.fly_anchor.anchor_id, { nodeId: node.id, anchor: node.fly_anchor });
  }

  const npcsById = toMap(bundle.npcs);
  const skillsById = new Map<string, SkillDef>();
  const activeMovesById = new Map<string, ActiveMoveLookupEntry>();
  const basicSkillsByKey = new Map<string, SkillDef>();
  for (const skill of bundle.skills) {
    skillsById.set(skill.id, skill);
    if (skill.is_basic) {
      const key = skill.slot_category === 'weapon' ? `weapon:${skill.weapon_type ?? ''}` : skill.slot_category;
      if (!basicSkillsByKey.has(key)) basicSkillsByKey.set(key, skill);
    }
    for (const move of skill.actives) activeMovesById.set(move.id, { skill, move });
  }

  const itemsById = toMap(bundle.items);
  const dialoguesById = toMap(bundle.dialogues);
  const rumorTextById = extractRumorTextMap(bundle);
  const rumorGuidesById = new Map<string, RumorGuideDef>(Object.entries(bundle.rumor_guides ?? {}));
  const realmTitles = Object.freeze(bundle.realms.realms.map((r) => r.title));
  const sectsMeta = Object.freeze([...bundle.naming.sects]);

  return Object.freeze({
    schemaVersion: bundle.schema_version,
    bundleId: bundle.bundle_id,
    contentHash: bundle.content_hash,
    packIds: Object.freeze([...bundle.pack_ids]),
    bundle,
    naming: bundle.naming,
    sectsMeta,
    realms: bundle.realms,
    realmTitles,
    balance: bundle.balance,
    regions: bundle.regions,
    nodes: bundle.nodes,
    npcs: bundle.npcs,
    skills: bundle.skills,
    items: bundle.items,
    dialogues: bundle.dialogues,
    sectsById,
    regionsById,
    regionByNodeId,
    nodesById,
    npcsById,
    skillsById,
    activeMovesById,
    itemsById,
    dialoguesById,
    flyAnchorsById,
    rumorTextById,
    rumorGuidesById,
    getNode: (id: string) => nodesById.get(id),
    getRegionForNode: (nodeId: string) => regionByNodeId.get(nodeId),
    getNpc: (id: string) => npcsById.get(id),
    getSkill: (id: string) => skillsById.get(id),
    getBasicSkillForSlot: (slot: EquipSkillSlot, weaponType?: WeaponType | null) =>
      slot === 'weapon' ? (weaponType ? basicSkillsByKey.get(`weapon:${weaponType}`) : undefined) : basicSkillsByKey.get(slot),
    getActiveMove: (moveId: string) => activeMovesById.get(moveId),
    getItem: (id: string) => itemsById.get(id),
    getDialogue: (id: string) => dialoguesById.get(id),
    getSectMeta: (sectId: string) => sectsById.get(sectId),
    getRealmTitle: (realmIndex: number) =>
      realmTitles.length
        ? (realmTitles[Math.max(0, Math.min(Math.trunc(realmIndex), realmTitles.length - 1))] ?? '不堪一击')
        : '不堪一击',
  });
}
