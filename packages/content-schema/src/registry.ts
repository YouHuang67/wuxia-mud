import {
  CONTENT_SCHEMA_VERSION,
  type ActiveMoveLookupEntry,
  type ContentBundle,
  type ContentRegistry,
  type DialogueDef,
  type EquipSkillSlot,
  type FlyAnchorLookupEntry,
  type ItemDef,
  type NodeDef,
  type NpcDef,
  type RegionMapDef,
  type SectMetaDef,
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

  const sectsById = new Map<string, SectMetaDef>();
  for (const sect of bundle.naming.sects) {
    sectsById.set(sect.id, sect);
  }

  const regionsById = new Map<string, RegionMapDef>();
  const regionByNodeId = new Map<string, RegionMapDef>();
  for (const region of bundle.regions) {
    regionsById.set(region.region_id, region);
    for (const node of region.nodes) {
      regionByNodeId.set(node.id, region);
    }
  }

  const nodesById = new Map<string, NodeDef>();
  const flyAnchorsById = new Map<string, FlyAnchorLookupEntry>();
  for (const node of bundle.nodes) {
    nodesById.set(node.id, node);
    if (node.region_id && !regionByNodeId.has(node.id)) {
      const parentRegion = regionsById.get(node.region_id);
      if (parentRegion) {
        regionByNodeId.set(node.id, parentRegion);
      }
    }
    if (node.fly_anchor) {
      flyAnchorsById.set(node.fly_anchor.anchor_id, {
        nodeId: node.id,
        anchor: node.fly_anchor,
      });
    }
  }

  const npcsById = new Map<string, NpcDef>();
  for (const npc of bundle.npcs) {
    npcsById.set(npc.id, npc);
  }

  const skillsById = new Map<string, SkillDef>();
  const activeMovesById = new Map<string, ActiveMoveLookupEntry>();
  const basicSkillsByKey = new Map<string, SkillDef>();
  for (const skill of bundle.skills) {
    skillsById.set(skill.id, skill);
    if (skill.is_basic) {
      const key =
        skill.slot_category === 'weapon'
          ? `weapon:${skill.weapon_type ?? ''}`
          : skill.slot_category;
      if (!basicSkillsByKey.has(key)) {
        basicSkillsByKey.set(key, skill);
      }
    }
    for (const move of skill.actives) {
      activeMovesById.set(move.id, { skill, move });
    }
  }

  const itemsById = new Map<string, ItemDef>();
  for (const item of bundle.items) {
    itemsById.set(item.id, item);
  }

  const dialoguesById = new Map<string, DialogueDef>();
  for (const dlg of bundle.dialogues) {
    dialoguesById.set(dlg.id, dlg);
  }

  const rumorTextById = extractRumorTextMap(bundle);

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

    getNode(id: string): NodeDef | undefined {
      return nodesById.get(id);
    },
    getRegionForNode(nodeId: string): RegionMapDef | undefined {
      return regionByNodeId.get(nodeId);
    },
    getNpc(id: string): NpcDef | undefined {
      return npcsById.get(id);
    },
    getSkill(id: string): SkillDef | undefined {
      return skillsById.get(id);
    },
    getBasicSkillForSlot(
      slot: EquipSkillSlot,
      weaponType?: WeaponType | null,
    ): SkillDef | undefined {
      if (slot === 'weapon') {
        return weaponType ? basicSkillsByKey.get(`weapon:${weaponType}`) : undefined;
      }
      return basicSkillsByKey.get(slot);
    },
    getActiveMove(moveId: string): ActiveMoveLookupEntry | undefined {
      return activeMovesById.get(moveId);
    },
    getItem(id: string): ItemDef | undefined {
      return itemsById.get(id);
    },
    getDialogue(id: string): DialogueDef | undefined {
      return dialoguesById.get(id);
    },
    getSectMeta(sectId: string): SectMetaDef | undefined {
      return sectsById.get(sectId);
    },
    getRealmTitle(realmIndex: number): string {
      if (realmTitles.length === 0) {
        return '不堪一击';
      }
      const clamped = Math.max(0, Math.min(Math.trunc(realmIndex), realmTitles.length - 1));
      return realmTitles[clamped] ?? '不堪一击';
    },
  });
}
