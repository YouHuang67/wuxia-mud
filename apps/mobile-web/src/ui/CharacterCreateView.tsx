import type { ContentRegistry, GenderId } from '@wuxia/content-schema';
import {
  selectSectAffinityHints,
  type CreateGameOptions,
  type GenderCode,
  type InnateStats,
} from '@wuxia/engine';
import { useState } from 'react';
import type React from 'react';
import type { SaveSlotId, SlotSummary, UiPreferences } from '../platform/storage.js';
import { useOverlayBackLayer } from './AppViewportShell.js';
import { bd, bn, cb, dm, dv, dvk, dvt, fr, ib, ir, pb, rb, sb, sn, snt } from './CyclingTextControl.js';
import { renderDirectConfirm } from './TwoStepConfirmPrompt.js';
import { VersionUpdateBar, WuxiaGuideBody, Wxm1ImportBox, formatSlotConfirmText, formatSlotSummaryLine } from './VersionUpdateBar.js';

export interface CharacterCreateViewProps {
  registry: ContentRegistry;
  slotSummaries: readonly SlotSummary[];
  prefs: UiPreferences;
  noticeBanner: string | null;
  booted?: boolean;
  onStartNewGame: (options: CreateGameOptions, targetSlotId?: SaveSlotId) => Promise<{ ok: boolean; message?: string } | void>;
  onLoadSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onImportWxm1: (rawCode: string, targetSlotId?: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onDeleteSlot?: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onReloadApp?: () => void;
}

const STAT_META: ReadonlyArray<readonly [keyof InnateStats, string, string]> = [
  ['str', '臂力', '伤害·格挡'],
  ['agi', '敏捷', '命中·脱战'],
  ['int', '悟性', '练功快·闪避'],
  ['bon', '根骨', '内力上限·后续气血'],
];

const PRESETS: ReadonlyArray<readonly [string, number, number, number, number]> = [
  ['均衡', 20, 20, 20, 20],
  ['刚猛', 26, 20, 14, 20],
  ['轻灵', 16, 22, 22, 20],
  ['高悟', 16, 18, 25, 21],
];

type SlotAction = (sid?: SaveSlotId) => Promise<{ ok: boolean; message?: string } | void>;
type PendingAct = null | readonly [0, SlotSummary] | readonly [1, SlotAction, SlotSummary | null];

export function isSectCompatibleWithGender(lock: GenderId | null | undefined, gender: GenderCode): boolean {
  return !lock || lock === (['male', 'female', 'unknown'] as const)[gender];
}

export function CharacterCreateView({
  registry,
  slotSummaries,
  prefs,
  noticeBanner,
  booted = true,
  onStartNewGame,
  onLoadSlot,
  onImportWxm1,
  onDeleteSlot,
  onReloadApp,
}: CharacterCreateViewProps): React.JSX.Element {
  const { innate_stat_min: minStat, innate_stat_max: maxStat, innate_stat_sum: targetSum } = registry.balance.character;
  const [name, setName] = useState('陆沉');
  const [gender, setGender] = useState<GenderCode>(0);
  const [innate, setInnate] = useState<InnateStats>({ str: 20, agi: 20, int: 20, bon: 20 });
  const [creatingNew, setCreatingNew] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showCodeRestore, setShowCodeRestore] = useState(false);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAct>(null);
  useOverlayBackLayer(showGuide, () => (setShowGuide(false), true));

  const titleHead = (sub: string, withGuide = false) =>
    dv(
      'rb gb',
      dv('', dv('ctt', registry.naming.world_title), dv('ms', `${registry.naming.starter_town.name} · ${sub}`)),
      withGuide ? cb('玩法指南', () => setShowGuide(true), 'entry-guide-btn', { c: 'gd-b' }) : null,
    );

  const validSaves: SlotSummary[] = [];
  const abnormalSaves: SlotSummary[] = [];
  if (booted) {
    for (const s of slotSummaries) {
      if (s.status === 'ok') validSaves.push(s);
      else if (s.status !== 'empty') abnormalSaves.push(s);
    }
    validSaves.sort((a, b) => (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0));
  }
  const firstEmpty = slotSummaries.find((s) => s.status === 'empty') ?? null;
  const isFull = slotSummaries.length > 0 && !firstEmpty;
  const showHub = validSaves.length > 0 && !creatingNew;

  const sum = innate.str + innate.agi + innate.int + innate.bon;
  const rem = targetSum - sum;
  const showErr = (r: { ok: boolean; message?: string } | void) => {
    if (r && !r.ok && r.message) setLocalMsg(r.message);
  };
  const reset = (nextCreate?: boolean) => {
    if (nextCreate !== undefined) setCreatingNew(nextCreate);
    setLocalMsg(null);
    setPending(null);
  };
  const loadSlot = (id: SaveSlotId) => {
    setLocalMsg(null);
    void onLoadSlot(id).then(showErr);
  };
  const adjustStat = (key: keyof InnateStats, d: number) =>
    setInnate((p) => {
      if (d > 0 && p.str + p.agi + p.int + p.bon >= targetSum) return p;
      const v = Math.max(minStat, Math.min(maxStat, p[key] + d));
      return v === p[key] ? p : { ...p, [key]: v };
    });

  const runOrPick = (run: SlotAction) => {
    setLocalMsg(null);
    if (!isFull) return void run().then(showErr);
    if (!slotSummaries.some((s) => s.status !== 'future_locked')) return setLocalMsg('高版本不可覆盖。');
    setPending([1, run, null]);
  };

  const delBtn = (slot: SlotSummary) =>
    onDeleteSlot
      ? ib('删除', () => { setLocalMsg(null); setPending([0, slot]); }, `delete-slot-${slot.slotId}`, { c: 'span-damage ds' })
      : null;

  const statBtn = (key: keyof InnateStats, lb: string, d: number, dis: boolean) =>
    cb(d < 0 ? '−' : '+', () => adjustStat(key, d), `stat-${d < 0 ? 'dec' : 'inc'}-${key}`, { d: dis, al: `${d < 0 ? '减少' : '增加'}${lb}` });

  const okGen = (id: string) => isSectCompatibleWithGender(registry.getSectMeta(id)?.gender_lock, gender);
  const hints = !booted || showHub ? [] : selectSectAffinityHints(innate, registry);
  const idealHints = hints.filter((h) => h.fit === 'ideal' && okGen(h.sectId));
  const gateWarnings = hints.filter((h) => h.fit === 'mismatch' && registry.getSectMeta(h.sectId)?.hard_innate_gate && okGen(h.sectId));

  const [primary, ...others] = validSaves;
  const slotHead = (slot: SlotSummary) => dv('', sn('ds', `【${slot.slotLabel}】`), ' ', bd(slot.playerName));
  const impLabel = showCodeRestore ? '收起导入' : '导入存档码';

  const isDel = pending?.[0] === 0;
  const confirmSlot = isDel ? pending[1] : pending?.[0] === 1 ? pending[2] : null;
  const actVerb = isDel ? '删除' : '覆盖';
  const confirmNode = confirmSlot
    ? renderDirectConfirm(
        isDel ? 'entry-delete-slot' : 'entry-overwrite-confirm',
        [formatSlotConfirmText(actVerb, confirmSlot), '取消', `确认${actVerb}`],
        () => setPending(null),
        () => {
          const act = pending;
          setPending(null);
          if (act?.[0] === 0) void onDeleteSlot?.(act[1].slotId).then((r) => setLocalMsg(r.message));
          else if (act?.[2]) void act[1](act[2].slotId).then(showErr);
        },
      )
    : null;

  const slotRow = (slot: SlotSummary, info: React.ReactNode, act: React.ReactNode) =>
    dvk('cl-row', slot.slotId, dv('sh-inf', info), act);
  const abnormalRows = abnormalSaves.map((slot) =>
    slotRow(
      slot,
      fr(bd(slot.slotLabel), dv('span-damage ds', slot.warningMessage ?? '存档异常')),
      slot.status === 'corrupt' ? delBtn(slot) : null,
    ),
  );
  const bannerMsg = localMsg ?? noticeBanner;

  return (
    <main
      className="osh cm"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      data-testid={booted ? 'character-create-view' : 'entry-booting-view'}
    >
      {!booted
        ? fr(titleHead('江湖初启'), dvt('dn', 'entry-booting-hint', '读取本地存档…'))
        : showGuide
          ? fr(dv('rb gb', dv('ctt', '玩法指南'), cb('← 返回', () => setShowGuide(false), 'entry-guide-back-btn')), <WuxiaGuideBody />)
          : fr(
              showHub && primary
                ? titleHead(`本地存档 ${validSaves.length}/${slotSummaries.length || 4}`, true)
                : validSaves.length > 0
                  ? dv(
                      'rb gb',
                      dv('', dv('ctt', '新建侠客'), dvt('ds', 'create-target-slot-hint', firstEmpty ? `存入【${firstEmpty.slotLabel}】` : '4 档已满，踏入时选档覆盖')),
                      ir(cb('指南', () => setShowGuide(true), 'entry-guide-btn', { c: 'gd-b' }), cb('← 返回选档', () => reset(false), 'back-to-slot-hub-btn')),
                    )
                  : titleHead('初涉江湖', true),
              bannerMsg ? dv(`${bannerMsg.startsWith('已') ? 'span-heal' : 'span-damage'} ms gb`, bannerMsg) : null,
              showHub && primary
                ? dvt(
                    '',
                    'entry-save-hub',
                    dvt(
                      'soft-card',
                      'entry-primary-save-card',
                      rb(slotHead(primary), delBtn(primary)),
                      sb(formatSlotSummaryLine(primary)),
                      bn('pi-b gt', '继续江湖', () => loadSlot(primary.slotId), `resume-slot-${primary.slotId}`),
                    ),
                    others.length > 0 || abnormalSaves.length > 0
                      ? dv(
                          'soft-card pf-cd',
                          others.map((slot) =>
                            slotRow(
                              slot,
                              fr(slotHead(slot), dm(formatSlotSummaryLine(slot))),
                              ir(pb('继续', () => loadSlot(slot.slotId), `resume-slot-${slot.slotId}`), delBtn(slot)),
                            ),
                          ),
                          abnormalRows,
                        )
                      : null,
                    pending?.[0] === 0 ? confirmNode : null,
                    dv(
                      'cdr gb',
                      pb('+ 新建侠客', () => { setShowCodeRestore(false); reset(true); }, 'entry-new-character-btn'),
                      pb(impLabel, () => { setShowCodeRestore((v) => !v); setPending(null); }, 'toggle-wxm1-entry-btn'),
                    ),
                  )
                : fr(
                    abnormalSaves.length > 0 ? dvt('soft-card pf-cd', 'entry-abnormal-saves', abnormalRows) : null,
                    pending?.[0] === 0 ? confirmNode : null,
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (sum !== targetSum) return setLocalMsg(`属性和须为 ${targetSum}（当前 ${sum}）`);
                        runOrPick((sid) => onStartNewGame({ name: name.trim() || '无名侠客', gender, innate, seed: 20261228 }, sid));
                      }}
                    >
                      {dv(
                        'rb gb',
                        ir(
                          <label htmlFor="hero-name-input" className="sn">侠名</label>,
                          <input id="hero-name-input" type="text" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} data-testid="hero-name-input" className="ni" />,
                        ),
                        <div role="group" aria-label="性别选择" className="ir">
                          {(['男', '女', '隐'] as const).map((lb, idx) => cb(lb, () => setGender(idx as GenderCode), `gender-btn-${idx}`, { a: gender === idx, k: idx }))}
                        </div>,
                      )}

                      {dv(
                        'rb ds',
                        sn('', `属性 ${sum}/${targetSum}${rem > 0 ? `（余${rem}）` : '（满）'}`),
                        ir(PRESETS.map(([lb, str, agi, int, bon]) => cb(lb, () => setInnate({ str, agi, int, bon }), undefined, { k: lb }))),
                      )}

                      {dv(
                        'soft-card pf-cd',
                        STAT_META.map(([key, lb, tag]) =>
                          dvk(
                            'sr',
                            key,
                            dv('', bd(lb), ' ', sn('ds', tag)),
                            ir(statBtn(key, lb, -1, innate[key] <= minStat), snt('snu', `stat-val-${key}`, innate[key]), statBtn(key, lb, 1, innate[key] >= maxStat || rem <= 0)),
                          ),
                        ),
                      )}

                      {dvt(
                        'ms gb',
                        'sect-affinity-section',
                        idealHints.length > 0
                          ? dvt('span-heal', 'sect-affinity-ideal', `推荐门派：${idealHints.map((h) => h.sectName).join('、')}`)
                          : dvt('', 'sect-affinity-neutral', '均衡，各门派皆宜'),
                        gateWarnings.map((w) => dvk('ds', w.sectId, snt('', `sect-gate-warn-${w.sectId}`, w.hint))),
                        gender !== 0 ? dvt('ds', 'gender-sect-hint', '注：八卦门仅收男弟子，花间阁仅收女弟子') : null,
                      )}

                      <button type="submit" disabled={sum !== targetSum} className="pi-b" data-testid="start-game-btn">
                        踏入江湖
                      </button>
                    </form>,
                    dv('rb ds gt', cb(impLabel, () => setShowCodeRestore((v) => !v), 'toggle-wxm1-entry-btn', { c: 'ms' })),
                  ),
              showCodeRestore ? (
                <Wxm1ImportBox
                  inId="create-wxm1-textarea"
                  okId="create-wxm1-submit-btn"
                  al="存档码输入框"
                  onCode={(code) => (code.trim() ? runOrPick((sid) => onImportWxm1(code, sid)) : setLocalMsg('请粘贴存档码。'))}
                />
              ) : null,
              pending?.[0] === 1
                ? dvt(
                    'soft-card',
                    'entry-overwrite-slot-picker',
                    rb(bd('4 档已满，请选覆盖档位'), cb('取消', () => setPending(null), 'cancel-overwrite-picker-btn', { c: 'ds' })),
                    dv(
                      'rw gt',
                      slotSummaries.map((slot) => {
                        const locked = slot.status === 'future_locked';
                        return pb(
                          locked ? `${slot.slotLabel}(高版本)` : `${slot.slotLabel}${slot.playerName ? `·${slot.playerName}` : ''}`,
                          () => setPending([1, pending[1], slot]),
                          `pick-overwrite-slot-${slot.slotId}`,
                          { d: locked, a: pending[2]?.slotId === slot.slotId, k: slot.slotId },
                        );
                      }),
                    ),
                    confirmNode,
                  )
                : null,
              <VersionUpdateBar tid="entry-version-card" onRl={onReloadApp} />,
            )}
    </main>
  );
}
