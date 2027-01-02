import {
  CONTENT_SCHEMA_VERSION,
  type ActiveMoveLookupEntry,
  type BanterRuleDef,
  type BanterStage,
  type ContentBundle,
  type ContentRegistry,
  type EquipSkillSlot,
  type FlyAnchorLookupEntry,
  type NodeDef,
  type RegionMapDef,
  type RumorGuideDef,
  type SkillDef,
  type SocialAdjEdge,
  type SocialHubDef,
  type WeaponType,
} from './types.js';
import { extractRumorTextMap } from './schemas.js';

export function createContentRegistry(bundle: ContentBundle): ContentRegistry {
  if (bundle.schema_version > CONTENT_SCHEMA_VERSION) throw new Error(`Unsupported schema_version=${bundle.schema_version}`);
  const toMap = <T extends { id: string }>(arr: readonly T[]) => new Map(arr.map((x) => [x.id, x]));
  const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  const sectsById = toMap(bundle.naming.sects);
  const regionsById = new Map<string, RegionMapDef>();
  const regionByNodeId = new Map<string, RegionMapDef>();
  for (const r of bundle.regions) { regionsById.set(r.region_id, r); for (const n of r.nodes) regionByNodeId.set(n.id, r); }
  const nodesById = new Map<string, NodeDef>();
  const flyAnchorsById = new Map<string, FlyAnchorLookupEntry>();
  for (const n of bundle.nodes) {
    nodesById.set(n.id, n);
    if (n.region_id && !regionByNodeId.has(n.id)) { const pr = regionsById.get(n.region_id); if (pr) regionByNodeId.set(n.id, pr); }
    if (n.fly_anchor) flyAnchorsById.set(n.fly_anchor.anchor_id, { nodeId: n.id, anchor: n.fly_anchor });
  }
  const npcsById = toMap(bundle.npcs);
  const skillsById = new Map<string, SkillDef>();
  const activeMovesById = new Map<string, ActiveMoveLookupEntry>();
  const basicSkillsByKey = new Map<string, SkillDef>();
  for (const sk of bundle.skills) {
    skillsById.set(sk.id, sk);
    if (sk.is_basic) {
      const k = sk.slot_category === 'weapon' ? `weapon:${sk.weapon_type ?? ''}` : sk.slot_category;
      if (!basicSkillsByKey.has(k)) basicSkillsByKey.set(k, sk);
    }
    for (const move of sk.actives) activeMovesById.set(move.id, { skill: sk, move });
  }
  const itemsById = toMap(bundle.items);
  const dialoguesById = toMap(bundle.dialogues);
  const socialAdj = new Map<string, SocialAdjEdge[]>();
  for (const t of bundle.jianghu_social?.ties ?? []) {
    push(socialAdj, t.a, { targetId: t.b, kind: t.kind });
    if (t.bi !== false) push(socialAdj, t.b, { targetId: t.a, kind: t.kind });
  }
  const banterRulesByStage = new Map<BanterStage, BanterRuleDef[]>();
  for (const r of bundle.combat_banter?.rules ?? []) for (const st of r.stages) push(banterRulesByStage, st, r);
  const realmTitles = Object.freeze(bundle.realms.realms.map((r) => r.title));
  return Object.freeze({
    schemaVersion: bundle.schema_version, bundleId: bundle.bundle_id, contentHash: bundle.content_hash,
    packIds: Object.freeze([...bundle.pack_ids]), bundle, naming: bundle.naming,
    sectsMeta: Object.freeze([...bundle.naming.sects]), realms: bundle.realms, realmTitles, balance: bundle.balance,
    regions: bundle.regions, nodes: bundle.nodes, npcs: bundle.npcs, skills: bundle.skills, items: bundle.items, dialogues: bundle.dialogues,
    sectsById, regionsById, regionByNodeId, nodesById, npcsById, skillsById, activeMovesById, itemsById, dialoguesById, flyAnchorsById,
    rumorTextById: extractRumorTextMap(bundle), rumorGuidesById: new Map<string, RumorGuideDef>(Object.entries(bundle.rumor_guides ?? {})),
    ...(bundle.jianghu_social ? { jianghuSocial: bundle.jianghu_social } : {}),
    ...(bundle.combat_banter ? { combatBanter: bundle.combat_banter } : {}),
    socialAdj, banterRulesByStage, socialHubsByNode: new Map<string, SocialHubDef>(Object.entries(bundle.jianghu_social?.hubs ?? {})),
    getNode: (id: string) => nodesById.get(id), getRegionForNode: (id: string) => regionByNodeId.get(id),
    getNpc: (id: string) => npcsById.get(id), getSkill: (id: string) => skillsById.get(id),
    getBasicSkillForSlot: (slot: EquipSkillSlot, wt?: WeaponType | null) =>
      slot === 'weapon' ? (wt ? basicSkillsByKey.get(`weapon:${wt}`) : undefined) : basicSkillsByKey.get(slot),
    getActiveMove: (id: string) => activeMovesById.get(id), getItem: (id: string) => itemsById.get(id),
    getDialogue: (id: string) => dialoguesById.get(id), getSectMeta: (id: string) => sectsById.get(id),
    getRealmTitle: (i: number) => realmTitles[Math.max(0, Math.min(Math.trunc(i), realmTitles.length - 1))] ?? '不堪一击',
  });
}
