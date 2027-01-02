import type { ContentRegistry, NodeDef, NpcDef } from '@wuxia/content-schema';
import { bfsReachableNodes, evaluateCondition, getLivingStaticNodeNpcs } from './conditions.js';
import type {
  MapGuidanceTarget,
  MapGuidanceVM,
  PinnedGuideInput,
  QuickLandmarkCategory,
  QuickLandmarkVM,
  TravelFlyHop,
  TravelRoutePlan,
} from './protocol-types.js';
import { DIR_HINT_ZH, evaluateFlyToAnchorEligibility } from './queries.js';
import type { GameState } from './state-types.js';

export const FLY_MIN_SAVED_STEPS = 2;

function findBestFlyHop(
  fromState: GameState,
  targetNodeId: string,
  reg: ContentRegistry,
): TravelFlyHop | null {
  let best: TravelFlyHop | null = null;
  let bestSafe = false;
  for (const { nodeId, anchor } of reg.flyAnchorsById.values()) {
    if (nodeId === fromState.currentNodeId) continue;
    if (!evaluateFlyToAnchorEligibility(fromState, anchor.anchor_id, reg).allowed) continue;
    const walkAfterFly =
      nodeId === targetNodeId
        ? 0
        : (bfsReachableNodes(fromState, nodeId, reg, Infinity, targetNodeId)[0]?.hops ?? Infinity);
    if (!Number.isFinite(walkAfterFly)) continue;
    const safe = reg.getNode(nodeId)?.safe_zone === true;
    const better =
      !best ||
      walkAfterFly < best.walkAfterFly ||
      (walkAfterFly === best.walkAfterFly &&
        (anchor.fp_cost < best.fpCost ||
          (anchor.fp_cost === best.fpCost &&
            (safe !== bestSafe ? safe : anchor.anchor_id < best.anchorId))));
    if (better) {
      best = {
        anchorId: anchor.anchor_id,
        nodeId,
        label: anchor.label,
        fpCost: anchor.fp_cost,
        walkAfterFly,
      };
      bestSafe = safe;
    }
  }
  return best;
}

const canFlyHere = (n: NodeDef | undefined): boolean => Boolean(n?.outdoor || n?.safe_zone);

export function planTravelRoute(
  state: GameState,
  targetNodeId: string,
  reg: ContentRegistry,
  allowFly = true,
): TravelRoutePlan | null {
  const target = reg.getNode(targetNodeId);
  if (!target) return null;
  const mk = (
    mode: TravelRoutePlan['mode'],
    totalSteps: number,
    stepSummary: string,
    fly: TravelFlyHop | null = null,
    extra?: Pick<TravelRoutePlan, 'firstDir' | 'firstHopId' | 'firstHopName'>,
  ): TravelRoutePlan => ({
    targetNodeId,
    targetNodeName: target.name,
    mode,
    totalSteps,
    fly,
    stepSummary,
    ...extra,
  });

  if (state.currentNodeId === targetNodeId) return mk('arrived', 0, '已抵达');

  const walkHit = bfsReachableNodes(state, state.currentNodeId, reg, Infinity, targetNodeId)[0];
  const walkSteps = walkHit ? walkHit.hops : Infinity;

  if (allowFly) {
    const curNode = reg.getNode(state.currentNodeId);
    if (canFlyHere(curNode)) {
      const fly = findBestFlyHop(state, targetNodeId, reg);
      if (fly && (walkSteps === Infinity || walkSteps - (1 + fly.walkAfterFly) >= FLY_MIN_SAVED_STEPS)) {
        return mk('fly', 1 + fly.walkAfterFly, fly.walkAfterFly === 0 ? '速行即达' : `飞${fly.label}+${fly.walkAfterFly}步`, fly);
      }
    } else if (curNode) {
      let bestOut: { dir: NodeDef['exits'][number]['dir']; outNode: NodeDef; fly: TravelFlyHop } | null = null;
      for (const ex of curNode.exits) {
        if (ex.visibility_condition && !evaluateCondition(state, ex.visibility_condition, reg)) continue;
        if (ex.enable_condition && !evaluateCondition(state, ex.enable_condition, reg)) continue;
        const outNode = reg.getNode(ex.target);
        if (!canFlyHere(outNode)) continue;
        const fly = findBestFlyHop({ ...state, currentNodeId: outNode!.id }, targetNodeId, reg);
        if (
          fly &&
          (!bestOut ||
            fly.walkAfterFly < bestOut.fly.walkAfterFly ||
            (fly.walkAfterFly === bestOut.fly.walkAfterFly && fly.fpCost < bestOut.fly.fpCost))
        ) {
          bestOut = { dir: ex.dir, outNode: outNode!, fly };
        }
      }
      if (bestOut && (walkSteps === Infinity || walkSteps - (2 + bestOut.fly.walkAfterFly) >= FLY_MIN_SAVED_STEPS)) {
        return mk('walk', 2 + bestOut.fly.walkAfterFly, `往${DIR_HINT_ZH[bestOut.dir]}出门可飞`, null, {
          firstDir: bestOut.dir,
          firstHopId: bestOut.outNode.id,
          firstHopName: bestOut.outNode.name,
        });
      }
    }
  }

  if (walkHit) {
    const hopNode = reg.getNode(walkHit.firstHopId);
    return mk('walk', walkHit.hops, `往${DIR_HINT_ZH[walkHit.firstDir]}${walkHit.hops}步`, null, {
      firstDir: walkHit.firstDir,
      firstHopId: walkHit.firstHopId,
      ...(hopNode ? { firstHopName: hopNode.name } : {}),
    });
  }

  return mk('unreachable', -1, '暂未通路，需先寻前置信物');
}

function formatGuideSummary(route: TravelRoutePlan, npcName: string | null, hint?: string): string {
  return route.mode !== 'arrived'
    ? route.stepSummary
    : npcName
      ? `已抵达·点「${npcName}」`
      : hint
        ? `已抵达·${hint}`
        : '已抵达';
}

export function selectMapGuidance(
  state: GameState,
  reg: ContentRegistry,
  options?: { pinned?: PinnedGuideInput | null; activeGuideId?: string | null },
): MapGuidanceVM {
  const targets: MapGuidanceTarget[] = [];
  const add = (
    id: string,
    kind: MapGuidanceTarget['kind'],
    badge: MapGuidanceTarget['badge'],
    title: string,
    nodeId: string,
    npcId: string | null,
    npcName: string | null,
    hint?: string,
  ): void => {
    const route = nodeId ? planTravelRoute(state, nodeId, reg) : null;
    if (!route) return;
    targets.push({
      id,
      kind,
      badge,
      title,
      nodeId,
      nodeName: route.targetNodeName,
      npcId,
      npcName,
      ...(hint ? { hint } : {}),
      route,
      stepSummary: formatGuideSummary(route, npcName, hint),
    });
  };

  // P0: User-pinned target
  const pinned = options?.pinned;
  if (pinned) {
    add(
      pinned.id,
      'pin',
      '引',
      pinned.title,
      pinned.nodeId,
      pinned.npcId ?? null,
      pinned.npcId ? (reg.getNpc(pinned.npcId)?.name ?? null) : null,
      pinned.hint,
    );
  }

  // P1: Active or completed bounty
  const b = state.activeBounty;
  if (b) {
    const done = b.status === 'completed';
    const nodeId = done ? (reg.nodes.find((n) => n.npcs.includes(b.issuerNpcId))?.id ?? '') : b.targetNodeId;
    add(
      `bounty:${b.id}`,
      'bounty',
      '赏',
      done ? '交付领赏' : b.targetName,
      nodeId,
      done ? b.issuerNpcId : b.enemyId,
      done ? (reg.getNpc(b.issuerNpcId)?.name ?? '发榜人') : b.targetName,
      done ? '交付领赏' : `缉拿${b.targetName}`,
    );
  }

  // P2: Active rumors (newest first) backed by registry.rumorGuidesById
  for (let i = state.rumors.length - 1; i >= 0; i -= 1) {
    const rumor = state.rumors[i];
    if (!rumor || rumor.status === 'resolved') continue;
    const guide = reg.rumorGuidesById.get(rumor.id);
    const step =
      guide?.steps.find((s) => !s.when || evaluateCondition(state, s.when, reg)) ??
      guide?.steps[guide.steps.length - 1];
    if (!guide || !step) continue;
    const npcId = step.npc_id ?? null;
    add(`rumor:${rumor.id}`, 'rumor', '任', guide.title, step.node_id, npcId, npcId ? (reg.getNpc(npcId)?.name ?? null) : null, step.hint);
  }

  const active = targets.length
    ? (options?.activeGuideId ? targets.find((t) => t.id === options.activeGuideId) : undefined) ?? targets[0]!
    : null;
  return { targets, active };
}

export function selectQuickLandmarks(state: GameState, reg: ContentRegistry): QuickLandmarkVM[] {
  const findNpcHost = (pred: (npc: NpcDef) => boolean): [NodeDef, NpcDef] | null => {
    for (const node of reg.nodes) {
      for (const npc of getLivingStaticNodeNpcs(state, node, reg)) {
        if (pred(npc)) return [node, npc];
      }
    }
    return null;
  };
  const p = state.player;
  const track = p.morals >= reg.balance.character.righteous_morals_threshold ? 'righteous' : 'evil';
  const inn = reg.nodes.find((n) => n.rest_spot === 'inn');
  const rows: Array<[string, QuickLandmarkCategory, string, [NodeDef, NpcDef | null] | null]> = [
    [
      'lm_teacher',
      'teacher',
      p.teacherId ? '师父' : '武馆',
      (p.teacherId ? findNpcHost((n) => n.id === p.teacherId) : null) ??
        (p.sectId ? findNpcHost((n) => n.role_tag === 'teacher' && n.sect_id === p.sectId) : null) ??
        findNpcHost((n) => n.role_tag === 'teacher'),
    ],
    ['lm_bounty', 'bounty', track === 'righteous' ? '悬赏' : '暗榜', findNpcHost((n) => n.bounty_board === track)],
    ['lm_escort', 'escort', '护镖当铺', findNpcHost((n) => n.shop?.mode === 'both')],
    ['lm_pawn', 'pawn', '当铺', findNpcHost((n) => n.shop?.mode === 'pawn')],
    ['lm_inn', 'inn', '客栈', inn ? [inn, null] : null],
    ['lm_forge', 'forge', '剑炉', findNpcHost((n) => n.forge_smith === true)],
  ];
  const out: QuickLandmarkVM[] = [];
  for (const [id, category, label, pair] of rows) {
    if (!pair) continue;
    const route = planTravelRoute(state, pair[0].id, reg);
    if (route) {
      out.push({ id, category, label, nodeId: pair[0].id, nodeName: pair[0].name, npcId: pair[1]?.id ?? null, npcName: pair[1]?.name ?? null, route });
    }
  }
  return out;
}
