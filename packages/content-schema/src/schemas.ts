import { z } from 'zod';
import {
  CONTENT_SCHEMA_VERSION,
  type AsciiLayoutDef,
  type BanterRuleDef,
  type BanterSlotPoolDef,
  type BountyArchetypeDef,
  type BountyPoolDef,
  type CombatBanterBankDef,
  type CombatBanterShardDef,
  type CombatProseBankDef,
  type ConditionExpr,
  type ContentBundle,
  type ContentValidationIssue,
  type ContentValidationResult,
  type EffectExpr,
  type ItemDef,
  type JianghuSocialBankDef,
  type JianghuSocialShardDef,
  type NodeDef,
  type PackManifestDef,
  type PackPatchesDef,
  type RumorGuideDef,
  type RumorGuideStepDef,
  type SkillDef,
  type WorldCopyBundle,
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

export const ALLOWED_MULTI_PROSE_PLACEHOLDERS = [
  'count',
  'landed',
  'unit',
  'parts',
  'target',
] as const;

const ALLOWED_MULTI_PROSE_PLACEHOLDER_SET = new Set<string>(ALLOWED_MULTI_PROSE_PLACEHOLDERS);

export const ALLOWED_BANTER_PLACEHOLDERS = [
  'addr',
  'self',
  'skill',
  'refNpc',
  'fameName',
] as const;

const ALLOWED_BANTER_PLACEHOLDER_SET = new Set<string>(ALLOWED_BANTER_PLACEHOLDERS);

export function validateBanterPlaceholders(
  template: string,
  allowedSubset?: ReadonlySet<string>,
): string | null {
  const err = validateTemplatePlaceholders(
    template,
    ALLOWED_BANTER_PLACEHOLDERS,
    allowedSubset ?? ALLOWED_BANTER_PLACEHOLDER_SET,
  );
  if (err) return err;
  if (template.includes('{skill}') && !template.includes('『{skill}』')) {
    return `Invalid prose placeholder "{skill}" in "${template}": must be wrapped as 『{skill}』`;
  }
  return null;
}

const EMOJI_CHAR_REGEX = /(?:[\u{2600}-\u{27BF}\u{1F000}-\u{1FFFF}]|\uFE0F)/u;

function validateTemplatePlaceholders(
  template: string,
  allowed: readonly string[],
  allowedSet: ReadonlySet<string>,
): string | null {
  for (let i = 0; i < template.length; i += 1) {
    const ch = template[i];
    if (ch === '{') {
      const closeIdx = template.indexOf('}', i + 1);
      const nextOpenIdx = template.indexOf('{', i + 1);
      if (closeIdx === -1 || (nextOpenIdx !== -1 && nextOpenIdx < closeIdx)) {
        return `Unclosed "{" in prose template "${template}"`;
      }
      const token = template.slice(i + 1, closeIdx);
      if (!allowedSet.has(token)) {
        const allowedList = allowed.map((p) => `{${p}}`).join(', ');
        return `Invalid prose placeholder "{${token}}" in "${template}" (allowed: ${allowedList})`;
      }
      i = closeIdx;
    } else if (ch === '}') {
      return `Unmatched "}" in prose template "${template}"`;
    }
  }
  return null;
}

export function validateProseTemplatePlaceholders(template: string): string | null {
  return validateTemplatePlaceholders(
    template,
    ALLOWED_PROSE_PLACEHOLDERS,
    ALLOWED_PROSE_PLACEHOLDER_SET,
  );
}

export function validateMultiProseTemplatePlaceholders(template: string): string | null {
  return validateTemplatePlaceholders(
    template,
    ALLOWED_MULTI_PROSE_PLACEHOLDERS,
    ALLOWED_MULTI_PROSE_PLACEHOLDER_SET,
  );
}

const NoDigitNoEmojiProseSchema = NonEmptyTextSchema.superRefine((text, ctx) => {
  if (text.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'combat_prose string must not be blank or whitespace-only',
    });
  }
  if (/\d/.test(text)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `combat_prose string must not contain Arabic digits: "${text}"`,
    });
  }
  if (EMOJI_CHAR_REGEX.test(text)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `combat_prose string must not contain Emoji: "${text}"`,
    });
  }
});

const CombatProsePlainTextSchema = NoDigitNoEmojiProseSchema.superRefine((text, ctx) => {
  if (text.includes('{') || text.includes('}')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Invalid prose placeholder in "${text}" (placeholders are only allowed in combat_prose.m)`,
    });
  }
});

const MultiHitProseTemplateSchema = NoDigitNoEmojiProseSchema.superRefine((text, ctx) => {
  const err = validateMultiProseTemplatePlaceholders(text);
  if (err) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: err,
    });
  }
});

const CleanCopyTextSchema = NonEmptyTextSchema.superRefine((text, ctx) => {
  if (text.trim().length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'copy text must not be blank or whitespace-only',
    });
  }
  if (EMOJI_CHAR_REGEX.test(text)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `copy text must not contain Emoji: "${text}"`,
    });
  }
});

const CombatProsePostureShortSchema = CombatProsePlainTextSchema.superRefine((text, ctx) => {
  const len = Array.from(text).length;
  if (len < 2 || len > 4) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `combat_prose.pt short label "${text}" must be 2..4 characters, got ${len}`,
    });
  }
});

const CombatProsePostureTupleSchema = z.tuple([
  CombatProsePostureShortSchema,
  CombatProsePlainTextSchema,
  z.enum(['p', 'a', 'd']),
]);

const CombatProsePoolSchema = z.array(CombatProsePlainTextSchema).min(1);
const MultiHitProsePoolSchema = z.array(MultiHitProseTemplateSchema).min(1);
const InjuryTierKeySchema = z
  .string()
  .regex(/^(?:[0-9]|10)$/, 'combat_prose.ts keys must be "0".."10"');

export const CombatProseBankDefSchema: z.ZodType<CombatProseBankDef> = z
  .object({
    rl: z.tuple([
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
    ]),
    rls: z.tuple([
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
    ]),
    st: z.tuple([CombatProsePoolSchema, CombatProsePoolSchema, CombatProsePoolSchema]),
    ts: z.record(InjuryTierKeySchema, CombatProsePlainTextSchema),
    p: z.tuple([
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
    ]),
    d: z.tuple([CombatProsePoolSchema, CombatProsePoolSchema]),
    m: z.tuple([
      MultiHitProsePoolSchema,
      MultiHitProsePoolSchema,
      MultiHitProsePoolSchema,
      MultiHitProsePoolSchema,
      MultiHitProsePoolSchema,
    ]),
    pv: z.tuple([
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
    ]),
    fx: z.tuple([
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePoolSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
    ]),
    ft: z.tuple([
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
      CombatProsePlainTextSchema,
    ]),
    hp: z
      .tuple([
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
      ])
      .optional(),
    in: z
      .tuple([
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
        CombatProsePlainTextSchema,
      ])
      .optional(),
    ih: z.tuple([CombatProsePlainTextSchema, CombatProsePlainTextSchema]).optional(),
    ss: z.record(NonEmptyIdSchema, CombatProsePlainTextSchema).optional(),
    pt: z.array(CombatProsePostureTupleSchema).length(12).optional(),
  })
  .strict();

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
export const NpcAiProfileSchema = z.enum(['basic', 'master', 'boss']);
export const NpcBountyBoardTrackSchema = z.enum(['righteous', 'evil']);
export const CombatStatusKindSchema = z.enum([
  'atk',
  'pdef',
  'hit',
  'eva',
  'str',
  'agi',
  'phantom_dodge',
  'disarm',
  'poison',
]);
export const InternalInjuryModeSchema = z.enum(['normal', 'guaranteed', 'enhanced', 'none']);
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
        type: z.literal('teacher'),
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
    z
      .object({
        type: z.literal('join_sect'),
        sect_id: NonEmptyIdSchema,
        teacher_id: NonEmptyIdSchema.nullable().optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('clear_combat_status'),
        status: z.union([CombatStatusKindSchema, z.literal('all_negative')]).optional(),
        statuses: z.array(CombatStatusKindSchema).min(1).optional(),
      })
      .strict(),
    z
      .object({
        type: z.literal('trigger_ending'),
        ending_id: NonEmptyIdSchema,
        title: NonEmptyTextSchema.optional(),
        summary: NonEmptyTextSchema.optional(),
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
    ai_profile: NpcAiProfileSchema.optional(),
    bounty_board: NpcBountyBoardTrackSchema.optional(),
    forge_smith: z.boolean().optional(),
    forge_condition: ConditionExprSchema.nullable().optional(),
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

export const ActiveStatusEffectDefSchema = z
  .object({
    target: z.enum(['self', 'enemy']),
    kind: CombatStatusKindSchema,
    delta: z.number().int().optional(),
    duration_rounds: z.number().int().min(1).max(20),
    chance: z.number().gt(0).lte(1).optional(),
  })
  .strict()
  .refine((s) => !(s.kind === 'pdef' && s.delta !== undefined && s.delta > 35), {
    message: 'status_effects pdef buff delta must be <= 35',
  });

export const BonusHitsWhenDefSchema = z
  .object({
    condition: ConditionExprSchema,
    bonus_hits: z.number().int().min(1).max(5),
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
    hits: z.number().int().min(0).max(6),
    bonus_hits_when: BonusHitsWhenDefSchema.nullable().optional(),
    hit_bonus: z.number().int(),
    damage_multiplier: z.number().min(0),
    flat_damage_bonus: z.number().int(),
    ignore_pdef_pct: z.number().min(0).max(1).optional(),
    internal_injury_mode: InternalInjuryModeSchema.optional(),
    fp_drain: z.number().int().min(0).optional(),
    self_hp_cost_pct: z.number().min(0).max(0.5).optional(),
    lifesteal_pct: z.number().min(0).max(1).optional(),
    status_effects: z.array(ActiveStatusEffectDefSchema).optional(),
    self_stun_rounds: z.number().int().min(0),
    target_stun_rounds: z.number().int().min(0).optional(),
    m_hit: z.number().int().min(20).max(500).optional(),
    m_damage: z.number().int().min(20).max(200).optional(),
    rebound_enabled: z.boolean().optional(),
    element: MagicElementSchema.nullable().optional(),
    cast_prose: ProseTemplateStringSchema,
  })
  .strict()
  .refine((m) => m.hits === 0 || m.damage_multiplier > 0, {
    message: 'damage_multiplier must be > 0 when hits > 0',
  })
  .refine((m) => m.hits + (m.bonus_hits_when?.bonus_hits ?? 0) <= 6, {
    message: 'hits + bonus_hits_when.bonus_hits must be <= 6',
  })
  .superRefine((m, ctx) => {
    if (!m.consumes_turn && m.cooldown_rounds < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cooldown_rounds'],
        message: 'consumes_turn=false active moves require cooldown_rounds >= 1',
      });
    }
    if (!m.consumes_turn && m.self_stun_rounds > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['self_stun_rounds'],
        message: 'consumes_turn=false active moves cannot have self_stun_rounds > 0',
      });
    }
    if (m.hits === 0 && (m.target_stun_rounds ?? 0) > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target_stun_rounds'],
        message: 'hits=0 active moves cannot inflict target_stun_rounds > 0',
      });
    }
    if (
      m.hits === 0 &&
      (m.status_effects ?? []).some(
        (se) =>
          se.target === 'enemy' &&
          (se.kind === 'disarm' || (se.kind === 'pdef' && (se.delta ?? 0) < -15)),
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['status_effects'],
        message: 'hits=0 active moves cannot inflict enemy disarm or severe pdef debuff (< -15)',
      });
    }
  });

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
    hp_cap_bonus: z
      .object({
        min_level: z.number().int().min(1).max(255),
        min_age: z.number().int().min(1).max(120),
        divisor: z.number().int().min(1),
      })
      .strict()
      .nullable()
      .optional(),
    passive_lifesteal: z
      .object({
        min_level: z.number().int().min(1).max(255).optional(),
        level_divisor: z.number().int().min(1),
        max_ratio: z.number().gt(0).lte(0.3),
        require_equipped: z.boolean().optional(),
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

export const ItemManualSkillDefSchema = z
  .object({
    skill_id: NonEmptyIdSchema,
    max_level: z.number().int().min(1).max(255),
    min_literacy: z.number().int().min(1).max(255).optional(),
    condition: ConditionExprSchema.nullable().optional(),
  })
  .strict();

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
    manual_skills: z.array(ItemManualSkillDefSchema).optional(),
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

export const PackManifestDefSchema: z.ZodType<PackManifestDef> = z
  .object({
    pack_id: NonEmptyIdSchema,
    name: NonEmptyTextSchema,
    version: NonEmptyTextSchema.optional(),
    depends_on: z.array(NonEmptyIdSchema).optional(),
    description: NonEmptyTextSchema.optional(),
  })
  .strict();

export const NodePatchDefSchema = z
  .object({
    node_id: NonEmptyIdSchema,
    add_exits: z.array(NodeExitDefSchema).optional(),
    add_npcs: z.array(NonEmptyIdSchema).optional(),
    add_inline_inspectables: z.array(InlineInspectableDefSchema).optional(),
  })
  .strict();

export const DialoguePatchDefSchema = z
  .object({
    dialogue_id: NonEmptyIdSchema,
    append_choices: z.record(NonEmptyIdSchema, z.array(DialogueChoiceDefSchema).min(1)).optional(),
    add_nodes: z.record(NonEmptyIdSchema, DialogueNodeDefSchema).optional(),
  })
  .strict();

export const NpcPatchDefSchema = z
  .object({
    npc_id: NonEmptyIdSchema,
    set_bounty_board: NpcBountyBoardTrackSchema.optional(),
    set_forge_smith: z.boolean().optional(),
    set_forge_condition: ConditionExprSchema.nullable().optional(),
    add_drops: z
      .array(
        z
          .object({
            item_id: NonEmptyIdSchema,
            chance: z.number().gt(0).lte(1),
            min: z.number().int().min(1),
            max: z.number().int().min(1),
          })
          .strict()
          .refine((d) => d.max >= d.min, { message: 'drop max must be >= min' }),
      )
      .optional(),
    add_shop_stock: z.array(NpcShopStockEntryDefSchema).optional(),
    add_teachable_skills: z
      .array(
        z
          .object({
            skill_id: NonEmptyIdSchema,
            max_level: z.number().int().min(1).max(255),
            condition: ConditionExprSchema.nullable().optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

export const SkillPatchDefSchema = z
  .object({
    skill_id: NonEmptyIdSchema,
    desc: z.string().min(1).optional(),
    add_actives: z.array(SkillActiveMoveDefSchema).min(1).optional(),
  })
  .strict();

export const WorldCopyBundleSchema: z.ZodType<WorldCopyBundle> = z
  .object({
    ed: z.array(CleanCopyTextSchema).length(11),
    es: z.array(CleanCopyTextSchema).length(4),
    fp: z.array(CleanCopyTextSchema).length(50),
    ui: z.array(CleanCopyTextSchema).length(13),
    m: z.array(CleanCopyTextSchema).length(26),
    x: z.array(CleanCopyTextSchema).min(1).optional(),
  })
  .strict();

const WeaponTierIdsSchema = z.tuple([
  NonEmptyIdSchema,
  NonEmptyIdSchema,
  NonEmptyIdSchema,
  NonEmptyIdSchema,
]);

export const BountyArchetypeDefSchema: z.ZodType<BountyArchetypeDef> = z
  .object({
    id: NonEmptyIdSchema,
    track: NpcBountyBoardTrackSchema,
    name: CleanCopyTextSchema,
    title: CleanCopyTextSchema,
    gender: GenderIdSchema,
    min_tier: z.number().int().min(1).max(4),
    weapon_type: WeaponTypeSchema.nullable(),
    atk_skill: NonEmptyIdSchema,
    unarmed_skill: NonEmptyIdSchema,
    dodge_skill: NonEmptyIdSchema,
    force_skill: NonEmptyIdSchema,
  })
  .strict();

export const BountyPoolDefSchema: z.ZodType<BountyPoolDef> = z
  .object({
    weapons: z
      .object({
        sword: WeaponTierIdsSchema,
        blade: WeaponTierIdsSchema,
        staff: WeaponTierIdsSchema,
        whip: WeaponTierIdsSchema,
      })
      .strict(),
    archetypes: z.array(BountyArchetypeDefSchema).min(1),
  })
  .strict();

export const RumorGuideStepDefSchema: z.ZodType<RumorGuideStepDef> = z
  .object({
    when: ConditionExprSchema.nullable().optional(),
    node_id: NonEmptyIdSchema,
    npc_id: NonEmptyIdSchema.nullable().optional(),
    hint: CleanCopyTextSchema,
  })
  .strict();

export const RumorGuideDefSchema: z.ZodType<RumorGuideDef> = z
  .object({
    title: CleanCopyTextSchema,
    steps: z.array(RumorGuideStepDefSchema).min(1),
  })
  .strict();

// ============================================================================
// v1.2.0 Jianghu Social & Combat Banter Dual-Stage Schemas (Zero .default())
// ============================================================================

const SocialCircleSchema = z.enum(['A', 'B', 'C', 'D']);
const NpcSenioritySchema = z.enum(['S0', 'S1', 'S2', 'S3', 'S4']);
const NpcTemperamentSchema = z.enum(['arrogant', 'proud_polite', 'cautious', 'civilian']);
const BanterVoiceIdSchema = z.enum([
  'v_grandmaster',
  'v_frost_blade',
  'v_bold_hero',
  'v_zen_monk',
  'v_heroine_swift',
  'v_jianghu_ranger',
  'v_scholar_gentle',
  'v_artisan_steady',
  'v_market_shrewd',
  'v_shadow_assassin',
  'v_venom_sinister',
  'v_fierce_bandit',
  'v_beast',
]);
const AddrToneSchema = z.enum([
  'formal',
  'senior',
  'taoist',
  'monk',
  'peer',
  'rough',
  'sinister',
  'mentor',
  'awe',
  'none',
]);
const BanterStageSchema = z.enum([
  'os',
  'od',
  'ma',
  'ms_shock',
  'mh',
  'mc',
  'mp',
  'mr',
  'ms',
  'esw',
  'esl',
  'esf',
  'edp',
  'edw',
  'eds',
  'edk',
  'edm',
  'edf',
  'edrw',
]);
const SocialChannelSchema = z.enum(['room_ambient', 'talk_open', 'look_suffix']);
const BanterRelTagSchema = z.enum([
  'R0_BEAST',
  'R1_BOUNTY_RIGHTEOUS',
  'R1_BOUNTY_EVIL',
  'R2_ESCORT_BANDIT',
  'R3_GUIXU_FINALE',
  'R4_ACTIVE_TEACHER_GRAD',
  'R4_ACTIVE_TEACHER',
  'R5_FORMER_MASTER',
  'R6_SAME_SECT_SENIOR',
  'R6_SAME_SECT_PEER',
  'R7_TOWN_MENTOR',
  'R8_MORALS_CLASH',
  'R9_CIVILIAN_DUEL',
  'R9_GUEST',
]);
const PerceptKindSchema = z.enum([
  'beast_instinct',
  'know_disciple',
  'recognize_victor',
  'civilian_alarm',
  'see_through_ageless',
  'sense_unfathomable',
  'accurate_gauge',
  'sense_unease',
  'underestimate_youth',
  'underestimate_elder',
  'underestimate_plain',
]);
const LeapKindSchema = z.enum([
  'none',
  'LEAP_REALM_TOP',
  'LEAP_ROLE_FLIP',
  'LEAP_REALM_BAND',
  'LEAP_CUSTOM_WEAPON',
  'LEAP_CROSS_SECT',
]);
const BanterGapTierSchema = z.enum(['crush', 'strong_p', 'peer', 'strong_e', 'overwhelm']);
const BanterAgeTierSchema = z.enum(['youth', 'adult', 'elder', 'ageless']);
const BanterMoralsTierSchema = z.enum(['hero', 'good', 'grey', 'evil']);
const BanterGenderTagSchema = z.enum(['m', 'f', 'u']);
const SocialRelEventKindSchema = z.enum([
  'ally_defeated',
  'ally_killed',
  'rival_beaten',
  'master_beaten',
]);
const SocialTieKindSchema = z.enum(['E5_LORE_TIE', 'E6_ALIAS_OF']);
const SocialAcquaintanceSchema = z.enum(['face_known', 'name_heard', 'stranger']);
const SocialStanceSchema = z.enum([
  'reverent',
  'warm',
  'respectful',
  'cautious',
  'hostile',
  'fearful',
]);
const ReplaceOpeningLineModeSchema = z.enum(['first', 'mysterious_stale']);

const scalarOrArray = <T extends z.ZodTypeAny>(schema: T) =>
  z.union([schema, z.array(schema).min(1)]);

const BanterLineTextSchema = NoDigitNoEmojiProseSchema.superRefine((text, ctx) => {
  const err = validateBanterPlaceholders(text);
  if (err) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
  }
});

const SETTLEMENT_PLACEHOLDERS = new Set<string>(['enemy']);
const SettlementLineTextSchema = NoDigitNoEmojiProseSchema.superRefine((text, ctx) => {
  const err = validateTemplatePlaceholders(text, ['enemy'], SETTLEMENT_PLACEHOLDERS);
  if (err) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
  }
});

const BanterPoseTextSchema = CombatProsePlainTextSchema.superRefine((text, ctx) => {
  const len = codePointLength(text);
  if (len < 3 || len > 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `banter pose "${text}" must be 3..5 characters, got ${len}`,
    });
  }
});

const BanterSlotPoolSchema: z.ZodType<BanterSlotPoolDef> = z.union([
  z.array(BanterLineTextSchema).min(1),
  z
    .object({
      m: NonEmptyIdSchema,
      l: z.array(BanterLineTextSchema).min(1),
    })
    .strict(),
]);

const SocialNodeDefSchema = z
  .object({
    circle: SocialCircleSchema,
    seniority: NpcSenioritySchema,
    tp: NpcTemperamentSchema,
    it: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    voice: BanterVoiceIdSchema,
    tone: AddrToneSchema.optional(),
    self: CombatProsePlainTextSchema.optional(),
    ref_title: CombatProsePlainTextSchema.optional(),
    gossip_ties: z.array(NonEmptyIdSchema).min(1).optional(),
  })
  .strict();

const SocialTieDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    kind: SocialTieKindSchema,
    a: NonEmptyIdSchema,
    b: NonEmptyIdSchema,
    bi: z.boolean().optional(),
    note: CleanCopyTextSchema.optional(),
  })
  .strict();

const SocialDeedDefSchema = z
  .object({
    bit: z.number().int().min(0).max(19),
    id: NonEmptyIdSchema,
    scope: z.array(NonEmptyIdSchema).min(1),
    min_it: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    pri: z.number().int().min(1).max(100),
  })
  .strict();

const SocialHubDefSchema = z
  .object({
    sp: CombatProsePlainTextSchema,
    speakers: z.array(NonEmptyIdSchema).min(1),
    tags: z.array(NonEmptyIdSchema).min(1).optional(),
  })
  .strict();

const SocialLineWhenDefSchema = z
  .object({
    npc: scalarOrArray(NonEmptyIdSchema).optional(),
    node: scalarOrArray(NonEmptyIdSchema).optional(),
    deed: scalarOrArray(NonEmptyIdSchema).optional(),
    stance: scalarOrArray(SocialStanceSchema).optional(),
    acquaintance: scalarOrArray(SocialAcquaintanceSchema).optional(),
    percept: scalarOrArray(PerceptKindSchema).optional(),
    rel: scalarOrArray(BanterRelTagSchema).optional(),
    relEvent: scalarOrArray(SocialRelEventKindSchema).optional(),
    voice: scalarOrArray(BanterVoiceIdSchema).optional(),
    morals: scalarOrArray(BanterMoralsTierSchema).optional(),
    age: scalarOrArray(BanterAgeTierSchema).optional(),
    gender: scalarOrArray(BanterGenderTagSchema).optional(),
    alias: z.boolean().optional(),
    fresh: z.boolean().optional(),
    flag: scalarOrArray(NonEmptyIdSchema).optional(),
    ending: scalarOrArray(NonEmptyIdSchema).optional(),
  })
  .strict();

const SocialLineRuleDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    channel: SocialChannelSchema,
    when: SocialLineWhenDefSchema.optional(),
    pri: z.number().int().min(-10).max(50).optional(),
    tone: AddrToneSchema.optional(),
    self: CombatProsePlainTextSchema.optional(),
    replace_opening: ReplaceOpeningLineModeSchema.optional(),
    lines: z.array(BanterLineTextSchema).min(1),
  })
  .strict();

const SocialMinorEchoDefSchema = z
  .object({
    id: NonEmptyIdSchema,
    flags: z.array(NonEmptyIdSchema).min(1),
    npcs: z.array(NonEmptyIdSchema).min(1),
    channel: z.enum(['talk_open', 'room_ambient']),
    lines: z.array(BanterLineTextSchema).min(1),
  })
  .strict();

export const JianghuSocialShardSchema: z.ZodType<JianghuSocialShardDef> = z
  .object({
    nodes: z.record(NonEmptyIdSchema, SocialNodeDefSchema).optional(),
    ties: z.array(SocialTieDefSchema).optional(),
    deeds: z.array(SocialDeedDefSchema).optional(),
    hubs: z.record(NonEmptyIdSchema, SocialHubDefSchema).optional(),
    social_lines: z.array(SocialLineRuleDefSchema).optional(),
    minor_echoes: z.array(SocialMinorEchoDefSchema).optional(),
  })
  .strict();

export const JianghuSocialBankDefSchema: z.ZodType<JianghuSocialBankDef> = z
  .object({
    nodes: z.record(NonEmptyIdSchema, SocialNodeDefSchema),
    ties: z.array(SocialTieDefSchema).min(1),
    deeds: z.array(SocialDeedDefSchema).min(1),
    hubs: z.record(NonEmptyIdSchema, SocialHubDefSchema),
    social_lines: z.array(SocialLineRuleDefSchema).min(1),
    minor_echoes: z.array(SocialMinorEchoDefSchema).optional(),
  })
  .strict();

const BanterMetaDefSchema = z
  .object({
    voice: BanterVoiceIdSchema,
    seniority: NpcSenioritySchema,
    tp: NpcTemperamentSchema,
    self: CombatProsePlainTextSchema.optional(),
    tone: AddrToneSchema.optional(),
    gossip_ties: z.array(NonEmptyIdSchema).min(1).optional(),
    narration: z.boolean().optional(),
  })
  .strict();

const AddrAgeRowSchema = z
  .object({
    youth: CombatProsePlainTextSchema,
    adult: CombatProsePlainTextSchema,
    elder: CombatProsePlainTextSchema,
    ageless: CombatProsePlainTextSchema,
  })
  .strict();

const AddrToneRowSchema = z
  .object({
    m: AddrAgeRowSchema,
    f: AddrAgeRowSchema,
    u: AddrAgeRowSchema,
  })
  .strict();

const AddrTableDefSchema = z
  .object({
    formal: AddrToneRowSchema,
    senior: AddrToneRowSchema,
    taoist: AddrToneRowSchema,
    monk: AddrToneRowSchema,
    peer: AddrToneRowSchema,
    rough: AddrToneRowSchema,
    sinister: AddrToneRowSchema,
    mentor: AddrToneRowSchema,
    awe: AddrToneRowSchema,
  })
  .strict();

const SettlementsDefSchema = z
  .object({
    init_sp: z.array(SettlementLineTextSchema).min(1),
    init_se: z.array(SettlementLineTextSchema).min(1),
    init_dp: z.array(SettlementLineTextSchema).min(1),
    init_de: z.array(SettlementLineTextSchema).min(1),
    sw: z.array(SettlementLineTextSchema).min(1),
    sl: z.array(SettlementLineTextSchema).min(1),
    sf: z.array(SettlementLineTextSchema).min(1),
    dr: z.array(SettlementLineTextSchema).min(1),
    dw: z.array(SettlementLineTextSchema).min(1),
    ds: z.array(SettlementLineTextSchema).min(1),
    dm: z.array(SettlementLineTextSchema).min(1),
    df: z.array(SettlementLineTextSchema).min(1),
    drw: z.array(SettlementLineTextSchema).min(1),
  })
  .strict();

const BanterStageSlotsSchema = z.record(BanterStageSchema, BanterSlotPoolSchema).superRefine((slots, ctx) => {
  for (const [stage, pool] of Object.entries(slots)) {
    const lines = Array.isArray(pool) ? pool : pool.l;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      if (line.includes('{enemy}')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [stage, i],
          message: `Invalid prose placeholder "{enemy}" in stage "${stage}": only allowed in settlements`,
        });
      }
      if (stage !== 'ma' && line.includes('{skill}')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [stage, i],
          message: `Invalid prose placeholder "{skill}" in stage "${stage}": only allowed in "ma"`,
        });
      }
    }
  }
});

const BanterVoiceDefSchema = z
  .object({
    tone: AddrToneSchema,
    self: CombatProsePlainTextSchema.optional(),
    narration: z.boolean().optional(),
    poses: z.record(NonEmptyIdSchema, z.array(BanterPoseTextSchema).min(1)).optional(),
    slots: BanterStageSlotsSchema,
  })
  .strict();

const BanterWhenDefSchema = z
  .object({
    npc: scalarOrArray(NonEmptyIdSchema).optional(),
    relEvent: scalarOrArray(SocialRelEventKindSchema).optional(),
    rel: scalarOrArray(BanterRelTagSchema).optional(),
    leap: scalarOrArray(LeapKindSchema).optional(),
    percept: scalarOrArray(PerceptKindSchema).optional(),
    shocked: scalarOrArray(z.union([z.literal(0), z.literal(1)])).optional(),
    gap: scalarOrArray(BanterGapTierSchema).optional(),
    deed: scalarOrArray(NonEmptyIdSchema).optional(),
    age: scalarOrArray(BanterAgeTierSchema).optional(),
    morals: scalarOrArray(BanterMoralsTierSchema).optional(),
    voice: scalarOrArray(BanterVoiceIdSchema).optional(),
    rematch: scalarOrArray(z.union([z.literal(0), z.literal(1), z.literal(2)])).optional(),
    unarmed: z.boolean().optional(),
    gender: scalarOrArray(BanterGenderTagSchema).optional(),
    mode: scalarOrArray(z.enum(['spar', 'duel'])).optional(),
  })
  .strict();

const BanterRuleDefSchema: z.ZodType<BanterRuleDef> = z
  .object({
    id: NonEmptyIdSchema,
    stages: z.array(BanterStageSchema).min(1),
    when: BanterWhenDefSchema,
    pri: z.number().int().min(-10).max(50).optional(),
    tone: AddrToneSchema.optional(),
    self: CombatProsePlainTextSchema.optional(),
    m: NonEmptyIdSchema.optional(),
    narration: z.boolean().optional(),
    lines: z.array(BanterLineTextSchema).min(1),
  })
  .strict()
  .superRefine((rule, ctx) => {
    const allowsSkill = rule.stages.every((s) => s === 'ma');
    const allowsRefNpc = rule.when.relEvent !== undefined;
    for (let i = 0; i < rule.lines.length; i += 1) {
      const line = rule.lines[i]!;
      if (line.includes('{enemy}')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', i],
          message: `Invalid prose placeholder "{enemy}" in rule "${rule.id}": only allowed in settlements`,
        });
      }
      if (!allowsSkill && line.includes('{skill}')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', i],
          message: `Invalid prose placeholder "{skill}" in rule "${rule.id}": only allowed when stages=["ma"]`,
        });
      }
      if (!allowsRefNpc && line.includes('{refNpc}')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', i],
          message: `Invalid prose placeholder "{refNpc}" in rule "${rule.id}": requires when.relEvent`,
        });
      }
    }
  });

export const CombatBanterShardSchema: z.ZodType<CombatBanterShardDef> = z
  .object({
    meta: z.record(NonEmptyIdSchema, BanterMetaDefSchema).optional(),
    addr_table: AddrTableDefSchema.partial().optional(),
    settlements: SettlementsDefSchema.partial().optional(),
    voices: z.record(BanterVoiceIdSchema, BanterVoiceDefSchema).optional(),
    overrides: z.record(NonEmptyIdSchema, BanterStageSlotsSchema).optional(),
    rules: z.array(BanterRuleDefSchema).optional(),
  })
  .strict();

export const CombatBanterBankDefSchema: z.ZodType<CombatBanterBankDef> = z
  .object({
    meta: z.record(NonEmptyIdSchema, BanterMetaDefSchema),
    addr_table: AddrTableDefSchema,
    settlements: SettlementsDefSchema,
    voices: z
      .object({
        v_grandmaster: BanterVoiceDefSchema,
        v_frost_blade: BanterVoiceDefSchema,
        v_bold_hero: BanterVoiceDefSchema,
        v_zen_monk: BanterVoiceDefSchema,
        v_heroine_swift: BanterVoiceDefSchema,
        v_jianghu_ranger: BanterVoiceDefSchema,
        v_scholar_gentle: BanterVoiceDefSchema,
        v_artisan_steady: BanterVoiceDefSchema,
        v_market_shrewd: BanterVoiceDefSchema,
        v_shadow_assassin: BanterVoiceDefSchema,
        v_venom_sinister: BanterVoiceDefSchema,
        v_fierce_bandit: BanterVoiceDefSchema,
        v_beast: BanterVoiceDefSchema,
      })
      .strict(),
    overrides: z.record(NonEmptyIdSchema, BanterStageSlotsSchema),
    rules: z.array(BanterRuleDefSchema),
  })
  .strict();

export const SocialBanterShardFileSchema = z
  .object({
    jianghu_social: JianghuSocialShardSchema.optional(),
    combat_banter: CombatBanterShardSchema.optional(),
  })
  .strict()
  .refine((v) => v.jianghu_social !== undefined || v.combat_banter !== undefined, {
    message: 'Shard YAML must contain jianghu_social and/or combat_banter',
  });

export const PackPatchesDefSchema: z.ZodType<PackPatchesDef> = z
  .object({
    node_patches: z.array(NodePatchDefSchema).optional(),
    dialogue_patches: z.array(DialoguePatchDefSchema).optional(),
    npc_patches: z.array(NpcPatchDefSchema).optional(),
    skill_patches: z.array(SkillPatchDefSchema).optional(),
    ui_guide: z.string().min(1).optional(),
    combat_prose: CombatProseBankDefSchema.optional(),
    world_copy: WorldCopyBundleSchema.optional(),
    bounty_pool: BountyPoolDefSchema.optional(),
    rumor_guides: z.record(NonEmptyIdSchema, RumorGuideDefSchema).optional(),
    jianghu_social: JianghuSocialBankDefSchema.optional(),
    combat_banter: CombatBanterBankDefSchema.optional(),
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
    ui_guide: z.string().min(1).optional(),
    combat_prose: CombatProseBankDefSchema.optional(),
    world_copy: WorldCopyBundleSchema.optional(),
    bounty_pool: BountyPoolDefSchema.optional(),
    rumor_guides: z.record(NonEmptyIdSchema, RumorGuideDefSchema).optional(),
    jianghu_social: JianghuSocialBankDefSchema.optional(),
    combat_banter: CombatBanterBankDefSchema.optional(),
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
    case 'teacher':
      if (cond.value !== 'none' && !refs.npcs.has(cond.value)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.value`,
          message: `Condition "teacher" references unknown npc_id "${cond.value}"`,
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
    case 'join_sect':
      if (!refs.sects.has(eff.sect_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.sect_id`,
          message: `Effect "join_sect" references unknown sect_id "${eff.sect_id}"`,
        });
      }
      if (eff.teacher_id && !refs.npcs.has(eff.teacher_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${basePath}.teacher_id`,
          message: `Effect "join_sect" references unknown teacher_id "${eff.teacher_id}"`,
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

export interface ValidateBundleOptions {
  strictPureWuxiaGates?: boolean;
}

const LEGACY_WHIP_SLASH_EXEMPT_IDS = new Set(['basic_whip', 'item_leather_whip']);

function walkEffectsRecursive(
  effects: readonly EffectExpr[] | undefined,
  basePath: string,
  visitor: (eff: EffectExpr, effPath: string) => void,
): void {
  if (!effects) return;
  for (let i = 0; i < effects.length; i += 1) {
    const eff = effects[i];
    if (!eff) continue;
    const effPath = `${basePath}[${i}]`;
    visitor(eff, effPath);
    if (eff.type === 'random_branch') {
      eff.branches.forEach((branch, bIdx) => {
        walkEffectsRecursive(branch.effects, `${effPath}.branches[${bIdx}].effects`, visitor);
      });
    }
  }
}

export function extractRumorTextMap(
  bundle: Pick<ContentBundle, 'nodes' | 'items' | 'dialogues'>,
  issues?: ContentValidationIssue[],
): ReadonlyMap<string, string> {
  const rumorMap = new Map<string, string>();
  const recordRumor = (eff: EffectExpr, effPath: string): void => {
    if (eff.type !== 'add_rumor') return;
    const existing = rumorMap.get(eff.rumor_id);
    if (existing !== undefined && existing !== eff.text && issues) {
      issues.push({
        level: 'error',
        code: 'L2A_RUMOR_TEXT_CONFLICT',
        path: `${effPath}.text`,
        message: `Conflicting static rumor text for rumor_id "${eff.rumor_id}": expected "${existing}", got "${eff.text}"`,
      });
    } else if (existing === undefined) {
      rumorMap.set(eff.rumor_id, eff.text);
    }
  };

  bundle.nodes.forEach((node, nIdx) => {
    node.inline_inspectables.forEach((ins, iIdx) => {
      walkEffectsRecursive(ins.effects, `nodes[${nIdx}].inline_inspectables[${iIdx}].effects`, recordRumor);
    });
  });
  bundle.items.forEach((item, idx) => {
    walkEffectsRecursive(item.use_effects, `items[${idx}].use_effects`, recordRumor);
  });
  bundle.dialogues.forEach((dlg, dIdx) => {
    for (const [nodeKey, dNode] of Object.entries(dlg.nodes)) {
      dNode.choices.forEach((choice, cIdx) => {
        walkEffectsRecursive(
          choice.effects,
          `dialogues[${dIdx}].nodes.${nodeKey}.choices[${cIdx}].effects`,
          recordRumor,
        );
      });
    }
  });

  return rumorMap;
}

export function validateContentBundle(
  rawInput: unknown,
  options?: ValidateBundleOptions,
): ContentValidationResult {
  const strictPureWuxiaGates = options?.strictPureWuxiaGates ?? true;
  const issues: ContentValidationIssue[] = [];
  const warnings: ContentValidationIssue[] = [];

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
    validateConditionRefs(npc.forge_condition, `${npcPath}.forge_condition`, refs, issues);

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

  // 9. Skills: L2a checks + bonus_hits_when condition refs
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
    skill.actives.forEach((move, mIdx) => {
      if (move.bonus_hits_when) {
        validateConditionRefs(
          move.bonus_hits_when.condition,
          `${skillPath}.actives[${mIdx}].bonus_hits_when.condition`,
          refs,
          issues,
        );
      }
    });
  });

  // 9b. combat_prose.ss: every skill_id key must reference a valid non-basic skill
  // (partial anping_town sub-bundles without pack3_jianghu_finale inherit world-wide ss entries from anping_town/patches.yaml)
  if (bundle.combat_prose?.ss) {
    const isPartialAnpingSubBundle =
      bundle.pack_ids.includes('anping_town') && !bundle.pack_ids.includes('pack3_jianghu_finale');
    for (const skillId of Object.keys(bundle.combat_prose.ss)) {
      const sk = skillById.get(skillId);
      if (!sk) {
        if (!isPartialAnpingSubBundle) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `combat_prose.ss.${skillId}`,
            message: `combat_prose.ss references unknown skill_id "${skillId}"`,
          });
        }
      } else if (sk.is_basic) {
        issues.push({
          level: 'error',
          code: 'L1_SCHEMA_INVALID',
          path: `combat_prose.ss.${skillId}`,
          message: `combat_prose.ss must only reference non-basic skills, got basic skill "${skillId}"`,
        });
      }
    }
  }

  // 10. Items: L2a checks (use_effects + manual_skills)
  bundle.items.forEach((item, idx) => {
    item.use_effects?.forEach((eff, eIdx) =>
      validateEffectRefs(eff, `items[${idx}].use_effects[${eIdx}]`, refs, issues),
    );
    item.manual_skills?.forEach((ms, msIdx) => {
      const msPath = `items[${idx}].manual_skills[${msIdx}]`;
      if (!skillSet.has(ms.skill_id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${msPath}.skill_id`,
          message: `Item "${item.id}" manual_skills references unknown skill_id "${ms.skill_id}"`,
        });
      }
      validateConditionRefs(ms.condition, `${msPath}.condition`, refs, issues);
    });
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

  // 12. L2a Static Rumor Text Consistency (L2A_RUMOR_TEXT_CONFLICT)
  const rumorTextById = extractRumorTextMap(bundle, issues);

  // 12b. L2a bounty_pool validation (weapons, skills, slot/weapon matching, dedup, name/title length)
  if (bundle.bounty_pool) {
    for (const [wType, tierIds] of Object.entries(bundle.bounty_pool.weapons)) {
      tierIds.forEach((itemId, tIdx) => {
        const wPath = `bounty_pool.weapons.${wType}[${tIdx}]`;
        const item = itemById.get(itemId);
        if (!item) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: wPath,
            message: `bounty_pool weapon "${itemId}" does not exist in items`,
          });
        } else if (item.equip_slot !== 'weapon' || item.weapon_type !== wType) {
          issues.push({
            level: 'error',
            code: 'L2A_SLOT_MISMATCH',
            path: wPath,
            message: `bounty_pool weapon "${itemId}" must be equip_slot="weapon" with weapon_type="${wType}"`,
          });
        }
      });
    }

    const seenArchIds = new Set<string>();
    bundle.bounty_pool.archetypes.forEach((arch, aIdx) => {
      const aPath = `bounty_pool.archetypes[${aIdx}]`;
      if (seenArchIds.has(arch.id)) {
        issues.push({
          level: 'error',
          code: 'L1_DUPLICATE_ID',
          path: `${aPath}.id`,
          message: `Duplicate bounty_pool archetype id "${arch.id}"`,
        });
      }
      seenArchIds.add(arch.id);

      if (codePointLength(arch.name) > 6) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${aPath}.name`,
          message: `bounty_pool archetype "${arch.id}" name "${arch.name}" exceeds 6 characters`,
        });
      }
      if (codePointLength(arch.title) > 6) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${aPath}.title`,
          message: `bounty_pool archetype "${arch.id}" title "${arch.title}" exceeds 6 characters`,
        });
      }

      const atkSk = skillById.get(arch.atk_skill);
      if (!atkSk) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${aPath}.atk_skill`,
          message: `bounty_pool archetype "${arch.id}" references unknown atk_skill "${arch.atk_skill}"`,
        });
      } else if (arch.weapon_type === null) {
        if (atkSk.slot_category !== 'unarmed') {
          issues.push({
            level: 'error',
            code: 'L2A_SLOT_MISMATCH',
            path: `${aPath}.atk_skill`,
            message: `bounty_pool unarmed archetype "${arch.id}" atk_skill "${arch.atk_skill}" must have slot_category="unarmed"`,
          });
        }
      } else if (atkSk.slot_category !== 'weapon' || atkSk.weapon_type !== arch.weapon_type) {
        issues.push({
          level: 'error',
          code: 'L2A_SLOT_MISMATCH',
          path: `${aPath}.atk_skill`,
          message: `bounty_pool armed archetype "${arch.id}" atk_skill "${arch.atk_skill}" must match weapon_type="${arch.weapon_type}"`,
        });
      }

      const slotChecks: ReadonlyArray<[string, string, 'unarmed' | 'dodge' | 'force']> = [
        ['unarmed_skill', arch.unarmed_skill, 'unarmed'],
        ['dodge_skill', arch.dodge_skill, 'dodge'],
        ['force_skill', arch.force_skill, 'force'],
      ];
      for (const [field, skId, expectedSlot] of slotChecks) {
        const sk = skillById.get(skId);
        if (!sk) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${aPath}.${field}`,
            message: `bounty_pool archetype "${arch.id}" references unknown ${field} "${skId}"`,
          });
        } else if (sk.slot_category !== expectedSlot) {
          issues.push({
            level: 'error',
            code: 'L2A_SLOT_MISMATCH',
            path: `${aPath}.${field}`,
            message: `bounty_pool archetype "${arch.id}" ${field} "${skId}" must have slot_category="${expectedSlot}"`,
          });
        }
      }
    });
  }

  // 12c. L2a rumor_guides validation (rumorId in rumorTextById, node/npc/condition refs, title length <= 8)
  if (bundle.rumor_guides) {
    for (const [rumorId, guide] of Object.entries(bundle.rumor_guides)) {
      const gPath = `rumor_guides.${rumorId}`;
      if (!rumorTextById.has(rumorId)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: gPath,
          message: `rumor_guides key "${rumorId}" does not match any rumor_id in bundle`,
        });
      }
      if (codePointLength(guide.title) > 8) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${gPath}.title`,
          message: `rumor_guides "${rumorId}" title "${guide.title}" exceeds 8 characters`,
        });
      }
      guide.steps.forEach((step, sIdx) => {
        const sPath = `${gPath}.steps[${sIdx}]`;
        if (!nodeSet.has(step.node_id)) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${sPath}.node_id`,
            message: `rumor_guides "${rumorId}" references unknown node_id "${step.node_id}"`,
          });
        }
        if (step.npc_id && !npcSet.has(step.npc_id)) {
          issues.push({
            level: 'error',
            code: 'L2A_DANGLING_REF',
            path: `${sPath}.npc_id`,
            message: `rumor_guides "${rumorId}" references unknown npc_id "${step.npc_id}"`,
          });
        }
        validateConditionRefs(step.when, `${sPath}.when`, refs, issues);
      });
    }
  }

  // 12d. L2a jianghu_social & combat_banter reference checks (zero-colon IDs, fast O(N))
  if (bundle.jianghu_social) {
    validateJianghuSocialRefs(bundle.jianghu_social, nodeSet, npcSet, issues);
  }
  if (bundle.combat_banter) {
    const bountyArchKeys = new Set<string>(['bty_default_r', 'bty_default_e']);
    for (const arch of bundle.bounty_pool?.archetypes ?? []) {
      bountyArchKeys.add(`bty_${arch.id}`);
    }
    validateCombatBanterRefs(bundle.combat_banter, npcSet, bountyArchKeys, issues);
  }

  // 13. L2a Graph Connectivity & Zero-FP Unconditional Escape BFS (strictly excluding fly_anchor! [PM-V100-P1-02])
  if (bundle.nodes.length > 0 && nodeSet.has(bundle.balance.character.starter_node_id)) {
    const starterId = bundle.balance.character.starter_node_id;
    const forwardAdj = new Map<string, Set<string>>();
    const reverseUncondAdj = new Map<string, Set<string>>();
    for (const node of bundle.nodes) {
      forwardAdj.set(node.id, new Set());
      reverseUncondAdj.set(node.id, new Set());
    }

    for (const node of bundle.nodes) {
      for (const exit of node.exits) {
        if (!nodeSet.has(exit.target)) continue;
        forwardAdj.get(node.id)?.add(exit.target);
        if (!exit.visibility_condition && !exit.enable_condition) {
          reverseUncondAdj.get(exit.target)?.add(node.id);
        }
      }
      node.inline_inspectables.forEach((ins) => {
        walkEffectsRecursive(ins.effects, '', (eff) => {
          if (eff.type === 'teleport' && nodeSet.has(eff.target_node_id)) {
            forwardAdj.get(node.id)?.add(eff.target_node_id);
          }
        });
      });
    }

    // Also include dialogue teleports reachable from NPCs placed in nodes
    const dialogueById = new Map(bundle.dialogues.map((d) => [d.id, d]));
    const npcById = new Map(bundle.npcs.map((n) => [n.id, n]));
    for (const node of bundle.nodes) {
      for (const npcId of node.npcs) {
        const npc = npcById.get(npcId);
        const dlg = npc?.dialogue_root ? dialogueById.get(npc.dialogue_root) : undefined;
        if (!dlg) continue;
        for (const dNode of Object.values(dlg.nodes)) {
          for (const ch of dNode.choices) {
            walkEffectsRecursive(ch.effects, '', (eff) => {
              if (eff.type === 'teleport' && nodeSet.has(eff.target_node_id)) {
                forwardAdj.get(node.id)?.add(eff.target_node_id);
              }
            });
          }
        }
      }
    }

    const forwardVisited = new Set<string>([starterId]);
    const fQueue: string[] = [starterId];
    for (let head = 0; head < fQueue.length; head += 1) {
      const cur = fQueue[head];
      if (!cur) continue;
      for (const nxt of forwardAdj.get(cur) ?? []) {
        if (!forwardVisited.has(nxt)) {
          forwardVisited.add(nxt);
          fQueue.push(nxt);
        }
      }
    }
    bundle.nodes.forEach((node, nIdx) => {
      if (!forwardVisited.has(node.id)) {
        issues.push({
          level: 'error',
          code: 'L2A_GRAPH_UNREACHABLE',
          path: `nodes[${nIdx}].id`,
          message: `Node "${node.id}" is unreachable from starter_node_id "${starterId}" without fly_anchor`,
        });
      }
    });

    const reverseVisited = new Set<string>([starterId]);
    const rQueue: string[] = [starterId];
    for (let head = 0; head < rQueue.length; head += 1) {
      const cur = rQueue[head];
      if (!cur) continue;
      for (const prev of reverseUncondAdj.get(cur) ?? []) {
        if (!reverseVisited.has(prev)) {
          reverseVisited.add(prev);
          rQueue.push(prev);
        }
      }
    }
    bundle.nodes.forEach((node, nIdx) => {
      if (!reverseVisited.has(node.id)) {
        issues.push({
          level: 'error',
          code: 'L2A_GRAPH_TRAP_NODE',
          path: `nodes[${nIdx}].id`,
          message: `Node "${node.id}" has no 0-FP unconditional walking return path back to starter_node_id "${starterId}" (fly_anchor excluded)`,
        });
      }
    });
  }

  // 14. Gate-M2 & Gate-M3: Anti-255 Armor Overflow, Static Weapon Cap, Manual Protection
  const maxArmorPdefBySlot = new Map<string, number>();
  bundle.items.forEach((item, idx) => {
    const itemPath = `items[${idx}]`;
    if (codePointLength(item.name) > 10) {
      issues.push({
        level: 'error',
        code: 'L1_GATE_M1_VIOLATION',
        path: `${itemPath}.name`,
        message: `Item "${item.id}" name "${item.name}" exceeds 10 characters`,
      });
    }
    if (item.equip_slot === 'weapon' && (item.equip_stats?.atk ?? 0) > 95) {
      issues.push({
        level: 'error',
        code: 'L1_GATE_M2_VIOLATION',
        path: `${itemPath}.equip_stats.atk`,
        message: `Static weapon "${item.id}" atk (${item.equip_stats?.atk}) exceeds Gate-M2 cap of 95`,
      });
    }
    if (item.equip_slot && item.equip_slot !== 'weapon') {
      const pdef = item.equip_stats?.pdef ?? 0;
      if (pdef > 60) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M2_VIOLATION',
          path: `${itemPath}.equip_stats.pdef`,
          message: `Armor item "${item.id}" pdef (${pdef}) exceeds Gate-M2 single-piece cap of 60`,
        });
      }
      const prevMax = maxArmorPdefBySlot.get(item.equip_slot) ?? 0;
      if (pdef > prevMax) {
        maxArmorPdefBySlot.set(item.equip_slot, pdef);
      }
    }
    const isManual = item.type === 'manual' || (item.manual_skills && item.manual_skills.length > 0);
    if (isManual && (item.droppable || item.sellable || item.burnable)) {
      issues.push({
        level: 'error',
        code: 'L1_GATE_M3_VIOLATION',
        path: itemPath,
        message: `Manual item "${item.id}" must set droppable=false, sellable=false, burnable=false`,
      });
    }
  });
  let totalMaxArmorPdef = 0;
  for (const v of maxArmorPdefBySlot.values()) {
    totalMaxArmorPdef += v;
  }
  if (totalMaxArmorPdef > 165) {
    issues.push({
      level: 'error',
      code: 'L1_GATE_M2_VIOLATION',
      path: 'items',
      message: `Sum of max armor pdef across slots (${totalMaxArmorPdef}) exceeds Gate-M2 cap 165 (must leave safe headroom below 255 with +35 posture buff)`,
    });
  }

  // 15. Gate-M1: Pure-Wuxia & Topology Discipline (0 magic, 0 maxmp, 0 food/water, whip damage_category, name lengths, node exits/npcs)
  bundle.skills.forEach((skill, idx) => {
    const skillPath = `skills[${idx}]`;
    if (codePointLength(skill.name) > 8) {
      issues.push({
        level: 'error',
        code: 'L1_GATE_M1_VIOLATION',
        path: `${skillPath}.name`,
        message: `Skill "${skill.id}" name "${skill.name}" exceeds 8 characters`,
      });
    }
    skill.actives.forEach((move, mIdx) => {
      if (codePointLength(move.name) > 8) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${skillPath}.actives[${mIdx}].name`,
          message: `Active move "${move.id}" name "${move.name}" exceeds 8 characters`,
        });
      }
    });
  });

  if (strictPureWuxiaGates) {
    bundle.skills.forEach((skill, idx) => {
      const skillPath = `skills[${idx}]`;
      if (skill.slot_category === 'magic') {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${skillPath}.slot_category`,
          message: `Gate-M1 prohibits magic slot_category on skill "${skill.id}"`,
        });
      }
      if (
        skill.weapon_type === 'whip' &&
        !LEGACY_WHIP_SLASH_EXEMPT_IDS.has(skill.id) &&
        skill.damage_category !== 'generic'
      ) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `${skillPath}.damage_category`,
          message: `Gate-M1 requires whip skill "${skill.id}" to use damage_category="generic"`,
        });
      }
      skill.actives.forEach((move, mIdx) => {
        if (move.kind === 'magic' || move.mp_cost > 0) {
          issues.push({
            level: 'error',
            code: 'L1_GATE_M1_VIOLATION',
            path: `${skillPath}.actives[${mIdx}]`,
            message: `Gate-M1 prohibits magic active move or mp_cost > 0 on "${move.id}"`,
          });
        }
      });
    });

    bundle.items.forEach((item, idx) => {
      if (
        item.weapon_type === 'whip' &&
        !LEGACY_WHIP_SLASH_EXEMPT_IDS.has(item.id) &&
        item.damage_category !== 'generic'
      ) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `items[${idx}].damage_category`,
          message: `Gate-M1 requires whip item "${item.id}" to use damage_category="generic"`,
        });
      }
    });

    bundle.npcs.forEach((npc, idx) => {
      if (codePointLength(npc.name) > 6) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `npcs[${idx}].name`,
          message: `NPC "${npc.id}" name "${npc.name}" exceeds 360x780 cap of 6 characters`,
        });
      }
      if ((npc.combat_stats.maxmp ?? 0) > 0 || (npc.combat_stats.mp ?? 0) > 0) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `npcs[${idx}].combat_stats`,
          message: `Gate-M1 prohibits mp/maxmp > 0 on pure-wuxia NPC "${npc.id}"`,
        });
      }
    });

    const rejectSurvivalEffect = (eff: EffectExpr, effPath: string): void => {
      if (
        (eff.type === 'add_stat' || eff.type === 'set_stat') &&
        (eff.key === 'food' || eff.key === 'water')
      ) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: effPath,
          message: `Gate-M1 prohibits food/water survival mutation ("${eff.key}")`,
        });
      }
    };
    bundle.nodes.forEach((node, nIdx) => {
      if (codePointLength(node.name) > 8) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].name`,
          message: `Node "${node.id}" name "${node.name}" exceeds 360x780 cap of 8 characters`,
        });
      }
      if (codePointLength(node.desc.trim()) > 160) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].desc`,
          message: `Node "${node.id}" desc length (${codePointLength(node.desc.trim())}) exceeds 360x780 cap of 160 characters`,
        });
      }
      if (node.brief_desc !== undefined && codePointLength(node.brief_desc.trim()) > 45) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].brief_desc`,
          message: `Node "${node.id}" brief_desc length (${codePointLength(node.brief_desc.trim())}) exceeds 360x780 cap of 45 characters`,
        });
      }
      node.exits.forEach((ex, eIdx) => {
        if (codePointLength(ex.label) > 6) {
          issues.push({
            level: 'error',
            code: 'L1_GATE_M1_VIOLATION',
            path: `nodes[${nIdx}].exits[${eIdx}].label`,
            message: `Node "${node.id}" exit label "${ex.label}" exceeds 360x780 cap of 6 characters`,
          });
        }
      });
      if (node.exits.length < 1 || node.exits.length > 4) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].exits`,
          message: `Node "${node.id}" must have 1..4 exits, got ${node.exits.length}`,
        });
      }
      if (node.npcs.length > 4) {
        issues.push({
          level: 'error',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].npcs`,
          message: `Node "${node.id}" has ${node.npcs.length} NPCs, exceeding hard cap of 4`,
        });
      } else if (node.npcs.length === 4) {
        warnings.push({
          level: 'warning',
          code: 'L1_GATE_M1_VIOLATION',
          path: `nodes[${nIdx}].npcs`,
          message: `Node "${node.id}" has 4 NPCs (recommended <= 3 to avoid crowd folding)`,
        });
      }
      node.inline_inspectables.forEach((ins, iIdx) => {
        walkEffectsRecursive(ins.effects, `nodes[${nIdx}].inline_inspectables[${iIdx}].effects`, rejectSurvivalEffect);
      });
    });
    bundle.items.forEach((item, idx) => {
      walkEffectsRecursive(item.use_effects, `items[${idx}].use_effects`, rejectSurvivalEffect);
    });

    const hasDialogueExitEffect = (effects: readonly EffectExpr[] | undefined): boolean => {
      if (!effects || effects.length === 0) return false;
      let found = false;
      walkEffectsRecursive(effects, '', (eff) => {
        if (eff.type === 'start_combat' || eff.type === 'teleport') {
          found = true;
        }
      });
      return found;
    };

    bundle.dialogues.forEach((dlg, dIdx) => {
      for (const [nodeKey, dNode] of Object.entries(dlg.nodes)) {
        dNode.lines.forEach((line, lIdx) => {
          if (codePointLength(line.text.trim()) > 100) {
            issues.push({
              level: 'error',
              code: 'L1_GATE_M1_VIOLATION',
              path: `dialogues[${dIdx}].nodes.${nodeKey}.lines[${lIdx}].text`,
              message: `Dialogue "${dlg.id}.${nodeKey}" line exceeds 360x780 cap of 100 characters`,
            });
          }
        });
        dNode.choices.forEach((choice, cIdx) => {
          if (codePointLength(choice.label) > 24) {
            issues.push({
              level: 'error',
              code: 'L1_GATE_M1_VIOLATION',
              path: `dialogues[${dIdx}].nodes.${nodeKey}.choices[${cIdx}].label`,
              message: `Dialogue "${dlg.id}.${nodeKey}" choice label "${choice.label}" exceeds 360x780 cap of 24 characters`,
            });
          }
          walkEffectsRecursive(
            choice.effects,
            `dialogues[${dIdx}].nodes.${nodeKey}.choices[${cIdx}].effects`,
            rejectSurvivalEffect,
          );
        });
      }

      // L2A_DIALOGUE_NO_EXIT: every node reachable from entry_node must have a finite path to an exit choice
      const entryKey = dlg.entry_node ?? 'start';
      if (dlg.nodes[entryKey]) {
        const reachable = new Set<string>([entryKey]);
        const fwdQueue: string[] = [entryKey];
        const revAdj = new Map<string, string[]>();
        const exitCapable = new Set<string>();

        while (fwdQueue.length > 0) {
          const curKey = fwdQueue.shift()!;
          const curNode = dlg.nodes[curKey];
          if (!curNode) continue;
          if (curNode.choices.length === 0) {
            exitCapable.add(curKey);
          }
          for (const ch of curNode.choices) {
            const targetKey = ch.next_node ?? null;
            if (ch.end === true || !targetKey || !dlg.nodes[targetKey] || hasDialogueExitEffect(ch.effects)) {
              exitCapable.add(curKey);
            }
            if (targetKey && dlg.nodes[targetKey] && ch.end !== true) {
              const revList = revAdj.get(targetKey) ?? [];
              revList.push(curKey);
              revAdj.set(targetKey, revList);
              if (!reachable.has(targetKey)) {
                reachable.add(targetKey);
                fwdQueue.push(targetKey);
              }
            }
          }
        }

        const canExit = new Set<string>(exitCapable);
        const revQueue: string[] = [...exitCapable];
        while (revQueue.length > 0) {
          const curKey = revQueue.shift()!;
          for (const prevKey of revAdj.get(curKey) ?? []) {
            if (!canExit.has(prevKey)) {
              canExit.add(prevKey);
              revQueue.push(prevKey);
            }
          }
        }

        for (const nodeKey of reachable) {
          if (!canExit.has(nodeKey)) {
            issues.push({
              level: 'error',
              code: 'L2A_DIALOGUE_NO_EXIT',
              path: `dialogues[${dIdx}].nodes.${nodeKey}`,
              message: `Dialogue "${dlg.id}" node "${nodeKey}" has no finite exit path (infinite dialogue loop)`,
            });
          }
        }
      }
    });

    // L2A_TEACHER_SOFTLOCK:
    // 1) In any sect with >= 2 teaching mentors, lowest-tier entry mentor(s) MUST NOT lock teachable_skills with teacher == self
    // 2) Every non-basic skill's required_basic must have at least one learnable source (NPC teachable_skills or Item manual_skills)
    const containsSelfTeacherLock = (cond: ConditionExpr | null | undefined, npcId: string): boolean => {
      if (!cond) return false;
      if ('all' in cond) {
        return cond.all.some((sub) => containsSelfTeacherLock(sub, npcId));
      }
      if ('any' in cond) {
        return cond.any.some((sub) => containsSelfTeacherLock(sub, npcId));
      }
      if ('not' in cond) {
        return containsSelfTeacherLock(cond.not, npcId);
      }
      if (cond.type === 'teacher') {
        return cond.op === '==' && cond.value === npcId;
      }
      return false;
    };

    const mentorsBySect = new Map<
      string,
      Array<{ npc: ContentBundle['npcs'][number]; idx: number; maxCap: number }>
    >();
    const learnableSkillIds = new Set<string>();
    bundle.npcs.forEach((npc, idx) => {
      for (const ts of npc.teachable_skills) {
        learnableSkillIds.add(ts.skill_id);
      }
      if (
        npc.sect_id &&
        npc.sect_id !== bundle.naming.unaffiliated_sect_id &&
        npc.sect_id !== bundle.naming.free_practitioner_sect_id &&
        npc.teachable_skills.length > 0
      ) {
        const maxCap = Math.max(...npc.teachable_skills.map((t) => t.max_level));
        const list = mentorsBySect.get(npc.sect_id) ?? [];
        list.push({ npc, idx, maxCap });
        mentorsBySect.set(npc.sect_id, list);
      }
    });
    bundle.items.forEach((item) => {
      for (const ms of item.manual_skills ?? []) {
        learnableSkillIds.add(ms.skill_id);
      }
    });

    for (const [sectId, mentors] of mentorsBySect.entries()) {
      if (mentors.length < 2) continue;
      const minMaxCap = Math.min(...mentors.map((m) => m.maxCap));
      for (const m of mentors) {
        if (m.maxCap !== minMaxCap) continue;
        m.npc.teachable_skills.forEach((ts, tIdx) => {
          if (containsSelfTeacherLock(ts.condition, m.npc.id)) {
            issues.push({
              level: 'error',
              code: 'L2A_TEACHER_SOFTLOCK',
              path: `npcs[${m.idx}].teachable_skills[${tIdx}].condition`,
              message: `Entry mentor "${m.npc.id}" of sect "${sectId}" must not lock teachable skill "${ts.skill_id}" with exclusive teacher == self (causes cutoff after promoting to senior master)`,
            });
          }
        });
      }
    }

    bundle.skills.forEach((skill, idx) => {
      if (!skill.is_basic && skill.required_basic && !learnableSkillIds.has(skill.required_basic)) {
        issues.push({
          level: 'error',
          code: 'L2A_TEACHER_SOFTLOCK',
          path: `skills[${idx}].required_basic`,
          message: `Non-basic skill "${skill.id}" requires basic skill "${skill.required_basic}", which has no NPC teacher or manual source in bundle`,
        });
      }
    });
  }

  if (issues.length > 0) {
    return warnings.length > 0 ? { ok: false, issues, warnings } : { ok: false, issues };
  }

  return warnings.length > 0 ? { ok: true, issues: [], warnings, bundle } : { ok: true, issues: [], bundle };
}

export function validateJianghuSocialRefs(
  social: JianghuSocialBankDef,
  nodeSet: ReadonlySet<string>,
  npcSet: ReadonlySet<string>,
  issues: ContentValidationIssue[],
): void {
  for (const npcId of Object.keys(social.nodes)) {
    if (!npcSet.has(npcId)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `jianghu_social.nodes.${npcId}`,
        message: `jianghu_social.nodes key "${npcId}" does not exist in bundle.npcs`,
      });
    }
  }
  const seenTieIds = new Set<string>();
  social.ties.forEach((tie, idx) => {
    const tPath = `jianghu_social.ties[${idx}]`;
    if (seenTieIds.has(tie.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${tPath}.id`,
        message: `Duplicate jianghu_social tie id "${tie.id}"`,
      });
    }
    seenTieIds.add(tie.id);
    if (tie.a === tie.b) {
      issues.push({
        level: 'error',
        code: 'L1_SCHEMA_INVALID',
        path: tPath,
        message: `jianghu_social tie "${tie.id}" cannot self-loop on "${tie.a}"`,
      });
    }
    if (!npcSet.has(tie.a)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${tPath}.a`,
        message: `jianghu_social tie "${tie.id}" references unknown npc_id "${tie.a}"`,
      });
    }
    if (tie.b !== 'group_liuling' && !npcSet.has(tie.b)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `${tPath}.b`,
        message: `jianghu_social tie "${tie.id}" references unknown target "${tie.b}"`,
      });
    }
  });
  const seenDeedIds = new Set<string>();
  const seenDeedBits = new Set<number>();
  social.deeds.forEach((deed, idx) => {
    const dPath = `jianghu_social.deeds[${idx}]`;
    if (seenDeedIds.has(deed.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${dPath}.id`,
        message: `Duplicate jianghu_social deed id "${deed.id}"`,
      });
    }
    seenDeedIds.add(deed.id);
    if (seenDeedBits.has(deed.bit)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${dPath}.bit`,
        message: `Duplicate jianghu_social deed bit ${deed.bit}`,
      });
    }
    seenDeedBits.add(deed.bit);
  });
  for (const [nodeId, hub] of Object.entries(social.hubs)) {
    if (!nodeSet.has(nodeId)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `jianghu_social.hubs.${nodeId}`,
        message: `jianghu_social.hubs key "${nodeId}" does not exist in bundle.nodes`,
      });
    }
    hub.speakers.forEach((spId, sIdx) => {
      if (!npcSet.has(spId)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `jianghu_social.hubs.${nodeId}.speakers[${sIdx}]`,
          message: `jianghu_social hub "${nodeId}" references unknown speaker "${spId}"`,
        });
      }
    });
  }
  const seenLineIds = new Set<string>();
  social.social_lines.forEach((line, idx) => {
    const lPath = `jianghu_social.social_lines[${idx}]`;
    if (seenLineIds.has(line.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${lPath}.id`,
        message: `Duplicate jianghu_social social_line id "${line.id}"`,
      });
    }
    seenLineIds.add(line.id);
    const npcs = line.when?.npc;
    for (const id of npcs === undefined ? [] : Array.isArray(npcs) ? npcs : [npcs]) {
      if (!npcSet.has(id) && !id.startsWith('bty_')) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${lPath}.when.npc`,
          message: `social_line "${line.id}" references unknown npc "${id}"`,
        });
      }
    }
    const nodes = line.when?.node;
    for (const id of nodes === undefined ? [] : Array.isArray(nodes) ? nodes : [nodes]) {
      if (!nodeSet.has(id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${lPath}.when.node`,
          message: `social_line "${line.id}" references unknown node "${id}"`,
        });
      }
    }
  });
  const seenEchoIds = new Set<string>();
  social.minor_echoes?.forEach((echo, idx) => {
    const ePath = `jianghu_social.minor_echoes[${idx}]`;
    if (seenEchoIds.has(echo.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${ePath}.id`,
        message: `Duplicate jianghu_social minor_echo id "${echo.id}"`,
      });
    }
    seenEchoIds.add(echo.id);
    echo.npcs.forEach((nId, nIdx) => {
      if (!npcSet.has(nId)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${ePath}.npcs[${nIdx}]`,
          message: `minor_echo "${echo.id}" references unknown npc "${nId}"`,
        });
      }
    });
  });
}

export function validateCombatBanterRefs(
  banter: CombatBanterBankDef,
  npcSet: ReadonlySet<string>,
  bountyKeys: ReadonlySet<string>,
  issues: ContentValidationIssue[],
): void {
  const validMeta = new Set<string>();
  for (const key of Object.keys(banter.meta)) {
    validMeta.add(key);
    if (!npcSet.has(key) && !bountyKeys.has(key)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `combat_banter.meta.${key}`,
        message: `combat_banter.meta key "${key}" matches neither bundle.npcs nor bounty_pool archetype`,
      });
    }
  }
  for (const key of Object.keys(banter.overrides)) {
    if (!validMeta.has(key)) {
      issues.push({
        level: 'error',
        code: 'L2A_DANGLING_REF',
        path: `combat_banter.overrides.${key}`,
        message: `combat_banter.overrides key "${key}" is not declared in combat_banter.meta`,
      });
    }
  }
  const seenRuleIds = new Set<string>();
  banter.rules.forEach((rule, idx) => {
    const rPath = `combat_banter.rules[${idx}]`;
    if (seenRuleIds.has(rule.id)) {
      issues.push({
        level: 'error',
        code: 'L1_DUPLICATE_ID',
        path: `${rPath}.id`,
        message: `Duplicate combat_banter rule id "${rule.id}"`,
      });
    }
    seenRuleIds.add(rule.id);
    const npcs = rule.when.npc;
    for (const id of npcs === undefined ? [] : Array.isArray(npcs) ? npcs : [npcs]) {
      if (!validMeta.has(id) && !npcSet.has(id)) {
        issues.push({
          level: 'error',
          code: 'L2A_DANGLING_REF',
          path: `${rPath}.when.npc`,
          message: `combat_banter rule "${rule.id}" references unknown npc/meta "${id}"`,
        });
      }
    }
  });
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

export function assertValidContentBundle(
  rawInput: unknown,
  options?: ValidateBundleOptions,
): ContentBundle {
  const res = validateContentBundle(rawInput, options);
  if (!res.ok || !res.bundle) {
    throw new ContentValidationError(res.issues);
  }
  return res.bundle;
}
