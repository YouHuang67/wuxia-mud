import { z } from 'zod';
import {
  CONTENT_SCHEMA_VERSION,
  type AsciiLayoutDef,
  type ConditionExpr,
  type ContentBundle,
  type ContentValidationIssue,
  type ContentValidationResult,
  type EffectExpr,
  type ItemDef,
  type NodeDef,
  type SkillDef,
} from './types.js';

const NonEmptyIdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_]+$/, 'ID must contain only lowercase ASCII letters, digits, and underscores');

const NonEmptyTextSchema = z.string().min(1);

export const ALLOWED_PROSE_PLACEHOLDERS = [
  'attacker',
  'target',
  'part',
  'weapon',
  'move',
] as const;

const ALLOWED_PROSE_PLACEHOLDER_SET = new Set<string>(ALLOWED_PROSE_PLACEHOLDERS);

export function validateProseTemplatePlaceholders(template: string): string | null {
  for (let i = 0; i < template.length; i += 1) {
    const ch = template[i];
    if (ch === '{') {
      const closeIdx = template.indexOf('}', i + 1);
      const nextOpenIdx = template.indexOf('{', i + 1);
      if (closeIdx === -1 || (nextOpenIdx !== -1 && nextOpenIdx < closeIdx)) {
        return `Unclosed "{" in prose template "${template}"`;
      }
      const token = template.slice(i + 1, closeIdx);
      if (!ALLOWED_PROSE_PLACEHOLDER_SET.has(token)) {
        const allowedList = ALLOWED_PROSE_PLACEHOLDERS.map((p) => `{${p}}`).join(', ');
        return `Invalid prose placeholder "{${token}}" in "${template}" (allowed: ${allowedList})`;
      }
      i = closeIdx;
    } else if (ch === '}') {
      return `Unmatched "}" in prose template "${template}"`;
    }
  }
  return null;
}

export const ProseTemplateStringSchema = NonEmptyTextSchema.superRefine((text, ctx) => {
  const err = validateProseTemplatePlaceholders(text);
  if (err) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: err,
    });
  }
});

export const DirectionSchema = z.enum([
  'north',
  'south',
  'east',
  'west',
  'northeast',
  'northwest',
  'southeast',
  'southwest',
  'up',
  'down',
  'enter',
  'out',
]);

export const GenderIdSchema = z.enum(['male', 'female', 'unknown']);
export const NpcAlignmentSchema = z.enum(['righteous', 'neutral', 'evil']);
export const NpcRoleTagSchema = z.enum(['teacher', 'merchant', 'quest', 'villager', 'hostile']);
export const InnateStatKeySchema = z.enum(['str', 'agi', 'int', 'bon']);

export const StatKeySchema = z.enum([
  'hp',
  'maxhp',
  'full_hp',
  'fp',
  'maxfp',
  'full_fp',
  'mp',
  'maxmp',
  'full_mp',
  'food',
  'max_food',
  'water',
  'max_water',
  'exp',
  'pot',
  'gold',
  'morals',
  'age',
  'str',
  'agi',
  'int',
  'bon',
  'base_str',
  'base_agi',
  'base_int',
  'base_bon',
  'face',
  'luck',
  'atk',
  'pdef',
  'hit',
  'eva',
  'realm_index',
]);

export const StatRatioKeySchema = z.enum([
  'hp_to_maxhp',
  'maxhp_to_full_hp',
  'fp_to_maxfp',
  'mp_to_maxmp',
  'food_ratio',
  'water_ratio',
]);

export const MutableResourceKeySchema = z.enum([
  'hp',
  'maxhp',
  'fp',
  'maxfp',
  'mp',
  'maxmp',
  'food',
  'water',
  'exp',
  'pot',
  'gold',
  'morals',
  'luck',
]);

export const MaxStatRefKeySchema = z.enum([
  'maxhp',
  'full_hp',
  'maxfp',
  'full_fp',
  'maxmp',
  'full_mp',
  'max_food',
  'max_water',
]);

export const ComparisonOpSchema = z.enum(['==', '!=', '>=', '<=', '>', '<']);

export const EquipSkillSlotSchema = z.enum([
  'unarmed',
  'weapon',
  'dodge',
  'force',
  'parry',
  'magic',
]);

export const SkillSlotCategorySchema = z.enum([
  'unarmed',
  'weapon',
  'dodge',
  'force',
  'parry',
  'magic',
  'knowledge',
]);

export const WeaponTypeSchema = z.enum(['sword', 'blade', 'staff', 'whip']);

export const EquipmentSlotSchema = z.enum([
  'weapon',
  'clothes',
  'vest',
  'accessory',
  'shoes',
  'belt',
  'cloak',
  'rod',
]);

export const ItemTypeSchema = z.enum([
  'food',
  'drink',
  'medicine',
  'weapon',
  'armor',
  'manual',
  'key_item',
  'misc',
]);

export const DamageCategorySchema = z.enum([
  'generic',
  'slash',
  'pierce',
  'blunt',
  'internal',
  'claw',
]);

export const MagicElementSchema = z.enum(['thunder', 'fire', 'ice']);

export const ConditionExprSchema: z.ZodType<ConditionExpr> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(ConditionExprSchema).min(1) }).strict(),
    z.object({ any: z.array(ConditionExprSchema).min(1) }).strict(),
    z.object({ not: ConditionExprSchema }).strict(),
    z
      .object({
        type: z.literal('stat'),
        key: StatKeySchema,
        op: ComparisonOpSchema,
        value: z.number().finite(),
      })
      .strict(),
    z
      .object({
        type: z.literal('stat_ratio'),
        key: StatRatioKeySchema,
        op: ComparisonOpSchema,
        value: z.number().min(0).max(2),
      })
      .strict(),
    z
      .object({
        type: z.literal('skill'),
        skill_id: NonEmptyIdSchema,
        op: ComparisonOpSchema,
        value: z.number().int().min(0).max(255),
      })
      .strict(),
    z
      .object({
        type: z.literal('has_item'),
        item_id: NonEmptyIdSchema,
        count: z.number().int().min(1).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('has_key_item'),
        item_id: NonEmptyIdSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('flag'),
        key: NonEmptyIdSchema,
        value: z.boolean().optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('var'),
        key: NonEmptyIdSchema,
        op: ComparisonOpSchema,
        value: z.union([z.number().finite(), z.string()]),
      })
      .strict(),
    z
      .object({
        type: z.literal('sect'),
        op: z.enum(['==', '!=']),
        value: NonEmptyIdSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('gender'),
        op: z.enum(['==', '!=']),
        value: GenderIdSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('npc_killed'),
        npc_id: NonEmptyIdSchema,
        value: z.boolean().optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('has_rumor'),
        rumor_id: NonEmptyIdSchema,
        status: z.enum(['active', 'resolved']).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('npc_defeated'),
        npc_id: NonEmptyIdSchema,
        min_count: z.number().int().min(1).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('cooldown_ready'),
        key: NonEmptyIdSchema,
      })
      .strict(),
  ]),
);

export const EffectExprSchema: z.ZodType<EffectExpr> = z.lazy(() =>
  z.union([
    z.object({ type: z.literal('narrative'), text: NonEmptyTextSchema }).strict(),
    z
      .object({
        type: z.literal('add_stat'),
        key: MutableResourceKeySchema,
        delta: z.number().int(),
      })
      .strict(),
    z
      .object({
        type: z.literal('set_stat'),
        key: z.enum(['hp', 'maxhp', 'fp', 'mp', 'food', 'water']),
        value: z.number().int().min(0).optional(),
        value_ref: MaxStatRefKeySchema.optional(),
      })
      .strict()
      .refine((v) => v.value !== undefined || v.value_ref !== undefined, {
        message: 'set_stat requires either value or value_ref',
      }),
    z
      .object({
        type: z.literal('heal_pct'),
        target: z.enum(['hp', 'maxhp']),
        pct_of_full_hp: z.number().gt(0).lte(1),
      })
      .strict(),
    z
      .object({
        type: z.literal('give_item'),
        item_id: NonEmptyIdSchema,
        count: z.number().int().min(1).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('remove_item'),
        item_id: NonEmptyIdSchema,
        count: z.number().int().min(1).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('set_flag'),
        key: NonEmptyIdSchema,
        value: z.boolean(),
      })
      .strict(),
    z
      .object({
        type: z.literal('add_var'),
        key: NonEmptyIdSchema,
        delta: z.number().finite(),
      })
      .strict(),
    z
      .object({
        type: z.literal('set_var'),
        key: NonEmptyIdSchema,
        value: z.union([z.number().finite(), z.string()]),
      })
      .strict(),
    z
      .object({
        type: z.literal('learn_skill'),
        skill_id: NonEmptyIdSchema,
        level: z.number().int().min(1).max(255).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('add_rumor'),
        rumor_id: NonEmptyIdSchema,
        text: NonEmptyTextSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('resolve_rumor'),
        rumor_id: NonEmptyIdSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('random_branch'),
        branches: z
          .array(
            z
              .object({
                weight: z.number().positive().finite(),
                effects: z.array(EffectExprSchema).min(1),
              })
              .strict(),
          )
          .min(1),
      })
      .strict(),
    z
      .object({
        type: z.literal('mark_cooldown'),
        key: NonEmptyIdSchema,
        duration_sec: z.number().int().min(1),
      })
      .strict(),
    z
      .object({
        type: z.literal('advance_time'),
        duration_sec: z.number().int().min(0),
      })
      .strict(),
    z
      .object({
        type: z.literal('start_combat'),
        npc_id: NonEmptyIdSchema,
        mode: z.enum(['spar', 'duel']),
      })
      .strict(),
    z
      .object({
        type: z.literal('teleport'),
        target_node_id: NonEmptyIdSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('rest_inn'),
        duration_sec: z.number().int().min(0),
      })
      .strict(),
  ]),
);

export const InnateAffinityRuleSchema = z
  .object({
    stat: InnateStatKeySchema,
    op: ComparisonOpSchema,
    value: z.number().int().min(10).max(30),
  })
  .strict();

export const SectMetaDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    full_title: NonEmptyTextSchema,
    headquarters: NonEmptyTextSchema,
    style_summary: NonEmptyTextSchema,
    gender_lock: GenderIdSchema.nullable(),
    allow_marriage: z.boolean(),
    hard_innate_gate: z.boolean(),
    affinity_rules: z.array(InnateAffinityRuleSchema),
    affinity_hint: NonEmptyTextSchema,
    gate_warning_hint: NonEmptyTextSchema.optional(),
  })
  .strict();

export const NamingConfigSchema = z
  .object({
    world_title: NonEmptyTextSchema,
    starter_town: z
      .object({
        id: NonEmptyIdSchema,
        name: NonEmptyTextSchema,
        summary: NonEmptyTextSchema,
      })
      .strict(),
    unaffiliated_sect_id: NonEmptyIdSchema,
    unaffiliated_title: NonEmptyTextSchema,
    free_practitioner_sect_id: NonEmptyIdSchema,
    sects: z.array(SectMetaDefSchema).min(1),
  })
  .strict();

export const RealmTierDefSchema = z
  .object({
    index: z.number().int().min(0).max(49),
    title: NonEmptyTextSchema,
    min_score: z.number().int().min(0),
    tier_group: z.number().int().min(1).max(8),
  })
  .strict();

export const InjuryLevelDefSchema = z
  .object({
    min_pct: z.number().int().min(0).max(100),
    max_pct: z.number().int().min(0).max(100),
    external_desc: NonEmptyTextSchema,
    internal_desc: NonEmptyTextSchema,
  })
  .strict();

export const DamageTierWordDefSchema = z
  .object({
    min_damage: z.number().int().min(0),
    max_damage: z.number().int().min(0).nullable(),
    word: NonEmptyTextSchema,
    prose: ProseTemplateStringSchema,
  })
  .strict();

export const RealmsConfigSchema = z
  .object({
    realms: z
      .array(RealmTierDefSchema)
      .length(50)
      .superRefine((items, ctx) => {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item && item.index !== i) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Realm entry at position ${i} must have index=${i}, got ${item.index}`,
              path: [i, 'index'],
            });
          }
        }
      }),
    force_levels: z.array(NonEmptyTextSchema).length(6),
    injury_levels: z.array(InjuryLevelDefSchema).length(11),
    hit_body_parts: z.array(NonEmptyTextSchema).length(16),
    damage_words: z
      .object({
        generic: z.array(DamageTierWordDefSchema).length(8),
        slash: z.array(DamageTierWordDefSchema).length(8),
        pierce: z.array(DamageTierWordDefSchema).length(8),
        blunt: z.array(DamageTierWordDefSchema).length(8),
        internal: z.array(DamageTierWordDefSchema).length(8),
        claw: z.array(DamageTierWordDefSchema).length(8),
      })
      .strict(),
    dodge_prose: z.array(ProseTemplateStringSchema).min(1),
    parry_prose: z.array(ProseTemplateStringSchema).min(1),
    appearance: z
      .object({
        youth_desc: NonEmptyTextSchema,
        tiers: z.array(NonEmptyTextSchema).length(8),
      })
      .strict(),
  })
  .strict();

export const BalanceConfigSchema = z
  .object({
    character: z
      .object({
        innate_stat_min: z.number().int().min(1),
        innate_stat_max: z.number().int().min(1),
        innate_stat_sum: z.number().int().min(4),
        acquired_stat_cap: z.number().int().min(1),
        luck_cap: z.number().int().min(1),
        initial_age: z.number().int().min(1),
        adult_appearance_age: z.number().int().min(1),
        hp_growth_cap_age: z.number().int().min(1),
        energy_growth_cap_age: z.number().int().min(1),
        initial_morals: z.number().int().min(0),
        righteous_morals_threshold: z.number().int().min(0),
        initial_hp: z.number().int().min(1),
        initial_pot: z.number().int().min(0),
        initial_gold: z.number().int().min(0),
        initial_food: z.number().int().min(0),
        initial_water: z.number().int().min(0),
        max_inventory_slots: z.number().int().min(1),
        max_stack_size: z.number().int().min(1),
        max_learned_skills: z.number().int().min(1),
        max_skill_level: z.number().int().min(1),
        max_energy_cap: z.number().int().min(1),
        starter_node_id: NonEmptyIdSchema,
        respawn_node_id: NonEmptyIdSchema,
        starter_items: z.array(
          z
            .object({
              item_id: NonEmptyIdSchema,
              count: z.number().int().min(1),
              auto_equip: z.boolean().optional(),
            })
            .strict(),
        ),
      })
      .strict(),
    combat: z
      .object({
        kf_power_divisor: z.number().int().min(1),
        exp_power_zero_attr_divisor: z.number().int().min(1),
        exp_power_nonzero_attr_divisor: z.number().int().min(1),
        weapon_fp_divisor: z.number().int().min(1),
        unarmed_internal_injury_prob: z.number().min(0).max(1),
        stun_defense_divisor: z.number().int().min(1),
        escape_base_factor: z.number().int().min(1),
        escape_fail_increment: z.number().int().min(0),
        max_rounds_draw: z.number().int().min(1),
        default_free_action_mode: z.enum(['balanced', 'classic_free']),
        default_combat_entry_mode: z.enum(['dual', 'single']),
      })
      .strict(),
    cultivation: z
      .object({
        exp_gate_divisor: z.number().int().min(1),
        practice_maxfp_per_eff_lv: z.number().int().min(1),
        meditate_breakthrough_multiplier: z.number().int().min(1),
        heal_min_force_lv: z.number().int().min(0),
        heal_min_maxfp: z.number().int().min(0),
        heal_min_fp: z.number().int().min(0),
        heal_fp_cost: z.number().int().min(1),
        heal_min_maxhp_ratio: z.number().gt(0).lte(1),
        min_hunger_interrupt_ratio: z.number().min(0).max(1),
        min_thirst_interrupt_ratio: z.number().min(0).max(1),
      })
      .strict(),
    clock: z
      .object({
        walk_step_sec: z.number().int().min(1),
        digest_interval_sec: z.number().int().min(1),
        post_combat_sec: z.number().int().min(0),
        cultivation_hunger_interval_sec: z.number().int().min(1),
        cultivation_level_sec: z.number().int().min(1),
        meditate_10cap_sec: z.number().int().min(1),
        meditate_fill_only_sec: z.number().int().min(1),
        game_day_sec: z.number().int().min(1),
        shichen_sec: z.number().int().min(1),
        age_year_sec_classic: z.number().int().min(1),
        age_year_sec_fast: z.number().int().min(1),
        real_age_year_sec: z.number().int().min(1).default(6048),
        offline_cap_sec: z.number().int().min(0),
        offline_freezes_survival: z.boolean(),
        offline_advances_age: z.boolean(),
      })
      .strict(),
    economy: z
      .object({
        pawn_sell_rate: z.number().gt(0).lt(1),
        tuition_mode: z.enum(['per_tick', 'per_level']).default('per_tick'),
        literacy_tuition_tiers: z
          .array(
            z
              .object({
                max_level: z.number().int().min(1),
                gold_cost: z.number().int().min(0),
              })
              .strict(),
          )
          .min(1),
      })
      .strict(),
    pace_presets: z
      .object({
        default_pace: z.enum(['fast', 'classic']),
        fast: z
          .object({
            work_multiplier: z.number().positive(),
            stone_multiplier: z.number().positive(),
            cooldown_scale: z.number().positive(),
            age_year_sec: z.number().int().min(1),
          })
          .strict(),
        classic: z
          .object({
            work_multiplier: z.number().positive(),
            stone_multiplier: z.number().positive(),
            cooldown_scale: z.number().positive(),
            age_year_sec: z.number().int().min(1),
          })
          .strict(),
      })
      .strict(),
    display: z
      .object({
        brief_mode_default: z.enum(['first_full_revisit_brief', 'always_full']),
      })
      .strict(),
  })
  .strict();

export const AsciiLayoutCellDefSchema = z
  .object({
    node_id: NonEmptyIdSchema,
    col: z.number().int().min(0).max(13),
    row: z.number().int().min(0).max(64),
    label: NonEmptyTextSchema,
    always_visible: z.boolean().optional(),
  })
  .strict();

export const AsciiLayoutEdgeDefSchema = z
  .object({
    from: NonEmptyIdSchema,
    to: NonEmptyIdSchema,
  })
  .strict();

export const AsciiLayoutDefSchema = z
  .object({
    max_cols: z.number().int().min(1).max(14),
    legend: NonEmptyTextSchema,
    cells: z.array(AsciiLayoutCellDefSchema).min(1),
    edges: z.array(AsciiLayoutEdgeDefSchema),
  })
  .strict();

export const FlyAnchorDefSchema = z
  .object({
    anchor_id: NonEmptyIdSchema,
    label: NonEmptyTextSchema,
    min_dodge_efflv: z.number().int().min(0),
    fp_cost: z.number().int().min(0),
  })
  .strict();

export const InlineInspectableDefSchema = z
  .object({
    keyword: NonEmptyTextSchema,
    action_id: NonEmptyIdSchema,
    once: z.boolean().optional(),
    visibility_condition: ConditionExprSchema.nullable().optional(),
    enable_condition: ConditionExprSchema.nullable().optional(),
    already_inspected_text: NonEmptyTextSchema.optional(),
    effects: z.array(EffectExprSchema).min(1),
  })
  .strict();

export const NodeExitDefSchema = z
  .object({
    dir: DirectionSchema,
    target: NonEmptyIdSchema,
    label: NonEmptyTextSchema,
    one_way: z.boolean().optional(),
    visibility_condition: ConditionExprSchema.nullable().optional(),
    enable_condition: ConditionExprSchema.nullable().optional(),
  })
  .strict();

export const NodeRestSpotSchema = z.enum(['inn', 'bed']);

export const NodeDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    region_id: NonEmptyIdSchema.optional(),
    outdoor: z.boolean(),
    safe_zone: z.boolean().optional(),
    rest_spot: NodeRestSpotSchema.optional(),
    fly_anchor: FlyAnchorDefSchema.nullable().optional(),
    desc: NonEmptyTextSchema,
    brief_desc: NonEmptyTextSchema.optional(),
    inline_inspectables: z.array(InlineInspectableDefSchema),
    exits: z.array(NodeExitDefSchema),
    npcs: z.array(NonEmptyIdSchema),
  })
  .strict();

export const RegionMapDefSchema = z
  .object({
    region_id: NonEmptyIdSchema,
    region_name: NonEmptyTextSchema,
    ascii_layout: AsciiLayoutDefSchema.optional(),
    nodes: z.array(NodeDefSchema).min(1),
  })
  .strict();

export const NpcShopModeSchema = z.enum(['buy', 'pawn', 'both']);

export const NpcShopStockEntryDefSchema = z
  .object({
    item_id: NonEmptyIdSchema,
    price: z.number().int().min(1).optional(),
  })
  .strict();

export const NpcShopDefSchema = z
  .object({
    mode: NpcShopModeSchema,
    stock: z.array(NpcShopStockEntryDefSchema).optional(),
  })
  .strict();

export const NpcDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    title: NonEmptyTextSchema.optional(),
    gender: GenderIdSchema,
    role_tag: NpcRoleTagSchema.optional(),
    sect_id: NonEmptyIdSchema.nullable().optional(),
    alignment: NpcAlignmentSchema,
    kill_morals_delta: z.number().int().min(-128).max(128),
    look_desc: NonEmptyTextSchema,
    killable: z.boolean(),
    can_spar: z.boolean().optional(),
    is_boss: z.boolean().optional(),
    spawn_condition: ConditionExprSchema.nullable().optional(),
    dialogue_root: NonEmptyIdSchema.nullable().optional(),
    shop: NpcShopDefSchema.optional(),
    teachable_skills: z.array(
      z
        .object({
          skill_id: NonEmptyIdSchema,
          max_level: z.number().int().min(1).max(255),
          condition: ConditionExprSchema.nullable().optional(),
        })
        .strict(),
    ),
    drops: z.array(
      z
        .object({
          item_id: NonEmptyIdSchema,
          chance: z.number().gt(0).lte(1),
          min: z.number().int().min(1),
          max: z.number().int().min(1),
        })
        .strict()
        .refine((d) => d.max >= d.min, { message: 'drop max must be >= min' }),
    ),
    combat_stats: z
      .object({
        age: z.number().int().min(1).optional(),
        str: z.number().int().min(1).max(255),
        agi: z.number().int().min(1).max(255),
        int: z.number().int().min(1).max(255),
        bon: z.number().int().min(1).max(255),
        hp: z.number().int().min(1),
        maxhp: z.number().int().min(1),
        full_hp: z.number().int().min(1),
        fp: z.number().int().min(0).max(65535),
        maxfp: z.number().int().min(0).max(65535),
        fp_plus: z.number().int().min(0).max(255),
        mp: z.number().int().min(0).max(65535).optional(),
        maxmp: z.number().int().min(0).max(65535).optional(),
        mp_plus: z.number().int().min(0).max(255).optional(),
        exp: z.number().int().min(0),
        atk: z.number().int().min(0).max(255),
        pdef: z.number().int().min(0).max(255),
        hit: z.number().int().min(0).max(255),
        eva: z.number().int().min(0).max(255),
        equipped_weapon_id: NonEmptyIdSchema.nullable().optional(),
        skill_levels: z.record(NonEmptyIdSchema, z.number().int().min(1).max(255)),
        equipped_skills: z
          .object({
            unarmed: NonEmptyIdSchema.nullable().optional(),
            weapon: NonEmptyIdSchema.nullable().optional(),
            dodge: NonEmptyIdSchema.nullable().optional(),
            force: NonEmptyIdSchema.nullable().optional(),
            parry: NonEmptyIdSchema.nullable().optional(),
            magic: NonEmptyIdSchema.nullable().optional(),
          })
          .strict(),
        gold_drop: z.number().int().min(0).optional(),
        exp_reward: z.number().int().min(0).optional(),
        pot_reward: z.number().int().min(0).optional(),
      })
      .strict()
      .refine((s) => s.hp <= s.maxhp && s.maxhp <= s.full_hp, {
        message: 'NPC three-layer HP invariant violated: hp <= maxhp <= full_hp required',
      }),
  })
  .strict();

export const SkillActiveMoveDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    desc: NonEmptyTextSchema,
    kind: z.enum(['martial', 'magic']),
    consumes_turn: z.boolean(),
    unlock_level: z.number().int().min(1).max(255),
    fp_cost: z.number().int().min(0),
    mp_cost: z.number().int().min(0),
    cooldown_rounds: z.number().int().min(0),
    hits: z.number().int().min(1).max(5),
    hit_bonus: z.number().int(),
    damage_multiplier: z.number().gt(0),
    flat_damage_bonus: z.number().int(),
    self_stun_rounds: z.number().int().min(0),
    target_stun_rounds: z.number().int().min(0).optional(),
    m_hit: z.number().int().min(20).max(500).optional(),
    m_damage: z.number().int().min(20).max(200).optional(),
    rebound_enabled: z.boolean().optional(),
    element: MagicElementSchema.nullable().optional(),
    cast_prose: ProseTemplateStringSchema,
  })
  .strict();

export const SkillDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    desc: NonEmptyTextSchema,
    slot_category: SkillSlotCategorySchema,
    weapon_type: WeaponTypeSchema.nullable(),
    damage_category: DamageCategorySchema.optional(),
    is_basic: z.boolean(),
    required_basic: NonEmptyIdSchema.nullable(),
    parry_requires_matching_attack: z.boolean(),
    passive_stat_bonus: z
      .object({
        stat: z.enum(['str', 'agi', 'bon', 'int', 'face']),
        divisor: z.number().int().min(1),
      })
      .strict()
      .nullable()
      .optional(),
    tuition_profile: z.enum(['literacy']).nullable().optional(),
    idle_rate_bonus: z.number().min(0).max(0.5).optional(),
    combat_modifiers: z
      .object({
        kf_ap: z.number().int(),
        kf_dp: z.number().int(),
        kf_pp: z.number().int(),
        kf_damage: z.number().int(),
        kf_force: z.number().int(),
      })
      .strict(),
    practice_constraints: z
      .object({
        allow_practice: z.boolean(),
        require_no_internal_injury: z.boolean(),
        require_maxfp_ratio: z.number().int().min(0),
      })
      .strict(),
    attack_prose: z.array(ProseTemplateStringSchema).optional(),
    dodge_prose: z.array(ProseTemplateStringSchema).optional(),
    parry_prose: z.array(ProseTemplateStringSchema).optional(),
    actives: z.array(SkillActiveMoveDefSchema),
  })
  .strict()
  .refine(
    (s) => (s.slot_category === 'weapon' ? s.weapon_type !== null : s.weapon_type === null),
    {
      message: 'weapon_type must be non-null iff slot_category === "weapon"',
    },
  )
  .refine(
    (s) => s.idle_rate_bonus === undefined || (s.slot_category === 'force' && !s.is_basic),
    {
      message: 'idle_rate_bonus is only allowed on non-basic force skills',
    },
  );

export const ItemDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    desc: NonEmptyTextSchema,
    type: ItemTypeSchema,
    key_item: z.boolean(),
    stackable: z.boolean(),
    price: z.number().int().min(0),
    droppable: z.boolean(),
    sellable: z.boolean(),
    burnable: z.boolean(),
    dedup_key: NonEmptyIdSchema.nullable().optional(),
    usable_in_combat: z.boolean(),
    usable_out_of_combat: z.boolean(),
    consumable: z.boolean(),
    equip_slot: EquipmentSlotSchema.nullable().optional(),
    weapon_type: WeaponTypeSchema.nullable().optional(),
    damage_category: DamageCategorySchema.optional(),
    equip_stats: z
      .object({
        atk: z.number().int().optional(),
        pdef: z.number().int().optional(),
        hit: z.number().int().optional(),
        eva: z.number().int().optional(),
        str: z.number().int().optional(),
        agi: z.number().int().optional(),
        int: z.number().int().optional(),
        bon: z.number().int().optional(),
        face: z.number().int().optional(),
      })
      .strict()
      .optional(),
    use_effects: z.array(EffectExprSchema).optional(),
  })
  .strict()
  .refine(
    (item) =>
      !item.key_item || (!item.droppable && !item.sellable && !item.burnable),
    {
      message: 'key_item=true items must set droppable=false, sellable=false, burnable=false',
    },
  )
  .refine(
    (item) =>
      item.equip_slot === 'weapon'
        ? item.weapon_type !== null && item.weapon_type !== undefined
        : item.weapon_type === null || item.weapon_type === undefined,
    {
      message: 'weapon_type must be specified iff equip_slot === "weapon"',
    },
  )
  .refine((item) => !item.sellable || item.price >= 2, {
    message: 'sellable=true items must have price >= 2',
  });

export const DialogueLineDefSchema = z
  .object({
    speaker_name: NonEmptyTextSchema.optional(),
    text: NonEmptyTextSchema,
    condition: ConditionExprSchema.nullable().optional(),
  })
  .strict();

export const DialogueChoiceDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    label: NonEmptyTextSchema,
    next_node: NonEmptyIdSchema.nullable().optional(),
    end: z.boolean().optional(),
    visibility_condition: ConditionExprSchema.nullable().optional(),
    enable_condition: ConditionExprSchema.nullable().optional(),
    requires_confirm: z.boolean().optional(),
    confirm_warning: NonEmptyTextSchema.optional(),
    confirm_label: NonEmptyTextSchema.optional(),
    cancel_label: NonEmptyTextSchema.optional(),
    effects: z.array(EffectExprSchema).optional(),
  })
  .strict();

export const DialogueNodeDefSchema = z
  .object({
    lines: z.array(DialogueLineDefSchema).min(1),
    choices: z.array(DialogueChoiceDefSchema).min(1),
  })
  .strict();

export const DialogueDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    speaker: NonEmptyIdSchema,
    entry_node: NonEmptyIdSchema.optional(),
    nodes: z.record(NonEmptyIdSchema, DialogueNodeDefSchema),
  })
  .strict();

export const ContentBundleSchema: z.ZodType<ContentBundle> = z
  .object({
    schema_version: z.number().int().min(1),
    bundle_id: z
      .string()
      .min(1)
      .regex(/^[a-z0-9_-]+$/),
    content_hash: z.string().regex(/^[a-f0-9]{64}$/),
    pack_ids: z.array(NonEmptyIdSchema),
    naming: NamingConfigSchema,
    realms: RealmsConfigSchema,
    balance: BalanceConfigSchema,
    regions: z.array(RegionMapDefSchema),
    nodes: z.array(NodeDefSchema),
    npcs: z.array(NpcDefSchema),
    skills: z.array(SkillDefSchema),
    items: z.array(ItemDefSchema),
    dialogues: z.array(DialogueDefSchema),
  })
  .strict();

// ============================================================================
// Pure L1 + L2a + E-R2-03 + ascii_layout Validators (Zero-Node, Zero-YAML)
// ============================================================================

const FORBIDDEN_GRAPHIC_KEYS = new Set([
  'map_coord',
  'avatar',
  'portrait',
  'sprite',
  'icon',
  'image',
  'image_url',
  'img',
  'svg',
  'bg_image',
  'canvas',
  'tile_id',
  'tileset',
]);

const HANZI_REGEX = /\p{Script=Han}/gu;

export function isPureFullwidthCodePoint(cp: number): boolean {
  return (
    cp === 0x3000 || // Ideographic Fullwidth Space
    (cp >= 0x3001 && cp <= 0x303e) || // CJK Symbols and Punctuation (【 】 「 」 、 。 etc.)
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Unified Ideographs Ext A
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0xfe30 && cp <= 0xfe4f) || // CJK Compatibility Forms
    (cp >= 0xff01 && cp <= 0xff60) || // Fullwidth ASCII Forms (［ ］ － ｜ etc.)
    (cp >= 0xffe0 && cp <= 0xffe6) || // Fullwidth Symbol Variants
    (cp >= 0x20000 && cp <= 0x2fa1f) // CJK Unified Ideographs Ext B-F & Supplement
  );
}

export function findFirstNonFullwidthChar(text: string): { char: string; codePointHex: string } | null {
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || !isPureFullwidthCodePoint(cp)) {
      const hex = cp !== undefined ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : 'UNKNOWN';
      return { char: ch, codePointHex: hex };
    }
  }
  return null;
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}

export function countHanzi(text: string): number {
  return text.match(HANZI_REGEX)?.length ?? 0;
}

export function scanForbiddenGraphicFields(
  value: unknown,
  currentPath: string,
  issues: ContentValidationIssue[],
): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanForbiddenGraphicFields(value[i], `${currentPath}[${i}]`, issues);
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const childPath = currentPath ? `${currentPath}.${key}` : key;
    if (FORBIDDEN_GRAPHIC_KEYS.has(key)) {
      issues.push({
        level: 'error',
        code: 'L1_FORBIDDEN_GRAPHIC_FIELD',
        path: childPath,
        message: `Forbidden graphic/coordinate field "${key}" is prohibited in zero-graphics pure-text content`,
      });
    }
    scanForbiddenGraphicFields(child, childPath, issues);
  }
}

export function validateAsciiLayout(
  layout: AsciiLayoutDef,
  basePath: string,
  knownNodeIds: ReadonlySet<string>,
  issues: ContentValidationIssue[],
): void {
  if (layout.max_cols < 1 || layout.max_cols > 14) {
    issues.push({
      level: 'error',
      code: 'L1_ASCII_LAYOUT_INVALID',
      path: `${basePath}.max_cols`,
      message: `ascii_layout.max_cols must be within 1..14 fullwidth cells, got ${layout.max_cols}`,
    });
  }

  const badLegend = findFirstNonFullwidthChar(layout.legend);
  if (badLegend) {
    issues.push({
      level: 'error',
      code: 'L1_ASCII_LAYOUT_INVALID',
      path: `${basePath}.legend`,
      message: `ascii_layout.legend contains non-fullwidth or East Asian ambiguous character "${badLegend.char}" (${badLegend.codePointHex})`,
    });
  }
  const legendCols = codePointLength(layout.legend);
  if (legendCols > 14) {
    issues.push({
      level: 'error',
      code: 'L1_ASCII_LAYOUT_INVALID',
      path: `${basePath}.legend`,
      message: `ascii_layout.legend width (${legendCols}) exceeds 14 fullwidth cells`,
    });
  }

  const cellNodeSet = new Set<string>();
  const rowIntervals = new Map<
    number,
    Array<{ nodeId: string; startCol: number; endColExclusive: number; cellIdx: number }>
  >();

  for (let i = 0; i < layout.cells.length; i += 1) {
    const cell = layout.cells[i];
    if (!cell) continue;
    const cellPath = `${basePath}.cells[${i}]`;

    if (cellNodeSet.has(cell.node_id)) {
      issues.push({
        level: 'error',
        code: 'L1_ASCII_LAYOUT_INVALID',
        path: `${cellPath}.node_id`,
        message: `Duplicate node_id "${cell.node_id}" in ascii_layout.cells`,
      });
    }
    cellNodeSet.add(cell.node_id);

    if (!knownNodeIds.has(cell.node_id)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${cellPath}.node_id`,
        message: `ascii_layout cell references unknown node_id "${cell.node_id}"`,
      });
    }

    const badLabel = findFirstNonFullwidthChar(cell.label);
    if (badLabel) {
      issues.push({
        level: 'error',
        code: 'L1_ASCII_LAYOUT_INVALID',
        path: `${cellPath}.label`,
        message: `ascii_layout cell label "${cell.label}" contains non-fullwidth or ambiguous character "${badLabel.char}" (${badLabel.codePointHex})`,
      });
    }

    const renderedCols = codePointLength(cell.label) + 2; // 【label】 or ［label］
    const endColExclusive = cell.col + renderedCols;
    if (endColExclusive > layout.max_cols || endColExclusive > 14) {
      issues.push({
        level: 'error',
        code: 'L1_ASCII_LAYOUT_INVALID',
        path: cellPath,
        message: `ascii_layout cell "${cell.node_id}" spans cols [${cell.col}..${endColExclusive - 1}] (width=${renderedCols}), exceeding max_cols=${layout.max_cols}`,
      });
    }

    const list = rowIntervals.get(cell.row) ?? [];
    list.push({
      nodeId: cell.node_id,
      startCol: cell.col,
      endColExclusive,
      cellIdx: i,
    });
    rowIntervals.set(cell.row, list);
  }

  for (const [row, intervals] of rowIntervals.entries()) {
    intervals.sort((a, b) => a.startCol - b.startCol);
    for (let i = 1; i < intervals.length; i += 1) {
      const prev = intervals[i - 1];
      const curr = intervals[i];
      if (prev && curr && curr.startCol < prev.endColExclusive) {
        issues.push({
          level: 'error',
          code: 'L1_ASCII_LAYOUT_INVALID',
          path: `${basePath}.cells[${curr.cellIdx}]`,
          message: `ascii_layout row ${row} cells "${prev.nodeId}" [${prev.startCol}..${prev.endColExclusive - 1}] and "${curr.nodeId}" [${curr.startCol}..${curr.endColExclusive - 1}] overlap`,
        });
      }
    }
  }

  for (let i = 0; i < layout.edges.length; i += 1) {
    const edge = layout.edges[i];
    if (!edge) continue;
    const edgePath = `${basePath}.edges[${i}]`;
    if (edge.from === edge.to) {
      issues.push({
        level: 'error',
        code: 'L1_ASCII_LAYOUT_INVALID',
        path: edgePath,
        message: `ascii_layout edge cannot connect node "${edge.from}" to itself`,
      });
    }
    if (!cellNodeSet.has(edge.from)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${edgePath}.from`,
        message: `ascii_layout edge.from "${edge.from}" is not declared in ascii_layout.cells`,
      });
    }
    if (!cellNodeSet.has(edge.to)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${edgePath}.to`,
        message: `ascii_layout edge.to "${edge.to}" is not declared in ascii_layout.cells`,
      });
    }
  }
}

export function validateNodeInlineInspectables(
  node: NodeDef,
  basePath: string,
  issues: ContentValidationIssue[],
): void {
  const seenActionIds = new Set<string>();
  const seenKeywords = new Set<string>();

  for (let i = 0; i < node.inline_inspectables.length; i += 1) {
    const item = node.inline_inspectables[i];
    if (!item) continue;
    const itemPath = `${basePath}.inline_inspectables[${i}]`;

    if (seenActionIds.has(item.action_id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${itemPath}.action_id`,
        message: `Duplicate inline_inspectables action_id "${item.action_id}" in node "${node.id}"`,
      });
    }
    seenActionIds.add(item.action_id);

    if (seenKeywords.has(item.keyword)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${itemPath}.keyword`,
        message: `Duplicate inline_inspectables keyword "${item.keyword}" in node "${node.id}"`,
      });
    }
    seenKeywords.add(item.keyword);

    if (!node.desc.includes(item.keyword)) {
      issues.push({
        level: 'error',
        code: 'E_R2_03_KEYWORD_MISSING',
        path: `${itemPath}.keyword`,
        message: `inline_inspectables keyword "${item.keyword}" does not exist in node "${node.id}" desc`,
      });
    }
  }

  if (node.inline_inspectables.length === 0) {
    return;
  }

  const paragraphs = node.desc.split(/\r?\n/);
  for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
    const paragraph = paragraphs[pIdx];
    if (!paragraph) continue;

    const occurrences: Array<{ start: number; end: number; keyword: string }> = [];
    for (const item of node.inline_inspectables) {
      if (!item.keyword) continue;
      let searchFrom = 0;
      while (searchFrom <= paragraph.length) {
        const foundIdx = paragraph.indexOf(item.keyword, searchFrom);
        if (foundIdx === -1) break;
        occurrences.push({
          start: foundIdx,
          end: foundIdx + item.keyword.length,
          keyword: item.keyword,
        });
        searchFrom = foundIdx + item.keyword.length;
      }
    }

    occurrences.sort((a, b) => a.start - b.start || b.end - a.end);

    for (let i = 1; i < occurrences.length; i += 1) {
      const prev = occurrences[i - 1];
      const curr = occurrences[i];
      if (!prev || !curr) continue;

      if (curr.start < prev.end) {
        issues.push({
          level: 'error',
          code: 'E_R2_03_KEYWORD_OVERLAP',
          path: `${basePath}.desc`,
          message: `Overlapping inline_inspectables keywords "${prev.keyword}" and "${curr.keyword}" in node "${node.id}" paragraph ${pIdx + 1}`,
        });
        continue;
      }

      const between = paragraph.slice(prev.end, curr.start);
      const hanziGap = countHanzi(between);
      if (hanziGap < 4) {
        issues.push({
          level: 'error',
          code: 'E_R2_03_KEYWORD_SPACING',
          path: `${basePath}.desc`,
          message: `Adjacent inline_inspectables keywords "${prev.keyword}" and "${curr.keyword}" in node "${node.id}" paragraph ${pIdx + 1} have only ${hanziGap} Hanzi between them (minimum >= 4 required)`,
        });
      }
    }
  }
}

interface ReferenceSets {
  sects: ReadonlySet<string>;
  nodes: ReadonlySet<string>;
  npcs: ReadonlySet<string>;
  skills: ReadonlySet<string>;
  basicSkills: ReadonlySet<string>;
  items: ReadonlyMap<string, { keyItem: boolean; isWeapon: boolean }>;
  dialogues: ReadonlySet<string>;
}

function validateConditionRefs(
  cond: ConditionExpr | null | undefined,
  basePath: string,
  refs: ReferenceSets,
  issues: ContentValidationIssue[],
): void {
  if (!cond) return;
  if ('all' in cond) {
    cond.all.forEach((c, idx) => validateConditionRefs(c, `${basePath}.all[${idx}]`, refs, issues));
    return;
  }
  if ('any' in cond) {
    cond.any.forEach((c, idx) => validateConditionRefs(c, `${basePath}.any[${idx}]`, refs, issues));
    return;
  }
  if ('not' in cond) {
    validateConditionRefs(cond.not, `${basePath}.not`, refs, issues);
    return;
  }

  switch (cond.type) {
    case 'skill':
      if (!refs.skills.has(cond.skill_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.skill_id`,
          message: `Condition references unknown skill_id "${cond.skill_id}"`,
        });
      }
      break;
    case 'has_item':
      if (!refs.items.has(cond.item_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.item_id`,
          message: `Condition references unknown item_id "${cond.item_id}"`,
        });
      }
      break;
    case 'has_key_item': {
      const itemMeta = refs.items.get(cond.item_id);
      if (!itemMeta) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.item_id`,
          message: `Condition has_key_item references unknown item_id "${cond.item_id}"`,
        });
      } else if (!itemMeta.keyItem) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.item_id`,
          message: `Condition has_key_item references item "${cond.item_id}" which does not have key_item=true`,
        });
      }
      break;
    }
    case 'sect':
      if (!refs.sects.has(cond.value)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.value`,
          message: `Condition references unknown sect "${cond.value}"`,
        });
      }
      break;
    case 'npc_killed':
    case 'npc_defeated':
      if (!refs.npcs.has(cond.npc_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.npc_id`,
          message: `Condition references unknown npc_id "${cond.npc_id}"`,
        });
      }
      break;
    default:
      break;
  }
}

function validateEffectRefs(
  eff: EffectExpr,
  basePath: string,
  refs: ReferenceSets,
  issues: ContentValidationIssue[],
): void {
  switch (eff.type) {
    case 'give_item':
    case 'remove_item':
      if (!refs.items.has(eff.item_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.item_id`,
          message: `Effect "${eff.type}" references unknown item_id "${eff.item_id}"`,
        });
      }
      break;
    case 'learn_skill':
      if (!refs.skills.has(eff.skill_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.skill_id`,
          message: `Effect "learn_skill" references unknown skill_id "${eff.skill_id}"`,
        });
      }
      break;
    case 'start_combat':
      if (!refs.npcs.has(eff.npc_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.npc_id`,
          message: `Effect "start_combat" references unknown npc_id "${eff.npc_id}"`,
        });
      }
      break;
    case 'teleport':
      if (!refs.nodes.has(eff.target_node_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.target_node_id`,
          message: `Effect "teleport" references unknown target_node_id "${eff.target_node_id}"`,
        });
      }
      break;
    case 'random_branch':
      eff.branches.forEach((branch, bIdx) => {
        branch.effects.forEach((subEff, sIdx) =>
          validateEffectRefs(subEff, `${basePath}.branches[${bIdx}].effects[${sIdx}]`, refs, issues),
        );
      });
      break;
    default:
      break;
  }
}

export function validateContentBundle(rawInput: unknown): ContentValidationResult {
  const issues: ContentValidationIssue[] = [];

  // 1. Check forbidden graphic/coordinate fields anywhere in raw tree before parsing
  scanForbiddenGraphicFields(rawInput, '', issues);

  // 2. Check schema_version forward compatibility (io-design.md §3)
  if (
    rawInput !== null &&
    typeof rawInput === 'object' &&
    'schema_version' in rawInput &&
    typeof (rawInput as { schema_version?: unknown }).schema_version === 'number'
  ) {
    const ver = (rawInput as { schema_version: number }).schema_version;
    if (ver > CONTENT_SCHEMA_VERSION) {
      issues.push({
        level: 'error',
        code: 'L1_UNSUPPORTED_SCHEMA_VERSION',
        path: 'schema_version',
        message: `Unsupported newer content schema_version=${ver} (current supported=${CONTENT_SCHEMA_VERSION})`,
      });
      return { ok: false, issues };
    }
  }

  // 3. L1 Zod structural parse
  const parsed = ContentBundleSchema.safeParse(rawInput);
  if (!parsed.success) {
    for (const zIssue of parsed.error.issues) {
      const isProseError =
        zIssue.code === z.ZodIssueCode.custom &&
        (zIssue.message.startsWith('Invalid prose placeholder') ||
          zIssue.message.startsWith('Unclosed "{" in prose template') ||
          zIssue.message.startsWith('Unmatched "}" in prose template'));
      issues.push({
        level: 'error',
        code: isProseError ? 'L1_PROSE_TEMPLATE_INVALID' : 'L1_SCHEMA_INVALID',
        path: zIssue.path.join('.'),
        message: zIssue.message,
      });
    }
    return { ok: false, issues };
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const bundle = parsed.data;

  // 4. L1 Duplicate ID checks across all domains
  const sectSet = new Set<string>([bundle.naming.unaffiliated_sect_id]);
  bundle.naming.sects.forEach((sect, idx) => {
    if (sectSet.has(sect.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `naming.sects[${idx}].id`,
        message: `Duplicate sect id "${sect.id}"`,
      });
    }
    sectSet.add(sect.id);
  });

  if (!sectSet.has(bundle.naming.free_practitioner_sect_id)) {
    issues.push({
      level: 'error',
      code: 'L2A_DANGLING_REF',
      path: 'naming.free_practitioner_sect_id',
      message: `free_practitioner_sect_id "${bundle.naming.free_practitioner_sect_id}" must exist in naming.sects`,
    });
  }

  const regionSet = new Set<string>();
  bundle.regions.forEach((region, idx) => {
    if (regionSet.has(region.region_id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `regions[${idx}].region_id`,
        message: `Duplicate region_id "${region.region_id}"`,
      });
    }
    regionSet.add(region.region_id);
  });

  const nodeSet = new Set<string>();
  const anchorSet = new Set<string>();
  bundle.nodes.forEach((node, idx) => {
    if (nodeSet.has(node.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `nodes[${idx}].id`,
        message: `Duplicate node id "${node.id}"`,
      });
    }
    nodeSet.add(node.id);

    if (node.fly_anchor) {
      if (anchorSet.has(node.fly_anchor.anchor_id)) {
        issues.push({
          level: 'error',
          code: 'L1_DUPLICATE_ID',
          path: `nodes[${idx}].fly_anchor.anchor_id`,
          message: `Duplicate fly_anchor id "${node.fly_anchor.anchor_id}"`,
        });
      }
      anchorSet.add(node.fly_anchor.anchor_id);
    }
  });

  const npcSet = new Set<string>();
  bundle.npcs.forEach((npc, idx) => {
    if (npcSet.has(npc.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `npcs[${idx}].id`,
        message: `Duplicate npc id "${npc.id}"`,
      });
    }
    npcSet.add(npc.id);
  });

  const skillSet = new Set<string>();
  const skillById = new Map<string, SkillDef>();
  const basicSkillSet = new Set<string>();
  const moveSet = new Set<string>();
  bundle.skills.forEach((skill, idx) => {
    if (skillSet.has(skill.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `skills[${idx}].id`,
        message: `Duplicate skill id "${skill.id}"`,
      });
    }
    skillSet.add(skill.id);
    skillById.set(skill.id, skill);
    if (skill.is_basic) {
      basicSkillSet.add(skill.id);
    }
    skill.actives.forEach((move, mIdx) => {
      if (moveSet.has(move.id)) {
        issues.push({
          level: 'error',
          code: 'L1_DUPLICATE_ID',
          path: `skills[${idx}].actives[${mIdx}].id`,
          message: `Duplicate active move id "${move.id}"`,
        });
      }
      moveSet.add(move.id);
    });
  });

  const itemMap = new Map<string, { keyItem: boolean; isWeapon: boolean }>();
  const itemById = new Map<string, ItemDef>();
  bundle.items.forEach((item, idx) => {
    if (itemMap.has(item.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `items[${idx}].id`,
        message: `Duplicate item id "${item.id}"`,
      });
    }
    itemMap.set(item.id, {
      keyItem: item.key_item,
      isWeapon: item.equip_slot === 'weapon',
    });
    itemById.set(item.id, item);
  });

  const dialogueSet = new Set<string>();
  bundle.dialogues.forEach((dlg, idx) => {
    if (dialogueSet.has(dlg.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `dialogues[${idx}].id`,
        message: `Duplicate dialogue id "${dlg.id}"`,
      });
    }
    dialogueSet.add(dlg.id);
  });

  const refs: ReferenceSets = {
    sects: sectSet,
    nodes: nodeSet,
    npcs: npcSet,
    skills: skillSet,
    basicSkills: basicSkillSet,
    items: itemMap,
    dialogues: dialogueSet,
  };

  // 5. L2a Balance references
  if (!nodeSet.has(bundle.balance.character.starter_node_id)) {
    issues.push({
      level: 'error',
      code: 'L2A_DANGLING_REF',
      path: 'balance.character.starter_node_id',
      message: `starter_node_id "${bundle.balance.character.starter_node_id}" does not exist in nodes`,
    });
  }
  if (!nodeSet.has(bundle.balance.character.respawn_node_id)) {
    issues.push({
      level: 'error',
      code: 'L2A_DANGLING_REF',
      path: 'balance.character.respawn_node_id',
      message: `respawn_node_id "${bundle.balance.character.respawn_node_id}" does not exist in nodes`,
    });
  }
  bundle.balance.character.starter_items.forEach((grant, idx) => {
    if (!itemMap.has(grant.item_id)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `balance.character.starter_items[${idx}].item_id`,
        message: `starter_items references unknown item_id "${grant.item_id}"`,
      });
    }
  });

  // 6. Regions & ascii_layout validation
  bundle.regions.forEach((region, rIdx) => {
    const regionNodeIds = new Set<string>();
    region.nodes.forEach((rNode, rnIdx) => {
      if (regionNodeIds.has(rNode.id)) {
        issues.push({
          level: 'error',
          code: 'L1_DUPLICATE_ID',
          path: `regions[${rIdx}].nodes[${rnIdx}].id`,
          message: `Duplicate node id "${rNode.id}" within region "${region.region_id}"`,
        });
      }
      regionNodeIds.add(rNode.id);
      if (!nodeSet.has(rNode.id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `regions[${rIdx}].nodes[${rnIdx}].id`,
          message: `Region "${region.region_id}" contains node "${rNode.id}" missing from top-level bundle.nodes`,
        });
      }
    });
    if (region.ascii_layout) {
      validateAsciiLayout(
        region.ascii_layout,
        `regions[${rIdx}].ascii_layout`,
        regionNodeIds,
        issues,
      );
    }
  });

  // 7. Nodes: L2a + E-R2-03 inline_inspectables
  bundle.nodes.forEach((node, nIdx) => {
    const nodePath = `nodes[${nIdx}]`;
    if (node.region_id && !regionSet.has(node.region_id)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${nodePath}.region_id`,
        message: `Node "${node.id}" references unknown region_id "${node.region_id}"`,
      });
    }

    validateNodeInlineInspectables(node, nodePath, issues);

    node.inline_inspectables.forEach((insp, iIdx) => {
      const inspPath = `${nodePath}.inline_inspectables[${iIdx}]`;
      validateConditionRefs(insp.visibility_condition, `${inspPath}.visibility_condition`, refs, issues);
      validateConditionRefs(insp.enable_condition, `${inspPath}.enable_condition`, refs, issues);
      insp.effects.forEach((eff, eIdx) =>
        validateEffectRefs(eff, `${inspPath}.effects[${eIdx}]`, refs, issues),
      );
    });

    node.exits.forEach((exit, eIdx) => {
      const exitPath = `${nodePath}.exits[${eIdx}]`;
      if (!nodeSet.has(exit.target)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${exitPath}.target`,
          message: `Exit from node "${node.id}" (${exit.dir}) targets unknown node "${exit.target}"`,
        });
      }
      validateConditionRefs(exit.visibility_condition, `${exitPath}.visibility_condition`, refs, issues);
      validateConditionRefs(exit.enable_condition, `${exitPath}.enable_condition`, refs, issues);
    });

    node.npcs.forEach((npcId, npcIdx) => {
      if (!npcSet.has(npcId)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${nodePath}.npcs[${npcIdx}]`,
          message: `Node "${node.id}" references unknown npc "${npcId}"`,
        });
      }
    });
  });

  // 8. NPCs: L2a checks
  bundle.npcs.forEach((npc, idx) => {
    const npcPath = `npcs[${idx}]`;
    if (npc.sect_id && !sectSet.has(npc.sect_id)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${npcPath}.sect_id`,
        message: `NPC "${npc.id}" references unknown sect_id "${npc.sect_id}"`,
      });
    }
    if (npc.dialogue_root && !dialogueSet.has(npc.dialogue_root)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${npcPath}.dialogue_root`,
        message: `NPC "${npc.id}" references unknown dialogue_root "${npc.dialogue_root}"`,
      });
    }
    validateConditionRefs(npc.spawn_condition, `${npcPath}.spawn_condition`, refs, issues);

    npc.teachable_skills.forEach((ts, tIdx) => {
      if (!skillSet.has(ts.skill_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.teachable_skills[${tIdx}].skill_id`,
          message: `NPC "${npc.id}" teachable_skills references unknown skill_id "${ts.skill_id}"`,
        });
      }
      validateConditionRefs(ts.condition, `${npcPath}.teachable_skills[${tIdx}].condition`, refs, issues);
    });

    npc.drops.forEach((drop, dIdx) => {
      if (!itemMap.has(drop.item_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.drops[${dIdx}].item_id`,
          message: `NPC "${npc.id}" drops references unknown item_id "${drop.item_id}"`,
        });
      }
    });

    if (npc.shop) {
      const stock = npc.shop.stock ?? [];
      if ((npc.shop.mode === 'buy' || npc.shop.mode === 'both') && stock.length === 0) {
        issues.push({
          level: 'error',
          code: 'L1_SCHEMA_INVALID',
          path: `${npcPath}.shop.stock`,
          message: `NPC "${npc.id}" shop mode "${npc.shop.mode}" requires non-empty stock`,
        });
      }
      if (npc.shop.mode === 'pawn' && stock.length > 0) {
        issues.push({
          level: 'error',
          code: 'L1_SCHEMA_INVALID',
          path: `${npcPath}.shop.stock`,
          message: `NPC "${npc.id}" shop mode "pawn" must not declare stock entries`,
        });
      }
      const seenStockItems = new Set<string>();
      const pawnRate = bundle.balance.economy.pawn_sell_rate;
      stock.forEach((entry, sIdx) => {
        if (seenStockItems.has(entry.item_id)) {
          issues.push({
            level: 'error',
            code: 'L1_DUPLICATE_ID',
            path: `${npcPath}.shop.stock[${sIdx}].item_id`,
            message: `NPC "${npc.id}" shop.stock contains duplicate item_id "${entry.item_id}"`,
          });
        }
        seenStockItems.add(entry.item_id);
        const stockItem = itemById.get(entry.item_id);
        if (!stockItem) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${npcPath}.shop.stock[${sIdx}].item_id`,
            message: `NPC "${npc.id}" shop.stock references unknown item_id "${entry.item_id}"`,
          });
          return;
        }
        if (stockItem.key_item) {
          issues.push({
            level: 'error',
            code: 'L1_SCHEMA_INVALID',
            path: `${npcPath}.shop.stock[${sIdx}].item_id`,
            message: `NPC "${npc.id}" shop.stock cannot sell key_item "${entry.item_id}"`,
          });
        }
        if (stockItem.sellable) {
          const sellPrice = entry.price ?? stockItem.price;
          const pawnFloor = Math.max(1, Math.floor(stockItem.price * pawnRate));
          if (sellPrice < pawnFloor) {
            issues.push({
              level: 'error',
              code: 'L1_SCHEMA_INVALID',
              path: `${npcPath}.shop.stock[${sIdx}].price`,
              message: `NPC "${npc.id}" shop price (${sellPrice}) for sellable item "${entry.item_id}" is below pawn sell price (${pawnFloor})`,
            });
          }
        }
      });
    }

    const wId = npc.combat_stats.equipped_weapon_id;
    if (wId) {
      const wMeta = itemMap.get(wId);
      if (!wMeta) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.combat_stats.equipped_weapon_id`,
          message: `NPC "${npc.id}" equipped_weapon_id references unknown item "${wId}"`,
        });
      } else if (!wMeta.isWeapon) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.combat_stats.equipped_weapon_id`,
          message: `NPC "${npc.id}" equipped_weapon_id "${wId}" is not a weapon item`,
        });
      }
    }

    for (const skillId of Object.keys(npc.combat_stats.skill_levels)) {
      if (!skillSet.has(skillId)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.combat_stats.skill_levels.${skillId}`,
          message: `NPC "${npc.id}" skill_levels references unknown skill_id "${skillId}"`,
        });
      }
    }

    for (const [slotName, eqSkillId] of Object.entries(npc.combat_stats.equipped_skills)) {
      if (!eqSkillId) continue;
      const eqSkill = skillById.get(eqSkillId);
      if (!eqSkill) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${npcPath}.combat_stats.equipped_skills.${slotName}`,
          message: `NPC "${npc.id}" equipped_skills.${slotName} references unknown skill_id "${eqSkillId}"`,
        });
      } else {
        if (npc.combat_stats.skill_levels[eqSkillId] === undefined) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${npcPath}.combat_stats.equipped_skills.${slotName}`,
            message: `NPC "${npc.id}" equipped_skills.${slotName}="${eqSkillId}" is missing from combat_stats.skill_levels`,
          });
        }
        const isCompatibleSlot =
          slotName === 'parry'
            ? eqSkill.slot_category === 'parry' ||
              eqSkill.slot_category === 'unarmed' ||
              eqSkill.slot_category === 'weapon'
            : eqSkill.slot_category === slotName;
        if (!isCompatibleSlot) {
          issues.push({
            level: 'error',
            code: 'L2A_SLOT_MISMATCH',
            path: `${npcPath}.combat_stats.equipped_skills.${slotName}`,
            message: `NPC "${npc.id}" equipped_skills.${slotName}="${eqSkillId}" has incompatible slot_category="${eqSkill.slot_category}"`,
          });
        }
      }
    }
  });

  // 9. Skills: L2a checks
  bundle.skills.forEach((skill, idx) => {
    const skillPath = `skills[${idx}]`;
    if (skill.required_basic) {
      if (!skillSet.has(skill.required_basic)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${skillPath}.required_basic`,
          message: `Skill "${skill.id}" required_basic references unknown skill "${skill.required_basic}"`,
        });
      } else if (!basicSkillSet.has(skill.required_basic)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${skillPath}.required_basic`,
          message: `Skill "${skill.id}" required_basic "${skill.required_basic}" must have is_basic=true`,
        });
      }
    }
  });

  // 10. Items: L2a checks
  bundle.items.forEach((item, idx) => {
    item.use_effects?.forEach((eff, eIdx) =>
      validateEffectRefs(eff, `items[${idx}].use_effects[${eIdx}]`, refs, issues),
    );
  });

  // 11. Dialogues: L2a checks
  bundle.dialogues.forEach((dlg, idx) => {
    const dlgPath = `dialogues[${idx}]`;
    if (!npcSet.has(dlg.speaker)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${dlgPath}.speaker`,
        message: `Dialogue "${dlg.id}" speaker references unknown npc "${dlg.speaker}"`,
      });
    }
    const entryKey = dlg.entry_node ?? 'start';
    if (!dlg.nodes[entryKey]) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${dlgPath}.entry_node`,
        message: `Dialogue "${dlg.id}" entry_node "${entryKey}" does not exist in nodes`,
      });
    }

    for (const [nodeKey, dNode] of Object.entries(dlg.nodes)) {
      const dNodePath = `${dlgPath}.nodes.${nodeKey}`;
      dNode.lines.forEach((line, lIdx) => {
        validateConditionRefs(line.condition, `${dNodePath}.lines[${lIdx}].condition`, refs, issues);
      });
      dNode.choices.forEach((choice, cIdx) => {
        const cPath = `${dNodePath}.choices[${cIdx}]`;
        if (choice.next_node && !dlg.nodes[choice.next_node]) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${cPath}.next_node`,
            message: `Dialogue "${dlg.id}" choice "${choice.id}" targets unknown dialogue node "${choice.next_node}"`,
          });
        }
        validateConditionRefs(choice.visibility_condition, `${cPath}.visibility_condition`, refs, issues);
        validateConditionRefs(choice.enable_condition, `${cPath}.enable_condition`, refs, issues);
        choice.effects?.forEach((eff, eIdx) =>
          validateEffectRefs(eff, `${cPath}.effects[${eIdx}]`, refs, issues),
        );
      });
    }
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, issues: [], bundle };
}

export class ContentValidationError extends Error {
  public readonly issues: readonly ContentValidationIssue[];

  constructor(issues: readonly ContentValidationIssue[]) {
    const summary = issues
      .map((i) => `[${i.code}] ${i.path || '<root>'}: ${i.message}`)
      .join('\n');
    super(`Content bundle validation failed (${issues.length} issue(s)):\n${summary}`);
    this.name = 'ContentValidationError';
    this.issues = issues;
  }
}

export function assertValidContentBundle(rawInput: unknown): ContentBundle {
  const res = validateContentBundle(rawInput);
  if (!res.ok || !res.bundle) {
    throw new ContentValidationError(res.issues);
  }
  return res.bundle;
}
