import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertValidContentBundle,
  createContentRegistry,
  type ContentRegistry,
  type NpcDef,
} from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';
import {
  BOUNTY_GOLD_CAP,
  CURRENT_SAVE_SCHEMA_VERSION,
  SPAR_FAMILIARITY_EXP_MULT,
  SPAR_FAMILIARITY_WINDOW_SEC,
  acceptBountyInPlace,
  applyCombatGrowthInPlace,
  claimBountyInPlace,
  computeCombatGrowthSettlement,
  computeExpGateForSkillLevel,
  computeIdleRates,
  createNewGame,
  decodeSaveCode,
  deserializeSaveEnvelope,
  encodeSaveCode,
  giveItemInPlace,
  serializeSaveEnvelope,
  step,
  syncPlayerDerivedCaps,
  type GameState,
} from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORLD_BUNDLE_PATH = path.resolve(
  __dirname,
  '../../content-schema/dist/wuxia-world.bundle.json',
);

let cachedWorld: ContentRegistry | null = null;
function loadWorldRegistry(): ContentRegistry {
  if (!cachedWorld) {
    const raw = JSON.parse(fs.readFileSync(WORLD_BUNDLE_PATH, 'utf8')) as unknown;
    cachedWorld = createContentRegistry(assertValidContentBundle(raw));
  }
  return cachedWorld;
}

function getRequiredNpc(reg: ContentRegistry, npcId: string): NpcDef {
  const npc = reg.getNpc(npcId);
  if (!npc) throw new Error(`Missing NPC: ${npcId}`);
  return npc;
}

function makeHero(
  reg: ContentRegistry,
  level: number,
  opts?: {
    seed?: number;
    expOverride?: number;
    forceSkillId?: string;
    dodgeSkillId?: string;
    weaponSkillId?: string;
    basicWeaponId?: string;
    weaponItemId?: string | null;
    literacyLv?: number;
  },
): GameState {
  const s = createNewGame(
    {
      name: '试剑客',
      gender: 0,
      innate: { str: 20, agi: 20, int: 20, bon: 20 },
      seed: opts?.seed ?? 10801,
    },
    reg,
  );
  if (opts?.literacyLv && opts.literacyLv > 0) {
    s.player.skills['skill_literacy'] = { level: opts.literacyLv, progress: 0 };
  }
  const basicWeaponId = opts?.basicWeaponId ?? 'basic_sword';
  const weaponSkillId = opts?.weaponSkillId ?? 'skill_qingfeng_sword';
  s.player.exp = opts?.expOverride ?? computeExpGateForSkillLevel(level);
  s.player.skills[basicWeaponId] = { level, progress: 0 };
  s.player.skills['basic_unarmed'] = { level, progress: 0 };
  s.player.skills['basic_dodge'] = { level, progress: 0 };
  s.player.skills['basic_parry'] = { level, progress: 0 };
  s.player.skills['basic_force'] = { level, progress: 0 };
  if (weaponSkillId !== basicWeaponId) {
    s.player.skills[weaponSkillId] = { level, progress: 0 };
    s.player.equippedSkills.weapon = weaponSkillId;
    s.player.equippedSkills.parry = weaponSkillId;
  } else {
    s.player.equippedSkills.weapon = basicWeaponId;
  }
  if (opts?.dodgeSkillId) {
    expect(reg.getSkill(opts.dodgeSkillId)).toBeDefined();
    s.player.skills[opts.dodgeSkillId] = { level, progress: 0 };
    s.player.equippedSkills.dodge = opts.dodgeSkillId;
  }
  if (opts?.forceSkillId) {
    expect(reg.getSkill(opts.forceSkillId)).toBeDefined();
    s.player.skills[opts.forceSkillId] = { level, progress: 0 };
    s.player.equippedSkills.force = opts.forceSkillId;
  }
  const weaponItemId = opts?.weaponItemId === undefined ? 'item_long_sword' : opts.weaponItemId;
  if (weaponItemId) {
    giveItemInPlace(s, weaponItemId, 1, reg);
    s.player.equippedGear.weapon = weaponItemId;
  }
  syncPlayerDerivedCaps(s, reg);
  s.player.maxhp = s.player.fullHp;
  s.player.hp = s.player.maxhp;
  return s;
}

function makeSyntheticNpc(
  base: NpcDef,
  id: string,
  ratingLv: number,
  csExpReward = 0,
  csPotReward = 0,
): NpcDef {
  const exp = Math.floor((ratingLv * ratingLv * ratingLv) / 10);
  return {
    ...base,
    id,
    name: `试剑木人_${ratingLv}`,
    combat_stats: {
      ...base.combat_stats,
      exp,
      exp_reward: csExpReward,
      pot_reward: csPotReward,
      full_hp: 1000,
      maxhp: 1000,
      hp: 1000,
      skill_levels: {},
      equipped_skills: {},
    },
  };
}

describe('v1.0.8 Wave 2: Active Combat Potential Incentive & Early Bounty Alignment', () => {
  it('enforces full 540-combo (P, E) potGain monotonicity across spar/duel and cross-mode strict inequalities', () => {
    const reg = loadWorldRegistry();
    const baseNpc = getRequiredNpc(reg, 'npc_wu_instructor');
    const pLevels = [1, 8, 15, 28, 40, 60, 100, 150, 200, 240];
    const eLevels = [5, 8, 15, 31, 60, 100, 150, 200, 235];
    const baseSkills = { skill_qingfeng_sword: 10, basic_sword: 5 };

    let totalCombos = 0;
    let crossPairs = 0;

    for (const pLv of pLevels) {
      const hero = makeHero(reg, pLv);
      for (const eLv of eLevels) {
        const npcVariants = [
          makeSyntheticNpc(baseNpc, `syn_${eLv}`, eLv, 0, 0),
          makeSyntheticNpc(baseNpc, `syn_cs_${eLv}`, eLv, 65, 35),
          makeSyntheticNpc(baseNpc, `bounty_target_${eLv}`, eLv, 0, 0),
        ];
        for (const npc of npcVariants) {
          crossPairs += 1;
          const byMode: Record<
            'spar' | 'duel',
            {
              effPot: number;
              glancePot: number;
              pen2Pot: number;
              pen10Pot: number;
              winPot: number;
              winExp: number;
            }
          > = {
            spar: { effPot: 0, glancePot: 0, pen2Pot: 0, pen10Pot: 0, winPot: 0, winExp: 0 },
            duel: { effPot: 0, glancePot: 0, pen2Pot: 0, pen10Pot: 0, winPot: 0, winExp: 0 },
          };

          for (const mode of ['spar', 'duel'] as const) {
            totalCombos += 1;
            const lossOutcome = mode === 'spar' ? 'spar_loss' : 'defeat';
            const winOutcome = mode === 'spar' ? 'spar_win' : 'duel_win';

            const noneRes = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              'fled',
              {
                playerActions: 0,
                roundsFought: 0,
                directHitsLanded: 0,
                piercedHits: 0,
                directDamageDealt: 0,
                internalInjuryDealt: 0,
                usedSkills: {},
              },
              1000,
              reg,
            );
            expect(noneRes.tier).toBe('none');
            expect(noneRes.expGain).toBe(0);
            expect(noneRes.potGain).toBe(0);
            expect(noneRes.summaryText).toBe('');

            const eff = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 0,
                piercedHits: 0,
                directDamageDealt: 0,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const glance = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 2,
                piercedHits: 0,
                directDamageDealt: 15,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const pen2 = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 2,
                piercedHits: 1,
                directDamageDealt: 20,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const pen10 = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              lossOutcome,
              {
                playerActions: 5,
                roundsFought: 5,
                directHitsLanded: 4,
                piercedHits: 2,
                directDamageDealt: 100,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );
            const win = computeCombatGrowthSettlement(
              hero,
              npc,
              mode,
              winOutcome,
              {
                playerActions: 6,
                roundsFought: 6,
                directHitsLanded: 6,
                piercedHits: 6,
                directDamageDealt: 1000,
                internalInjuryDealt: 0,
                usedSkills: baseSkills,
              },
              1000,
              reg,
            );

            // Formula exactness
            expect(eff.potGain).toBe(Math.round(eff.expGain * 0.45));
            expect(glance.potGain).toBe(Math.round(glance.expGain * 0.45));
            expect(pen2.potGain).toBe(Math.round(pen2.expGain * 0.45));
            expect(pen10.potGain).toBe(Math.round(pen10.expGain * 0.45));
            if (mode === 'spar') {
              expect(win.potGain).toBe(Math.round(win.expGain * 0.45));
            } else {
              expect(win.potGain).toBe(
                Math.max(npc.combat_stats.pot_reward ?? 0, Math.round(win.expGain * 0.65)),
              );
            }

            // Within-mode monotonic chain
            expect(eff.potGain).toBeGreaterThanOrEqual(0);
            expect(eff.potGain).toBeLessThanOrEqual(glance.potGain);
            expect(glance.potGain).toBeLessThanOrEqual(pen2.potGain);
            expect(pen2.potGain).toBeLessThanOrEqual(pen10.potGain);
            expect(pen10.potGain).toBeLessThanOrEqual(win.potGain);

            // Summary text formatting guardrail (no '+0' clutter)
            if (win.potGain > 0) {
              expect(win.summaryText).toContain(`实战经验 +${win.expGain} · 潜能 +${win.potGain}`);
            } else {
              expect(win.summaryText).not.toContain('潜能 +');
            }

            byMode[mode] = {
              effPot: eff.potGain,
              glancePot: glance.potGain,
              pen2Pot: pen2.potGain,
              pen10Pot: pen10.potGain,
              winPot: win.potGain,
              winExp: win.expGain,
            };
          }

          if (byMode.duel.winExp >= 2) {
            expect(byMode.spar.winPot).toBeLessThan(byMode.duel.winPot);
            expect(byMode.duel.pen10Pot).toBeLessThan(byMode.duel.winPot);
          }
        }
      }
    }

    expect(totalCombos).toBe(540);
    expect(crossPairs).toBe(270);
  });

  it('prevents double potential grant across non-killable win, killable spare, and killable kill for high and low/0 pot_reward NPCs', () => {
    const reg = loadWorldRegistry();

    // Helper to finish an active duel quickly against a real world NPC
    const runDuelToEnd = (
      startState: GameState,
      npcId: string,
      decision?: 'spare' | 'kill',
    ): {
      finalState: GameState;
      expDelta: number;
      potDelta: number;
      endText: string;
    } => {
      const expBefore = startState.player.exp;
      const potBefore = startState.player.potential;
      let s = step(startState, { type: 'START_COMBAT', npcId, mode: 'duel' }, reg).nextState;
      expect(s.activeCombat).not.toBeNull();
      s.activeCombat!.enemyHp = 1;
      let endText = '';
      for (let i = 0; i < 15 && s.activeCombat?.phase === 'active'; i += 1) {
        s.activeCombat.playerStunRounds = 0;
        const r = step(s, { type: 'COMBAT_ATTACK' }, reg);
        s = r.nextState;
        endText = r.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('\n');
      }
      if (decision) {
        expect(s.activeCombat?.phase).toBe('post_combat_choice');
        // Zero premature settlement before post_combat_choice!
        expect(s.player.exp).toBe(expBefore);
        expect(s.player.potential).toBe(potBefore);
        const post = step(s, { type: 'COMBAT_POST_CHOICE', decision }, reg);
        expect(post.accepted).toBe(true);
        s = post.nextState;
        endText = post.textBlocks.flatMap((b) => b.spans.map((sp) => sp.text)).join('\n');
      }
      expect(s.activeCombat).toBeNull();
      return {
        finalState: s,
        expDelta: s.player.exp - expBefore,
        potDelta: s.player.potential - potBefore,
        endText,
      };
    };

    // 1) High cs.pot_reward > round(expGain * 0.65)
    // 1a) Non-killable: Lv245 vs 黑衣剑尊 (pot_reward=8000) when bullying or high-pot floor,
    //     plus explicit high-pot floor check via Lv60 vs 疤面恶徒 (killable spare & kill: pot_reward=35 > round(8*0.65)=5)
    const ruffian = getRequiredNpc(reg, 'npc_evil_ruffian');
    expect(ruffian.killable).toBe(true);
    expect(ruffian.combat_stats.pot_reward).toBe(35);

    for (const decision of ['spare', 'kill'] as const) {
      let sHigh = makeHero(reg, 60, { seed: decision === 'spare' ? 10811 : 10812 });
      sHigh = step(sHigh, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
      const out = runDuelToEnd(sHigh, 'npc_evil_ruffian', decision);
      expect(Math.round(out.expDelta * 0.65)).toBeLessThan(ruffian.combat_stats.pot_reward ?? 0);
      expect(out.potDelta).toBe(35); // Exact cs.pot_reward floor, NEVER 35 + round(exp*0.65)
      expect(out.endText.match(/潜能 \+/g)?.length).toBe(1);
    }

    // 1b) Non-killable high cs.pot_reward floor: override npc_p3_guixu_shadow (killable=false, pot_reward=8000)
    //     tested against a very high rating player OR confirm non-killable with pot_reward > 0 awards exactly ONCE
    const shadow = getRequiredNpc(reg, 'npc_p3_guixu_shadow');
    expect(shadow.killable).toBe(false);
    expect(shadow.combat_stats.pot_reward).toBe(8000);
    {
      let sShadow = makeHero(reg, 245, {
        seed: 10813,
        forceSkillId: 'skill_bagua_zhenyue_force',
        dodgeSkillId: 'skill_bagua_tagang_step',
      });
      sShadow = step(sShadow, { type: 'TELEPORT', targetNodeId: 'guixu_altar' }, reg).nextState;
      const out = runDuelToEnd(sShadow, 'npc_p3_guixu_shadow');
      const expected = Math.max(8000, Math.round(out.expDelta * 0.65));
      expect(out.potDelta).toBe(expected);
      expect(out.potDelta).not.toBe(8000 + Math.round(out.expDelta * 0.65));
      expect(out.endText.match(/潜能 \+/g)?.length).toBe(1);
    }

    // 1c) Non-killable where cs.pot_reward STRICTLY exceeds round(expGain * 0.65) (synthetic registry check via applyCombatGrowthInPlace)
    {
      const highPotNonKillable: NpcDef = {
        ...getRequiredNpc(reg, 'npc_wu_instructor'),
        id: 'syn_nonkill_high_pot',
        killable: false,
        combat_stats: {
          ...getRequiredNpc(reg, 'npc_wu_instructor').combat_stats,
          exp: 100,
          exp_reward: 0,
          pot_reward: 500,
        },
      };
      const sNK = makeHero(reg, 80, { seed: 10814 });
      const potBefore = sNK.player.potential;
      const g = applyCombatGrowthInPlace(
        sNK,
        highPotNonKillable,
        'duel',
        'duel_win',
        {
          playerActions: 2,
          roundsFought: 2,
          directHitsLanded: 2,
          piercedHits: 2,
          directDamageDealt: 100,
          internalInjuryDealt: 0,
          usedSkills: { skill_qingfeng_sword: 4 },
        },
        highPotNonKillable.combat_stats.full_hp,
        reg,
      );
      expect(Math.round(g.expGain * 0.65)).toBeLessThan(500);
      expect(g.potGain).toBe(500);
      expect(sNK.player.potential - potBefore).toBe(500);
    }

    // 2) Low / 0 cs.pot_reward where round(expGain * 0.65) > cs.pot_reward
    // 2a) Killable spare & kill: Lv15 vs 疤面恶徒 (cs.pot_reward=35, expGain=76 -> round(76*0.65)=49)
    for (const decision of ['spare', 'kill'] as const) {
      let sLow = makeHero(reg, 15, { seed: decision === 'spare' ? 10815 : 10816 });
      sLow = step(sLow, { type: 'TELEPORT', targetNodeId: 'anping_north_road' }, reg).nextState;
      const out = runDuelToEnd(sLow, 'npc_evil_ruffian', decision);
      const expected = Math.max(35, Math.round(out.expDelta * 0.65));
      expect(expected).toBeGreaterThan(35);
      expect(out.potDelta).toBe(expected);
      expect(out.endText.match(/潜能 \+/g)?.length).toBe(1);
    }

    // 2b) Non-killable 0 pot_reward: Lv60 vs 周教头 (killable=false, pot_reward=0)
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');
    expect(zhou.killable).toBe(false);
    expect(zhou.combat_stats.pot_reward ?? 0).toBe(0);
    {
      let sZhou = makeHero(reg, 60, { seed: 10817, forceSkillId: 'skill_guiyuan_force' });
      sZhou = step(sZhou, { type: 'TELEPORT', targetNodeId: 'anping_wuguan' }, reg).nextState;
      const out = runDuelToEnd(sZhou, 'npc_wu_instructor');
      const expected = Math.round(out.expDelta * 0.65);
      expect(expected).toBeGreaterThan(100);
      expect(out.potDelta).toBe(expected);
      expect(out.endText.match(/潜能 \+/g)?.length).toBe(1);
    }

    // 2c) Non-killable dynamic bounty target (pot_reward=0)
    {
      const issuerNpc = reg.npcs.find((n) => n.bounty_board === 'righteous')!;
      const issuerNode = reg.nodes.find((nd) => nd.npcs.includes(issuerNpc.id))!;
      let sBty = makeHero(reg, 60, { seed: 10818, forceSkillId: 'skill_guiyuan_force' });
      sBty.currentNodeId = issuerNode.id;
      sBty.player.morals = 180;
      expect(acceptBountyInPlace(sBty, issuerNpc.id, reg).accepted).toBe(true);
      const bty = sBty.activeBounty!;
      sBty = step(sBty, { type: 'TELEPORT', targetNodeId: bty.targetNodeId }, reg).nextState;
      const out = runDuelToEnd(sBty, bty.enemyId);
      expect(out.potDelta).toBe(Math.round(out.expDelta * 0.65));
      expect(out.potDelta).toBeGreaterThan(0);
      expect(out.endText.match(/潜能 \+/g)?.length).toBe(1);

      // Turning in bounty adds rewardPot cleanly on top of combat pot
      const sClaim = step(out.finalState, { type: 'TELEPORT', targetNodeId: issuerNode.id }, reg).nextState;
      const potBeforeClaim = sClaim.player.potential;
      const claimRes = claimBountyInPlace(sClaim, issuerNpc.id, reg);
      expect(claimRes.accepted).toBe(true);
      expect(sClaim.player.potential - potBeforeClaim).toBe(bty.rewardPot);
    }
  });

  it('enforces anti-arbitrage guards (Lv1 suicide cap, 180s familiarity decay on exp & pot, spar 0 gold, SaveEnvelope v1)', () => {
    const reg = loadWorldRegistry();
    const zhou = getRequiredNpc(reg, 'npc_wu_instructor');
    const yan = getRequiredNpc(reg, 'npc_p2_bagua_yan_zidian');
    const bandit = getRequiredNpc(reg, 'npc_anping_heifeng_bandit');

    // 1) Lv1 1-round suicide capped at exp <= 6, pot <= 3 in both spar & duel
    const lv1 = makeHero(reg, 1, {
      weaponSkillId: 'basic_sword',
      basicWeaponId: 'basic_sword',
      expOverride: 0,
    });
    for (const target of [zhou, yan]) {
      for (const mode of ['spar', 'duel'] as const) {
        const res = computeCombatGrowthSettlement(
          lv1,
          target,
          mode,
          mode === 'spar' ? 'spar_loss' : 'defeat',
          {
            playerActions: 1,
            roundsFought: 1,
            directHitsLanded: 0,
            piercedHits: 0,
            directDamageDealt: 0,
            internalInjuryDealt: 0,
            usedSkills: { basic_sword: 2 },
          },
          target.combat_stats.full_hp,
          reg,
        );
        expect(res.tier).toBe('effort');
        expect(res.expGain).toBeLessThanOrEqual(6);
        expect(res.potGain).toBeLessThanOrEqual(3);
        expect(res.potGain).toBe(Math.round(res.expGain * 0.45));
      }
    }

    // 2) 180s familiarity decay scales BOTH expGain and potGain (potGain computed AFTER 0.55x exp decay)
    const sFam = makeHero(reg, 60, { seed: 10821, forceSkillId: 'skill_guiyuan_force' });
    sFam.virtualTimeSec = 1000;
    const winTrack = {
      playerActions: 6,
      roundsFought: 6,
      directHitsLanded: 6,
      piercedHits: 6,
      directDamageDealt: zhou.combat_stats.full_hp,
      internalInjuryDealt: 0,
      usedSkills: { skill_qingfeng_sword: 12, basic_sword: 6 },
    };
    const first = applyCombatGrowthInPlace(
      sFam,
      zhou,
      'spar',
      'spar_win',
      winTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(first.sparFamiliar).toBe(false);
    expect(first.potGain).toBe(Math.round(first.expGain * 0.45));

    // Repeat within 180s -> both expGain & potGain decayed relative to fresh post-first state
    sFam.virtualTimeSec = 1060;
    const second = computeCombatGrowthSettlement(
      sFam,
      zhou,
      'spar',
      'spar_win',
      winTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    // After 180s cooldown expires -> full expGain & potGain recover on the exact same player state
    sFam.virtualTimeSec = 1000 + SPAR_FAMILIARITY_WINDOW_SEC;
    const recovered = computeCombatGrowthSettlement(
      sFam,
      zhou,
      'spar',
      'spar_win',
      winTrack,
      zhou.combat_stats.full_hp,
      reg,
    );
    expect(second.sparFamiliar).toBe(true);
    expect(recovered.sparFamiliar).toBe(false);
    expect(second.expGain).toBe(
      Math.max(1, Math.round(recovered.expGain * SPAR_FAMILIARITY_EXP_MULT)),
    );
    expect(second.potGain).toBe(Math.round(second.expGain * 0.45));
    expect(second.potGain).toBeLessThan(first.potGain);
    expect(second.potGain).toBeLessThan(recovered.potGain);
    expect(second.summaryText).toContain(
      `实战经验 +${second.expGain} · 潜能 +${second.potGain}（切磋·招路渐熟）`,
    );
    expect(recovered.potGain).toBe(Math.round(recovered.expGain * 0.45));

    // 3) Spar strictly grants 0 gold and 0 item drops even vs an NPC with gold_drop > 0
    expect(bandit.can_spar).toBe(true);
    expect(bandit.combat_stats.gold_drop).toBeGreaterThan(0);
    let sSparGold = makeHero(reg, 60, { seed: 10822, forceSkillId: 'skill_guiyuan_force' });
    const banditNode = reg.nodes.find((nd) => nd.npcs.includes(bandit.id))!;
    sSparGold = step(sSparGold, { type: 'TELEPORT', targetNodeId: banditNode.id }, reg).nextState;
    const goldBefore = sSparGold.player.gold;
    const potBefore = sSparGold.player.potential;
    const invBefore = structuredClone(sSparGold.inventory);
    sSparGold = step(sSparGold, { type: 'START_COMBAT', npcId: bandit.id, mode: 'spar' }, reg).nextState;
    sSparGold.activeCombat!.enemyHp = 1;
    for (let i = 0; i < 15 && sSparGold.activeCombat; i += 1) {
      sSparGold = step(sSparGold, { type: 'COMBAT_ATTACK' }, reg).nextState;
    }
    expect(sSparGold.activeCombat).toBeNull();
    expect(sSparGold.player.gold).toBe(goldBefore); // Strictly 0 silver in spar!
    expect(sSparGold.inventory).toEqual(invBefore);
    expect(sSparGold.player.potential).toBeGreaterThan(potBefore);

    // 4) SaveEnvelope v1 & WXM1 schema unchanged (100% backward compatible)
    expect(CURRENT_SAVE_SCHEMA_VERSION).toBe(1);
    const rawEnv = serializeSaveEnvelope(sSparGold, {
      slotId: 'slot_1',
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-31T12:45:00Z',
    });
    const decodedEnv = deserializeSaveEnvelope(rawEnv);
    expect(decodedEnv.ok).toBe(true);
    if (decodedEnv.ok) {
      expect(decodedEnv.envelope.schema_version).toBe(1);
      expect(decodedEnv.envelope.state.player.potential).toBe(sSparGold.player.potential);
    }
    const wxm1 = encodeSaveCode(sSparGold, {
      contentHash: reg.contentHash,
      savedAtIso: '2026-12-31T12:45:00Z',
    });
    const decodedCode = decodeSaveCode(wxm1);
    expect(decodedCode.ok).toBe(true);
    if (decodedCode.ok) {
      expect(decodedCode.envelope.state.player.potential).toBe(sSparGold.player.potential);
    }
  });

  it('aligns early bounty rewardPot (<10% shift at Lv200+) and prints Lv 10..240 23h-idle vs 1h-active reconciliation table', () => {
    const reg = loadWorldRegistry();
    const baseNpc = getRequiredNpc(reg, 'npc_wu_instructor');
    const issuerNpc = reg.npcs.find((n) => n.bounty_board === 'righteous')!;
    const issuerNode = reg.nodes.find((nd) => nd.npcs.includes(issuerNpc.id))!;

    // Tier profiles matching authentic progression (sect force, dodge & literacy grow smoothly with realm)
    const tierProfiles = [
      { lv: 10, forceId: undefined, dodgeId: undefined, literacyLv: 0 },
      { lv: 30, forceId: 'skill_guiyuan_force', dodgeId: 'skill_wuguan_yanhui_step', literacyLv: 20 },
      { lv: 60, forceId: 'skill_xuanzhen_liangyi_force', dodgeId: 'skill_xuanzhen_tayun_step', literacyLv: 60 },
      { lv: 100, forceId: 'skill_xuanzhen_liangyi_force', dodgeId: 'skill_xuanzhen_tayun_step', literacyLv: 100 },
      { lv: 150, forceId: 'skill_bagua_zhenyue_force', dodgeId: 'skill_bagua_tagang_step', literacyLv: 150 },
      { lv: 200, forceId: 'skill_bagua_zhenyue_force', dodgeId: 'skill_bagua_tagang_step', literacyLv: 180 },
      { lv: 240, forceId: 'skill_bagua_zhenyue_force', dodgeId: 'skill_bagua_tagang_step', literacyLv: 180 },
    ] as const;

    // Realistic 1h active play cadences:
    // - 1h spar (rotating 2 NPCs / no fam decay): 40 spars/h (1.5 min/spar)
    // - 1h peer duel (incl. recovery): 30 duels/h (2 min/duel)
    // - 1h bounty (travel + duel + claim): 18 bounties/h (3.3 min/bounty)
    const SPARS_PER_HOUR = 40;
    const DUELS_PER_HOUR = 30;
    const BOUNTIES_PER_HOUR = 18;

    const rows: string[] = [
      '| Lv | r | 23h挂机(经验/潜能) | 1h切磋40场(经验h/潜能h) | 1h决斗30场(经验h/潜能h) | 1h悬赏18单(经验h/潜能h) | 悬赏潜能较旧版变化 |',
      '|---:|---:|---:|---:|---:|---:|---:|',
    ];

    for (const prof of tierProfiles) {
      const hero = makeHero(reg, prof.lv, {
        seed: 10850 + prof.lv,
        forceSkillId: prof.forceId,
        dodgeSkillId: prof.dodgeId,
        literacyLv: prof.literacyLv,
      });
      const idle = computeIdleRates(hero, reg);
      const peerNpc = makeSyntheticNpc(baseNpc, `peer_${prof.lv}`, prof.lv, 0, 0);
      const bountyNpc = makeSyntheticNpc(baseNpc, `bounty_target_${prof.lv}`, prof.lv, 0, 0);
      const winTrack = {
        playerActions: 6,
        roundsFought: 6,
        directHitsLanded: 6,
        piercedHits: 6,
        directDamageDealt: 1000,
        internalInjuryDealt: 0,
        usedSkills: { skill_qingfeng_sword: 10, basic_sword: 5 },
      };

      const sparWin = computeCombatGrowthSettlement(hero, peerNpc, 'spar', 'spar_win', winTrack, 1000, reg);
      const duelWin = computeCombatGrowthSettlement(hero, peerNpc, 'duel', 'duel_win', winTrack, 1000, reg);
      const btyFight = computeCombatGrowthSettlement(hero, bountyNpc, 'duel', 'duel_win', winTrack, 1000, reg);

      // Average 40 real acceptBountyInPlace rolls (scale in [0.70, 1.25]) to verify exact runtime bounty engine
      let sumGold = 0;
      let sumBtyExp = 0;
      let sumBtyPot = 0;
      const samples = 40;
      for (let i = 0; i < samples; i += 1) {
        const sb = makeHero(reg, prof.lv, {
          seed: 10900 + prof.lv * 100 + i,
          forceSkillId: prof.forceId,
          dodgeSkillId: prof.dodgeId,
          literacyLv: prof.literacyLv,
        });
        sb.currentNodeId = issuerNode.id;
        sb.player.morals = 180;
        const acc = acceptBountyInPlace(sb, issuerNpc.id, reg);
        expect(acc.accepted).toBe(true);
        const b = sb.activeBounty!;
        expect(b.rewardGold).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);
        sumGold += b.rewardGold;
        sumBtyExp += b.rewardExp;
        sumBtyPot += b.rewardPot;
      }
      expect(sumGold / samples).toBeLessThanOrEqual(BOUNTY_GOLD_CAP);
      const avgBtyClaimExp = sumBtyExp / samples;
      const avgBtyClaimPot = sumBtyPot / samples;

      // Exact unit-scale bounty delta vs legacy formula (110 + 0.7*t^2 + 0.0038*t^3)
      const t = Math.max(10, prof.lv);
      const oldPotBase = Math.max(120, Math.floor(110 + 0.7 * t * t + 0.0038 * t * t * t));
      const newPotBase = Math.max(120, Math.floor(110 + 18 * t + 0.7 * t * t + 0.0038 * t * t * t));
      const deltaPct = ((newPotBase - oldPotBase) / oldPotBase) * 100;
      if (prof.lv >= 200) {
        expect(deltaPct).toBeLessThan(10);
      }
      if (prof.lv === 30) {
        expect(deltaPct).toBeGreaterThan(50);
      }

      const spar1hExpH = (SPARS_PER_HOUR * sparWin.expGain) / idle.expPerHour;
      const spar1hPotH = (SPARS_PER_HOUR * sparWin.potGain) / idle.potPerHour;
      const duel1hExpH = (DUELS_PER_HOUR * duelWin.expGain) / idle.expPerHour;
      const duel1hPotH = (DUELS_PER_HOUR * duelWin.potGain) / idle.potPerHour;
      const bty1hExpH = (BOUNTIES_PER_HOUR * (btyFight.expGain + avgBtyClaimExp)) / idle.expPerHour;
      const bty1hPotH = (BOUNTIES_PER_HOUR * (btyFight.potGain + avgBtyClaimPot)) / idle.potPerHour;

      // Strict economic ladder at every tier
      expect(spar1hPotH).toBeGreaterThan(0);
      expect(spar1hPotH).toBeLessThan(duel1hPotH);
      expect(duel1hPotH).toBeLessThan(bty1hPotH);
      expect(bty1hPotH).toBeLessThan(23);

      // Lv 30..240 1h active bounty potential aligned to ~6~12h idle
      if (prof.lv >= 30) {
        expect(bty1hPotH).toBeGreaterThanOrEqual(5.5);
        expect(bty1hPotH).toBeLessThanOrEqual(12.5);
      }

      rows.push(
        `| Lv ${prof.lv} | ${idle.realmIndex} | ${idle.expPerHour * 23} / ${idle.potPerHour * 23} | ${spar1hExpH.toFixed(2)}h / ${spar1hPotH.toFixed(2)}h | ${duel1hExpH.toFixed(2)}h / ${duel1hPotH.toFixed(2)}h | ${bty1hExpH.toFixed(2)}h / ${bty1hPotH.toFixed(2)}h | +${deltaPct.toFixed(1)}% |`,
      );
    }

    console.log('\n[v1.0.8 Active Pot Incentive Reconciliation Table]\n' + rows.join('\n'));
  });
});
