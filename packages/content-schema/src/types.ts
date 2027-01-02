export const CONTENT_SCHEMA_VERSION = 1 as const;

export type Direction =
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'northeast'
  | 'northwest'
  | 'southeast'
  | 'southwest'
  | 'up'
  | 'down'
  | 'enter'
  | 'out';

export type GenderCode = 0 | 1 | 2;
export type GenderId = 'male' | 'female' | 'unknown';

export type NpcAlignment = 'righteous' | 'neutral' | 'evil';
export type NpcRoleTag = 'teacher' | 'merchant' | 'quest' | 'villager' | 'hostile';
export type NpcAiProfile = 'basic' | 'master' | 'boss';
export type NpcBountyBoardTrack = 'righteous' | 'evil';

export type CombatStatusKind =
  | 'atk'
  | 'pdef'
  | 'hit'
  | 'eva'
  | 'str'
  | 'agi'
  | 'phantom_dodge'
  | 'disarm'
  | 'poison';

export type InternalInjuryMode = 'normal' | 'guaranteed' | 'enhanced' | 'none';

export type InnateStatKey = 'str' | 'agi' | 'int' | 'bon';

export type StatKey =
  | 'hp'
  | 'maxhp'
  | 'full_hp'
  | 'fp'
  | 'maxfp'
  | 'full_fp'
  | 'mp'
  | 'maxmp'
  | 'full_mp'
  | 'food'
  | 'max_food'
  | 'water'
  | 'max_water'
  | 'exp'
  | 'pot'
  | 'gold'
  | 'morals'
  | 'age'
  | 'str'
  | 'agi'
  | 'int'
  | 'bon'
  | 'base_str'
  | 'base_agi'
  | 'base_int'
  | 'base_bon'
  | 'face'
  | 'luck'
  | 'atk'
  | 'pdef'
  | 'hit'
  | 'eva'
  | 'realm_index';

export type StatRatioKey =
  | 'hp_to_maxhp'
  | 'maxhp_to_full_hp'
  | 'fp_to_maxfp'
  | 'mp_to_maxmp'
  | 'food_ratio'
  | 'water_ratio';

export type MutableResourceKey =
  | 'hp'
  | 'maxhp'
  | 'fp'
  | 'maxfp'
  | 'mp'
  | 'maxmp'
  | 'food'
  | 'water'
  | 'exp'
  | 'pot'
  | 'gold'
  | 'morals'
  | 'luck';

export type MaxStatRefKey =
  | 'maxhp'
  | 'full_hp'
  | 'maxfp'
  | 'full_fp'
  | 'maxmp'
  | 'full_mp'
  | 'max_food'
  | 'max_water';

export type ComparisonOp = '==' | '!=' | '>=' | '<=' | '>' | '<';

export type EquipSkillSlot = 'unarmed' | 'weapon' | 'dodge' | 'force' | 'parry' | 'magic';
export type SkillSlotCategory = EquipSkillSlot | 'knowledge';

export type WeaponType = 'sword' | 'blade' | 'staff' | 'whip';

export type EquipmentSlot =
  | 'weapon'
  | 'clothes'
  | 'vest'
  | 'accessory'
  | 'shoes'
  | 'belt'
  | 'cloak'
  | 'rod';

export type ItemType =
  | 'food'
  | 'drink'
  | 'medicine'
  | 'weapon'
  | 'armor'
  | 'manual'
  | 'key_item'
  | 'misc';

export type DamageCategory = 'generic' | 'slash' | 'pierce' | 'blunt' | 'internal' | 'claw';

export type MagicElement = 'thunder' | 'fire' | 'ice';

export type PaceMode = 'fast' | 'classic';
export type CombatFreeActionMode = 'balanced' | 'classic_free';
export type NpcCombatEntryMode = 'dual' | 'single';
export type BriefMode = 'first_full_revisit_brief' | 'always_full';

// ============================================================================
// Declarative Condition AST (Zero eval)
// ============================================================================

export type ConditionExpr =
  | { all: ConditionExpr[] }
  | { any: ConditionExpr[] }
  | { not: ConditionExpr }
  | { type: 'stat'; key: StatKey; op: ComparisonOp; value: number }
  | { type: 'stat_ratio'; key: StatRatioKey; op: ComparisonOp; value: number }
  | { type: 'skill'; skill_id: string; op: ComparisonOp; value: number }
  | { type: 'has_item'; item_id: string; count?: number }
  | { type: 'has_key_item'; item_id: string }
  | { type: 'flag'; key: string; value?: boolean }
  | { type: 'var'; key: string; op: ComparisonOp; value: number | string }
  | { type: 'sect'; op: '==' | '!='; value: string }
  | { type: 'teacher'; op: '==' | '!='; value: string }
  | { type: 'gender'; op: '==' | '!='; value: GenderId }
  | { type: 'npc_killed'; npc_id: string; value?: boolean }
  | { type: 'has_rumor'; rumor_id: string; status?: 'active' | 'resolved' }
  | { type: 'npc_defeated'; npc_id: string; min_count?: number }
  | { type: 'cooldown_ready'; key: string };

// ============================================================================
// Declarative Effect AST
// ============================================================================

export type EffectExpr =
  | { type: 'narrative'; text: string }
  | { type: 'add_stat'; key: MutableResourceKey; delta: number }
  | {
      type: 'set_stat';
      key: 'hp' | 'maxhp' | 'fp' | 'mp' | 'food' | 'water';
      value?: number;
      value_ref?: MaxStatRefKey;
    }
  | { type: 'heal_pct'; target: 'hp' | 'maxhp'; pct_of_full_hp: number }
  | { type: 'give_item'; item_id: string; count?: number }
  | { type: 'remove_item'; item_id: string; count?: number }
  | { type: 'set_flag'; key: string; value: boolean }
  | { type: 'add_var'; key: string; delta: number }
  | { type: 'set_var'; key: string; value: number | string }
  | { type: 'learn_skill'; skill_id: string; level?: number }
  | { type: 'add_rumor'; rumor_id: string; text: string }
  | { type: 'resolve_rumor'; rumor_id: string }
  | { type: 'random_branch'; branches: Array<{ weight: number; effects: EffectExpr[] }> }
  | { type: 'mark_cooldown'; key: string; duration_sec: number }
  | { type: 'advance_time'; duration_sec: number }
  | { type: 'start_combat'; npc_id: string; mode: 'spar' | 'duel' }
  | { type: 'teleport'; target_node_id: string }
  | { type: 'rest_inn'; duration_sec: number }
  | { type: 'join_sect'; sect_id: string; teacher_id?: string | null }
  | {
      type: 'clear_combat_status';
      status?: CombatStatusKind | 'all_negative';
      statuses?: CombatStatusKind[];
    }
  | { type: 'trigger_ending'; ending_id: string; title?: string; summary?: string };

// ============================================================================
// Clean-Room Naming Table & Sect Affinity Metadata (D-R2-04 / E-R2-03 / PM-R1-02)
// ============================================================================

export interface InnateAffinityRule {
  stat: InnateStatKey;
  op: ComparisonOp;
  value: number;
}

export interface SectMetaDef {
  id: string;
  name: string;
  full_title: string;
  headquarters: string;
  style_summary: string;
  gender_lock: GenderId | null;
  allow_marriage: boolean;
  hard_innate_gate: boolean;
  affinity_rules: InnateAffinityRule[];
  affinity_hint: string;
  gate_warning_hint?: string;
}

export interface NamingTownMeta {
  id: string;
  name: string;
  summary: string;
}

export interface NamingConfig {
  world_title: string;
  starter_town: NamingTownMeta;
  unaffiliated_sect_id: string;
  unaffiliated_title: string;
  free_practitioner_sect_id: string;
  sects: SectMetaDef[];
}

// ============================================================================
// 50-Tier Realms & Pure-Text Combat Prose Config (content/core/realms.yaml)
// ============================================================================

export interface RealmTierDef {
  index: number;
  title: string;
  min_score: number;
  tier_group: number;
}

export interface InjuryLevelDef {
  min_pct: number;
  max_pct: number;
  external_desc: string;
  internal_desc: string;
}

export interface DamageTierWordDef {
  min_damage: number;
  max_damage: number | null;
  word: string;
  prose: string;
}

export interface AppearanceConfig {
  youth_desc: string;
  tiers: string[];
}

export interface RealmsConfig {
  realms: RealmTierDef[];
  force_levels: string[];
  injury_levels: InjuryLevelDef[];
  hit_body_parts: string[];
  damage_words: Record<DamageCategory, DamageTierWordDef[]>;
  dodge_prose: string[];
  parry_prose: string[];
  appearance: AppearanceConfig;
}

// ============================================================================
// Balance & Discrete Clock Config (content/core/balance.yaml)
// ============================================================================

export interface StarterItemGrantDef {
  item_id: string;
  count: number;
  auto_equip?: boolean;
}

export interface CharacterBalanceConfig {
  innate_stat_min: number;
  innate_stat_max: number;
  innate_stat_sum: number;
  acquired_stat_cap: number;
  luck_cap: number;
  initial_age: number;
  adult_appearance_age: number;
  hp_growth_cap_age: number;
  energy_growth_cap_age: number;
  initial_morals: number;
  righteous_morals_threshold: number;
  initial_hp: number;
  initial_pot: number;
  initial_gold: number;
  initial_food: number;
  initial_water: number;
  max_inventory_slots: number;
  max_stack_size: number;
  max_learned_skills: number;
  max_skill_level: number;
  max_energy_cap: number;
  starter_node_id: string;
  respawn_node_id: string;
  starter_items: StarterItemGrantDef[];
}

export interface CombatBalanceConfig {
  kf_power_divisor: number;
  exp_power_zero_attr_divisor: number;
  exp_power_nonzero_attr_divisor: number;
  weapon_fp_divisor: number;
  unarmed_internal_injury_prob: number;
  stun_defense_divisor: number;
  escape_base_factor: number;
  escape_fail_increment: number;
  max_rounds_draw: number;
  default_free_action_mode: CombatFreeActionMode;
  default_combat_entry_mode: NpcCombatEntryMode;
}

export interface CultivationBalanceConfig {
  exp_gate_divisor: number;
  practice_maxfp_per_eff_lv: number;
  meditate_breakthrough_multiplier: number;
  heal_min_force_lv: number;
  heal_min_maxfp: number;
  heal_min_fp: number;
  heal_fp_cost: number;
  heal_min_maxhp_ratio: number;
  min_hunger_interrupt_ratio: number;
  min_thirst_interrupt_ratio: number;
}

export interface ClockBalanceConfig {
  walk_step_sec: number;
  digest_interval_sec: number;
  post_combat_sec: number;
  cultivation_hunger_interval_sec: number;
  cultivation_level_sec: number;
  meditate_10cap_sec: number;
  meditate_fill_only_sec: number;
  game_day_sec: number;
  shichen_sec: number;
  age_year_sec_classic: number;
  age_year_sec_fast: number;
  real_age_year_sec?: number;
  offline_cap_sec: number;
  offline_freezes_survival: boolean;
  offline_advances_age: boolean;
}

export type TuitionMode = 'per_tick' | 'per_level';

export interface LiteracyTuitionTierDef {
  max_level: number;
  gold_cost: number;
}

export interface EconomyBalanceConfig {
  pawn_sell_rate: number;
  tuition_mode?: TuitionMode;
  literacy_tuition_tiers: LiteracyTuitionTierDef[];
}

export interface BalanceOverridesDef {
  character?: {
    starter_node_id?: string;
    respawn_node_id?: string;
    max_learned_skills?: number;
    luck_cap?: number;
  };
  clock?: {
    real_age_year_sec?: number;
    offline_advances_age?: boolean;
  };
  economy?: {
    tuition_mode?: TuitionMode;
    literacy_tuition_tiers?: LiteracyTuitionTierDef[];
  };
}

export interface PacePresetDef {
  work_multiplier: number;
  stone_multiplier: number;
  cooldown_scale: number;
  age_year_sec: number;
}

export interface DisplayBalanceConfig {
  brief_mode_default: BriefMode;
}

export interface BalanceConfig {
  character: CharacterBalanceConfig;
  combat: CombatBalanceConfig;
  cultivation: CultivationBalanceConfig;
  clock: ClockBalanceConfig;
  economy: EconomyBalanceConfig;
  pace_presets: {
    default_pace: PaceMode;
    fast: PacePresetDef;
    classic: PacePresetDef;
  };
  display: DisplayBalanceConfig;
}

// ============================================================================
// Pure-Text Map Nodes, Fullwidth ASCII Layout & Inline Inspectables
// ============================================================================

export interface AsciiLayoutCellDef {
  node_id: string;
  col: number;
  row: number;
  label: string;
  always_visible?: boolean;
}

export interface AsciiLayoutEdgeDef {
  from: string;
  to: string;
}

export interface AsciiLayoutDef {
  max_cols: number;
  legend: string;
  cells: AsciiLayoutCellDef[];
  edges: AsciiLayoutEdgeDef[];
}

export interface FlyAnchorDef {
  anchor_id: string;
  label: string;
  min_dodge_efflv: number;
  fp_cost: number;
}

export interface InlineInspectableDef {
  keyword: string;
  action_id: string;
  once?: boolean;
  visibility_condition?: ConditionExpr | null;
  enable_condition?: ConditionExpr | null;
  already_inspected_text?: string;
  effects: EffectExpr[];
}

export interface NodeExitDef {
  dir: Direction;
  target: string;
  label: string;
  one_way?: boolean;
  visibility_condition?: ConditionExpr | null;
  enable_condition?: ConditionExpr | null;
}

export type NodeRestSpot = 'inn' | 'bed';

export interface NodeDef {
  id: string;
  name: string;
  region_id?: string;
  outdoor: boolean;
  safe_zone?: boolean;
  rest_spot?: NodeRestSpot;
  fly_anchor?: FlyAnchorDef | null;
  desc: string;
  brief_desc?: string;
  inline_inspectables: InlineInspectableDef[];
  exits: NodeExitDef[];
  npcs: string[];
}

export interface RegionMapDef {
  region_id: string;
  region_name: string;
  ascii_layout?: AsciiLayoutDef;
  nodes: NodeDef[];
}

// ============================================================================
// NPCs (Clean-Room Original + Signed kill_morals_delta)
// ============================================================================

export interface TeachableSkillDef {
  skill_id: string;
  max_level: number;
  condition?: ConditionExpr | null;
}

export interface NpcDropDef {
  item_id: string;
  chance: number;
  min: number;
  max: number;
}

export interface NpcEquippedSkillsDef {
  unarmed?: string | null;
  weapon?: string | null;
  dodge?: string | null;
  force?: string | null;
  parry?: string | null;
  magic?: string | null;
}

export interface NpcCombatStatsDef {
  age?: number;
  str: number;
  agi: number;
  int: number;
  bon: number;
  hp: number;
  maxhp: number;
  full_hp: number;
  fp: number;
  maxfp: number;
  fp_plus: number;
  mp?: number;
  maxmp?: number;
  mp_plus?: number;
  exp: number;
  atk: number;
  pdef: number;
  hit: number;
  eva: number;
  equipped_weapon_id?: string | null;
  skill_levels: Record<string, number>;
  equipped_skills: NpcEquippedSkillsDef;
  gold_drop?: number;
  exp_reward?: number;
  pot_reward?: number;
}

export type NpcShopMode = 'buy' | 'pawn' | 'both';

export interface NpcShopStockEntryDef {
  item_id: string;
  price?: number;
}

export interface NpcShopDef {
  mode: NpcShopMode;
  stock?: NpcShopStockEntryDef[];
}

export interface NpcDef {
  id: string;
  name: string;
  title?: string;
  gender: GenderId;
  role_tag?: NpcRoleTag;
  sect_id?: string | null;
  alignment: NpcAlignment;
  kill_morals_delta: number;
  look_desc: string;
  killable: boolean;
  can_spar?: boolean;
  is_boss?: boolean;
  ai_profile?: NpcAiProfile;
  bounty_board?: NpcBountyBoardTrack;
  forge_smith?: boolean;
  forge_condition?: ConditionExpr | null;
  spawn_condition?: ConditionExpr | null;
  dialogue_root?: string | null;
  shop?: NpcShopDef;
  teachable_skills: TeachableSkillDef[];
  drops: NpcDropDef[];
  combat_stats: NpcCombatStatsDef;
}

// ============================================================================
// Skills & Active Martial / Magic Moves
// ============================================================================

export interface SkillCombatModifiersDef {
  kf_ap: number;
  kf_dp: number;
  kf_pp: number;
  kf_damage: number;
  kf_force: number;
}

export interface SkillPracticeConstraintsDef {
  allow_practice: boolean;
  require_no_internal_injury: boolean;
  require_maxfp_ratio: number;
}

export interface SkillPassiveStatBonusDef {
  stat: 'str' | 'agi' | 'bon' | 'int' | 'face';
  divisor: number;
}

export interface SkillHpCapBonusDef {
  min_level: number;
  min_age: number;
  divisor: number;
}

export interface SkillPassiveLifestealDef {
  min_level?: number;
  level_divisor: number;
  max_ratio: number;
  require_equipped?: boolean;
}

export interface ActiveStatusEffectDef {
  target: 'self' | 'enemy';
  kind: CombatStatusKind;
  delta?: number;
  duration_rounds: number;
  chance?: number;
}

export interface BonusHitsWhenDef {
  condition: ConditionExpr;
  bonus_hits: number;
}

export interface SkillActiveMoveDef {
  id: string;
  name: string;
  desc: string;
  kind: 'martial' | 'magic';
  consumes_turn: boolean;
  unlock_level: number;
  fp_cost: number;
  mp_cost: number;
  cooldown_rounds: number;
  hits: number;
  bonus_hits_when?: BonusHitsWhenDef | null;
  hit_bonus: number;
  damage_multiplier: number;
  flat_damage_bonus: number;
  ignore_pdef_pct?: number;
  internal_injury_mode?: InternalInjuryMode;
  fp_drain?: number;
  self_hp_cost_pct?: number;
  lifesteal_pct?: number;
  status_effects?: ActiveStatusEffectDef[];
  self_stun_rounds: number;
  target_stun_rounds?: number;
  m_hit?: number;
  m_damage?: number;
  rebound_enabled?: boolean;
  element?: MagicElement | null;
  cast_prose: string;
}

export interface SkillDef {
  id: string;
  name: string;
  desc: string;
  slot_category: SkillSlotCategory;
  weapon_type: WeaponType | null;
  damage_category?: DamageCategory;
  is_basic: boolean;
  required_basic: string | null;
  parry_requires_matching_attack: boolean;
  passive_stat_bonus?: SkillPassiveStatBonusDef | null;
  hp_cap_bonus?: SkillHpCapBonusDef | null;
  passive_lifesteal?: SkillPassiveLifestealDef | null;
  tuition_profile?: 'literacy' | null;
  idle_rate_bonus?: number;
  combat_modifiers: SkillCombatModifiersDef;
  practice_constraints: SkillPracticeConstraintsDef;
  attack_prose?: string[];
  dodge_prose?: string[];
  parry_prose?: string[];
  actives: SkillActiveMoveDef[];
}

// ============================================================================
// Items & Equipment
// ============================================================================

export interface ItemEquipStatsDef {
  atk?: number;
  pdef?: number;
  hit?: number;
  eva?: number;
  str?: number;
  agi?: number;
  int?: number;
  bon?: number;
  face?: number;
}

export interface ItemManualSkillDef {
  skill_id: string;
  max_level: number;
  min_literacy?: number;
  condition?: ConditionExpr | null;
}

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  type: ItemType;
  key_item: boolean;
  stackable: boolean;
  price: number;
  droppable: boolean;
  sellable: boolean;
  burnable: boolean;
  dedup_key?: string | null;
  usable_in_combat: boolean;
  usable_out_of_combat: boolean;
  consumable: boolean;
  equip_slot?: EquipmentSlot | null;
  weapon_type?: WeaponType | null;
  damage_category?: DamageCategory;
  equip_stats?: ItemEquipStatsDef;
  use_effects?: EffectExpr[];
  manual_skills?: ItemManualSkillDef[];
}

// ============================================================================
// Cross-Pack Metadata & Append-Only Patches (pack.yaml / patches.yaml)
// ============================================================================

export interface PackManifestDef {
  pack_id: string;
  name: string;
  version?: string;
  depends_on?: string[];
  description?: string;
}

export interface NodePatchDef {
  node_id: string;
  add_exits?: NodeExitDef[];
  add_npcs?: string[];
  add_inline_inspectables?: InlineInspectableDef[];
}

export interface DialoguePatchDef {
  dialogue_id: string;
  append_choices?: Record<string, DialogueChoiceDef[]>;
  add_nodes?: Record<string, DialogueNodeDef>;
}

export interface NpcPatchDef {
  npc_id: string;
  set_bounty_board?: NpcBountyBoardTrack;
  set_forge_smith?: boolean;
  set_forge_condition?: ConditionExpr | null;
  add_drops?: NpcDropDef[];
  add_shop_stock?: NpcShopStockEntryDef[];
  add_teachable_skills?: TeachableSkillDef[];
}

export interface SkillPatchDef {
  skill_id: string;
  desc?: string;
  add_actives?: SkillActiveMoveDef[];
}

export interface CombatProseBankDef {
  /** 5 档我攻相对烈度标签 [0..4] */
  rl: [string, string, string, string, string];
  /** 5 档敌攻相对烈度标签 [0..4] */
  rls: [string, string, string, string, string];
  /** 同档微动 3 池：[0]=light, [1]=mid, [2]=heavy */
  st: [string[], string[], string[]];
  /** 伤势跨档跃迁（仅允许键 '0'..'10'，未配置档位直取 realms.yaml external_desc） */
  ts: Record<string, string>;
  /** 招架余震 4 池：[0]=light, [1]=light_armed, [2]=heavy, [3]=heavy_armed */
  p: [string[], string[], string[], string[]];
  /** 闪避 2 池：[0]=self, [1]=enemy */
  d: [string[], string[]];
  /** 多段收束 5 池（14~19 字）：[0]=all_hit, [1]=most_hit, [2]=mixed, [3]=all_parry, [4]=all_dodge */
  m: [string[], string[], string[], string[], string[]];
  /** 6 大无状态拐点：[0]=upper_hand, [1]=enemy_critical, [2]=self_critical, [3]=rally_breath, [4]=counter_surge, [5]=break_stance */
  pv: [string[], string[], string[], string[], string[], string[]];
  /** 杂项与印章短语：[0]=internal_hit[], [1]=poison_tick[], [2]=inhale_steady[], [3]=lifesteal, [4]=guiyuan, [5]=handu, [6]=fp_drain, [7]=self_burn */
  fx: [string[], string[], string[], string, string, string, string, string];
  /** 6 档写实内力意境词 [气海枯竭, 丹田将空, 真气不济, 真气半耗, 真气尚足, 真气充盈] */
  ft: [string, string, string, string, string, string];
  /** 7 阶写实气血词 [0..6] + 击倒态 [7]（已落败） */
  hp?: [string, string, string, string, string, string, string, string];
  /** 3 阶写实内伤词 [0..2] + 战斗我方撞顶词 [3]（吸气已满） */
  in?: [string, string, string, string];
  /** 2 条吸气分流尾句：[0]=内力见底部分吸气, [1]=外伤已平内伤撞顶 */
  ih?: [string, string];
  /** 37 门非基础战斗/轻/内功流派特长精校表（skill_id -> 特长词，0 硬编码进 JS） */
  ss?: Record<string, string>;
  /** 12 枚全活高频战斗态势签 [短词, 白话释义, 样式色标]（索引 0..11 对应态势码 1..12） */
  pt?: Array<[string, string, 'p' | 'a' | 'd']>;
}

export interface WorldCopyBundle {
  ed: string[];
  es: string[];
  fp: string[];
  ui: string[];
  m: string[];
  x?: string[];
}

export interface BountyArchetypeDef {
  id: string;
  track: NpcBountyBoardTrack;
  name: string;
  title: string;
  gender: GenderId;
  min_tier: number;
  weapon_type: WeaponType | null;
  atk_skill: string;
  unarmed_skill: string;
  dodge_skill: string;
  force_skill: string;
}

export interface BountyPoolDef {
  weapons: Record<WeaponType, [string, string, string, string]>;
  archetypes: BountyArchetypeDef[];
}

export interface RumorGuideStepDef {
  when?: ConditionExpr | null;
  node_id: string;
  npc_id?: string | null;
  hint: string;
}

export interface RumorGuideDef {
  title: string;
  steps: RumorGuideStepDef[];
}

// ============================================================================
// v1.2.0 Jianghu Social Graph & Combat Banter Banks (Zero-Colon IDs, Optional)
// ============================================================================

export type SocialCircle = 'A' | 'B' | 'C' | 'D';
export type NpcSeniority = 'S0' | 'S1' | 'S2' | 'S3' | 'S4';
export type NpcTemperament = 'arrogant' | 'proud_polite' | 'cautious' | 'civilian';
export type BanterVoiceId =
  | 'v_grandmaster'
  | 'v_frost_blade'
  | 'v_bold_hero'
  | 'v_zen_monk'
  | 'v_heroine_swift'
  | 'v_jianghu_ranger'
  | 'v_scholar_gentle'
  | 'v_artisan_steady'
  | 'v_market_shrewd'
  | 'v_shadow_assassin'
  | 'v_venom_sinister'
  | 'v_fierce_bandit'
  | 'v_beast';
export type AddrTone =
  | 'formal'
  | 'senior'
  | 'taoist'
  | 'monk'
  | 'peer'
  | 'rough'
  | 'sinister'
  | 'mentor'
  | 'awe'
  | 'none';
export type NonEmptyAddrTone = Exclude<AddrTone, 'none'>;
export type BanterStage =
  | 'os'
  | 'od'
  | 'ma'
  | 'ms_shock'
  | 'mh'
  | 'mc'
  | 'mp'
  | 'mr'
  | 'ms'
  | 'esw'
  | 'esl'
  | 'esf'
  | 'edp'
  | 'edw'
  | 'eds'
  | 'edk'
  | 'edm'
  | 'edf'
  | 'edrw';
export type SocialChannel = 'room_ambient' | 'talk_open' | 'look_suffix';
export type BanterRelTag =
  | 'R0_BEAST'
  | 'R1_BOUNTY_RIGHTEOUS'
  | 'R1_BOUNTY_EVIL'
  | 'R2_ESCORT_BANDIT'
  | 'R3_GUIXU_FINALE'
  | 'R4_ACTIVE_TEACHER_GRAD'
  | 'R4_ACTIVE_TEACHER'
  | 'R5_FORMER_MASTER'
  | 'R6_SAME_SECT_SENIOR'
  | 'R6_SAME_SECT_PEER'
  | 'R7_TOWN_MENTOR'
  | 'R8_MORALS_CLASH'
  | 'R9_CIVILIAN_DUEL'
  | 'R9_GUEST';
export type PerceptKind =
  | 'beast_instinct'
  | 'know_disciple'
  | 'recognize_victor'
  | 'civilian_alarm'
  | 'see_through_ageless'
  | 'sense_unfathomable'
  | 'accurate_gauge'
  | 'sense_unease'
  | 'underestimate_youth'
  | 'underestimate_elder'
  | 'underestimate_plain';
export type LeapKind =
  | 'none'
  | 'LEAP_REALM_TOP'
  | 'LEAP_ROLE_FLIP'
  | 'LEAP_REALM_BAND'
  | 'LEAP_CUSTOM_WEAPON'
  | 'LEAP_CROSS_SECT';
export type BanterGapTier = 'crush' | 'strong_p' | 'peer' | 'strong_e' | 'overwhelm';
export type BanterAgeTier = 'youth' | 'adult' | 'elder' | 'ageless';
export type BanterMoralsTier = 'hero' | 'good' | 'grey' | 'evil';
export type BanterGenderTag = 'm' | 'f' | 'u';
export type SocialRelEventKind = 'ally_defeated' | 'ally_killed' | 'rival_beaten' | 'master_beaten';
export type SocialTieKind = 'E5_LORE_TIE' | 'E6_ALIAS_OF';
export type SocialAcquaintance = 'face_known' | 'name_heard' | 'stranger';
export type SocialStance = 'reverent' | 'warm' | 'respectful' | 'cautious' | 'hostile' | 'fearful';
export type ReplaceOpeningLineMode = 'first' | 'mysterious_stale';
export type SettlementKey =
  | 'init_sp'
  | 'init_se'
  | 'init_dp'
  | 'init_de'
  | 'sw'
  | 'sl'
  | 'sf'
  | 'dr'
  | 'dw'
  | 'ds'
  | 'dm'
  | 'df'
  | 'drw';

export type ScalarOrArray<T> = T | T[];

export interface SocialNodeDef {
  circle: SocialCircle;
  seniority: NpcSeniority;
  tp: NpcTemperament;
  it: 0 | 1 | 2 | 3;
  voice: BanterVoiceId;
  tone?: AddrTone;
  self?: string;
  ref_title?: string;
  gossip_ties?: string[];
}

export interface SocialTieDef {
  id: string;
  kind: SocialTieKind;
  a: string;
  b: string;
  bi?: boolean;
  note?: string;
}

export interface SocialDeedDef {
  bit: number;
  id: string;
  scope: string[];
  min_it: 1 | 2 | 3;
  pri: number;
}

export interface SocialHubDef {
  sp: string;
  speakers: string[];
  tags?: string[];
}

export interface SocialLineWhenDef {
  npc?: ScalarOrArray<string>;
  node?: ScalarOrArray<string>;
  deed?: ScalarOrArray<string>;
  stance?: ScalarOrArray<SocialStance>;
  acquaintance?: ScalarOrArray<SocialAcquaintance>;
  percept?: ScalarOrArray<PerceptKind>;
  rel?: ScalarOrArray<BanterRelTag>;
  relEvent?: ScalarOrArray<SocialRelEventKind>;
  voice?: ScalarOrArray<BanterVoiceId>;
  morals?: ScalarOrArray<BanterMoralsTier>;
  age?: ScalarOrArray<BanterAgeTier>;
  gender?: ScalarOrArray<BanterGenderTag>;
  alias?: boolean;
  fresh?: boolean;
  flag?: ScalarOrArray<string>;
  ending?: ScalarOrArray<string>;
}

export interface SocialLineRuleDef {
  id: string;
  channel: SocialChannel;
  when?: SocialLineWhenDef;
  pri?: number;
  tone?: AddrTone;
  self?: string;
  replace_opening?: ReplaceOpeningLineMode;
  lines: string[];
}

export interface SocialMinorEchoDef {
  id: string;
  flags: string[];
  npcs: string[];
  channel: 'talk_open' | 'room_ambient';
  lines: string[];
}

export interface JianghuSocialShardDef {
  nodes?: Record<string, SocialNodeDef>;
  ties?: SocialTieDef[];
  deeds?: SocialDeedDef[];
  hubs?: Record<string, SocialHubDef>;
  social_lines?: SocialLineRuleDef[];
  minor_echoes?: SocialMinorEchoDef[];
}

export interface JianghuSocialBankDef {
  nodes: Record<string, SocialNodeDef>;
  ties: SocialTieDef[];
  deeds: SocialDeedDef[];
  hubs: Record<string, SocialHubDef>;
  social_lines: SocialLineRuleDef[];
  minor_echoes?: SocialMinorEchoDef[];
}

export interface BanterMetaDef {
  voice: BanterVoiceId;
  seniority: NpcSeniority;
  tp: NpcTemperament;
  self?: string;
  tone?: AddrTone;
  gossip_ties?: string[];
  narration?: boolean;
}

export type AddrTableRowDef = Record<BanterGenderTag, Record<BanterAgeTier, string>>;
export type AddrTableDef = Record<NonEmptyAddrTone, AddrTableRowDef>;
export type BanterSlotPoolDef = string[] | { m: string; l: string[] };

export interface BanterVoiceDef {
  tone: AddrTone;
  self?: string;
  narration?: boolean;
  poses?: Record<string, string[]>;
  slots: Partial<Record<BanterStage, BanterSlotPoolDef>>;
}

export interface BanterWhenDef {
  npc?: ScalarOrArray<string>;
  relEvent?: ScalarOrArray<SocialRelEventKind>;
  rel?: ScalarOrArray<BanterRelTag>;
  leap?: ScalarOrArray<LeapKind>;
  percept?: ScalarOrArray<PerceptKind>;
  shocked?: ScalarOrArray<0 | 1>;
  gap?: ScalarOrArray<BanterGapTier>;
  deed?: ScalarOrArray<string>;
  age?: ScalarOrArray<BanterAgeTier>;
  morals?: ScalarOrArray<BanterMoralsTier>;
  voice?: ScalarOrArray<BanterVoiceId>;
  rematch?: ScalarOrArray<0 | 1 | 2>;
  unarmed?: boolean;
  gender?: ScalarOrArray<BanterGenderTag>;
  mode?: ScalarOrArray<'spar' | 'duel'>;
}

export interface BanterRuleDef {
  id: string;
  stages: BanterStage[];
  when: BanterWhenDef;
  pri?: number;
  tone?: AddrTone;
  self?: string;
  m?: string;
  narration?: boolean;
  lines: string[];
}

export interface CombatBanterShardDef {
  meta?: Record<string, BanterMetaDef>;
  addr_table?: Partial<AddrTableDef>;
  settlements?: Partial<Record<SettlementKey, string[]>>;
  voices?: Partial<Record<BanterVoiceId, BanterVoiceDef>>;
  overrides?: Record<string, Partial<Record<BanterStage, BanterSlotPoolDef>>>;
  rules?: BanterRuleDef[];
}

export interface CombatBanterBankDef {
  meta: Record<string, BanterMetaDef>;
  addr_table: AddrTableDef;
  settlements: Record<SettlementKey, string[]>;
  voices: Record<BanterVoiceId, BanterVoiceDef>;
  overrides: Record<string, Partial<Record<BanterStage, BanterSlotPoolDef>>>;
  rules: BanterRuleDef[];
}

export interface SocialAdjEdge {
  readonly targetId: string;
  readonly kind: SocialTieKind;
}

export interface PackPatchesDef {
  node_patches?: NodePatchDef[];
  dialogue_patches?: DialoguePatchDef[];
  npc_patches?: NpcPatchDef[];
  skill_patches?: SkillPatchDef[];
  ui_guide?: string;
  combat_prose?: CombatProseBankDef;
  world_copy?: WorldCopyBundle;
  bounty_pool?: BountyPoolDef;
  rumor_guides?: Record<string, RumorGuideDef>;
  jianghu_social?: JianghuSocialBankDef;
  combat_banter?: CombatBanterBankDef;
}

// ============================================================================
// Dialogues (Multi-line + Dual visibility_condition / enable_condition)
// ============================================================================

export interface DialogueLineDef {
  speaker_name?: string;
  text: string;
  condition?: ConditionExpr | null;
}

export interface DialogueChoiceDef {
  id: string;
  label: string;
  next_node?: string | null;
  end?: boolean;
  visibility_condition?: ConditionExpr | null;
  enable_condition?: ConditionExpr | null;
  requires_confirm?: boolean;
  confirm_warning?: string;
  confirm_label?: string;
  cancel_label?: string;
  effects?: EffectExpr[];
}

export interface DialogueNodeDef {
  lines: DialogueLineDef[];
  choices: DialogueChoiceDef[];
}

export interface DialogueDef {
  id: string;
  speaker: string;
  entry_node?: string;
  nodes: Record<string, DialogueNodeDef>;
}

// ============================================================================
// Compiled Content Bundle & Read-Only Content Registry
// ============================================================================

export interface ContentBundle {
  schema_version: number;
  bundle_id: string;
  content_hash: string;
  pack_ids: string[];
  naming: NamingConfig;
  realms: RealmsConfig;
  balance: BalanceConfig;
  regions: RegionMapDef[];
  nodes: NodeDef[];
  npcs: NpcDef[];
  skills: SkillDef[];
  items: ItemDef[];
  dialogues: DialogueDef[];
  ui_guide?: string;
  combat_prose?: CombatProseBankDef;
  world_copy?: WorldCopyBundle;
  bounty_pool?: BountyPoolDef;
  rumor_guides?: Record<string, RumorGuideDef>;
  jianghu_social?: JianghuSocialBankDef;
  combat_banter?: CombatBanterBankDef;
}

export type ContentValidationIssueCode =
  | 'L1_FORBIDDEN_GRAPHIC_FIELD'
  | 'L1_UNSUPPORTED_SCHEMA_VERSION'
  | 'L1_SCHEMA_INVALID'
  | 'L1_PROSE_TEMPLATE_INVALID'
  | 'L1_DUPLICATE_ID'
  | 'L1_ASCII_LAYOUT_INVALID'
  | 'L1_GATE_M1_VIOLATION'
  | 'L1_GATE_M2_VIOLATION'
  | 'L1_GATE_M3_VIOLATION'
  | 'L2A_DANGLING_REF'
  | 'L2A_SLOT_MISMATCH'
  | 'L2A_RUMOR_TEXT_CONFLICT'
  | 'L2A_GRAPH_UNREACHABLE'
  | 'L2A_GRAPH_TRAP_NODE'
  | 'L2A_DIALOGUE_NO_EXIT'
  | 'L2A_TEACHER_SOFTLOCK'
  | 'E_R2_03_KEYWORD_MISSING'
  | 'E_R2_03_KEYWORD_OVERLAP'
  | 'E_R2_03_KEYWORD_SPACING';

export interface ContentValidationIssue {
  level: 'error' | 'warning';
  code: ContentValidationIssueCode;
  path: string;
  message: string;
}

export interface ContentValidationResult {
  ok: boolean;
  issues: ContentValidationIssue[];
  warnings?: ContentValidationIssue[];
  bundle?: ContentBundle;
}

export interface ActiveMoveLookupEntry {
  readonly skill: SkillDef;
  readonly move: SkillActiveMoveDef;
}

export interface FlyAnchorLookupEntry {
  readonly nodeId: string;
  readonly anchor: FlyAnchorDef;
}

export interface ContentRegistry {
  readonly schemaVersion: number;
  readonly bundleId: string;
  readonly contentHash: string;
  readonly packIds: readonly string[];
  readonly bundle: ContentBundle;

  readonly naming: NamingConfig;
  readonly sectsMeta: readonly SectMetaDef[];
  readonly realms: RealmsConfig;
  readonly realmTitles: readonly string[];
  readonly balance: BalanceConfig;

  readonly regions: readonly RegionMapDef[];
  readonly nodes: readonly NodeDef[];
  readonly npcs: readonly NpcDef[];
  readonly skills: readonly SkillDef[];
  readonly items: readonly ItemDef[];
  readonly dialogues: readonly DialogueDef[];

  readonly sectsById: ReadonlyMap<string, SectMetaDef>;
  readonly regionsById: ReadonlyMap<string, RegionMapDef>;
  readonly regionByNodeId: ReadonlyMap<string, RegionMapDef>;
  readonly nodesById: ReadonlyMap<string, NodeDef>;
  readonly npcsById: ReadonlyMap<string, NpcDef>;
  readonly skillsById: ReadonlyMap<string, SkillDef>;
  readonly activeMovesById: ReadonlyMap<string, ActiveMoveLookupEntry>;
  readonly itemsById: ReadonlyMap<string, ItemDef>;
  readonly dialoguesById: ReadonlyMap<string, DialogueDef>;
  readonly flyAnchorsById: ReadonlyMap<string, FlyAnchorLookupEntry>;
  readonly rumorTextById: ReadonlyMap<string, string>;
  readonly rumorGuidesById: ReadonlyMap<string, RumorGuideDef>;
  readonly jianghuSocial?: JianghuSocialBankDef;
  readonly combatBanter?: CombatBanterBankDef;
  readonly socialAdj: ReadonlyMap<string, readonly SocialAdjEdge[]>;
  readonly banterRulesByStage: ReadonlyMap<BanterStage, readonly BanterRuleDef[]>;
  readonly socialHubsByNode: ReadonlyMap<string, SocialHubDef>;

  getNode(id: string): NodeDef | undefined;
  getRegionForNode(nodeId: string): RegionMapDef | undefined;
  getNpc(id: string): NpcDef | undefined;
  getSkill(id: string): SkillDef | undefined;
  getBasicSkillForSlot(
    slot: EquipSkillSlot,
    weaponType?: WeaponType | null,
  ): SkillDef | undefined;
  getActiveMove(moveId: string): ActiveMoveLookupEntry | undefined;
  getItem(id: string): ItemDef | undefined;
  getDialogue(id: string): DialogueDef | undefined;
  getSectMeta(sectId: string): SectMetaDef | undefined;
  getRealmTitle(realmIndex: number): string;
}
