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
import { bd, cb, dv, dvk, dvt, ib, pb, sn, snt } from './CyclingTextControl.js';
import { renderDirectConfirm } from './TwoStepConfirmPrompt.js';
import { VersionUpdateBar, Wxm1ImportBox, formatSlotConfirmText, formatSlotSummaryLine } from './VersionUpdateBar.js';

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
  ['agi', '敏捷', '命中·先手'],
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
type PendingAct = null | { k: 'del'; slot: SlotSummary } | { k: 'ov'; run: SlotAction; sel: SlotSummary | null };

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
  const [showCodeRestore, setShowCodeRestore] = useState(false);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAct>(null);

  const titleHead = (sub: string) =>
    dv('gap-b', dv('create-title', registry.naming.world_title), dv('meta-sm', `${registry.naming.starter_town.name} · ${sub}`));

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

  const currentSum = innate.str + innate.agi + innate.int + innate.bon;
  const remaining = targetSum - currentSum;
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
    setPending({ k: 'ov', run, sel: null });
  };

  const delBtn = (slot: SlotSummary) =>
    onDeleteSlot
      ? ib('删除', () => { setLocalMsg(null); setPending({ k: 'del', slot }); }, `delete-slot-${slot.slotId}`, { c: 'span-damage dim-sm' })
      : null;

  const statBtn = (key: keyof InnateStats, lb: string, d: number, dis: boolean) => (
    <button type="button" className="chrome-action-btn" disabled={dis} aria-label={`${d < 0 ? '减少' : '增加'}${lb}`} data-testid={`stat-${d < 0 ? 'dec' : 'inc'}-${key}`} onClick={() => adjustStat(key, d)}>
      {d < 0 ? '−' : '+'}
    </button>
  );

  const okGen = (id: string) => isSectCompatibleWithGender(registry.getSectMeta(id)?.gender_lock, gender);
  const hints = !booted || showHub ? [] : selectSectAffinityHints(innate, registry);
  const idealHints = hints.filter((h) => h.fit === 'ideal' && okGen(h.sectId));
  const gateWarnings = hints.filter((h) => h.fit === 'mismatch' && registry.getSectMeta(h.sectId)?.hard_innate_gate && okGen(h.sectId));

  const [primary, ...others] = validSaves;
  const slotHead = (slot: SlotSummary) => dv('', sn('dim-sm', `【${slot.slotLabel}】`), ' ', bd(slot.playerName));
  const impLabel = showCodeRestore ? '收起导入' : '导入存档码';

  const isDel = pending?.k === 'del';
  const confirmSlot = isDel ? pending.slot : pending?.k === 'ov' ? pending.sel : null;
  const actVerb = isDel ? '删除' : '覆盖';
  const confirmNode = confirmSlot
    ? renderDirectConfirm(
        isDel ? 'entry-delete-slot' : 'entry-overwrite-confirm',
        [formatSlotConfirmText(actVerb, confirmSlot), '取消', `确认${actVerb}`],
        () => setPending(null),
        () => {
          const act = pending;
          setPending(null);
          if (act?.k === 'del') void onDeleteSlot?.(act.slot.slotId).then((r) => setLocalMsg(r.message));
          else if (act?.sel) void act.run(act.sel.slotId).then(showErr);
        },
      )
    : null;

  const slotRow = (slot: SlotSummary, info: React.ReactNode, act: React.ReactNode) =>
    dvk('compact-list-row', slot.slotId, dv('shop-item-info', info), act);

  return (
    <main
      className="overlay-sheet create-main"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      data-testid={booted ? 'character-create-view' : 'entry-booting-view'}
    >
      {!booted ? (
        <>
          {titleHead('江湖初启')}
          {dvt('dim-note', 'entry-booting-hint', '读取本地存档…')}
        </>
      ) : (
        <>
          {showHub && primary
            ? titleHead(`本地存档 ${validSaves.length}/${slotSummaries.length || 4}`)
            : validSaves.length > 0
              ? dv(
                  'row-between gap-b',
                  dv('', dv('create-title', '新建侠客'), dvt('dim-sm', 'create-target-slot-hint', firstEmpty ? `存入【${firstEmpty.slotLabel}】` : '4 档已满，踏入时选档覆盖')),
                  cb('← 返回选档', () => reset(false), 'back-to-slot-hub-btn'),
                )
              : titleHead('初涉江湖')}

          {noticeBanner || localMsg ? dv('span-damage meta-sm gap-b', localMsg ?? noticeBanner) : null}

          {showHub && primary ? (
            dvt(
              '',
              'entry-save-hub',
              dvt(
                'soft-card',
                'entry-primary-save-card',
                dv('row-between', slotHead(primary), delBtn(primary)),
                dv('sub-note', formatSlotSummaryLine(primary)),
                <button type="button" className="primary-ink-btn gap-t" data-testid={`resume-slot-${primary.slotId}`} onClick={() => loadSlot(primary.slotId)}>
                  继续江湖
                </button>,
              ),
              others.length > 0 || abnormalSaves.length > 0
                ? dv(
                    'soft-card pref-seg-card',
                    others.map((slot) =>
                      slotRow(
                        slot,
                        <>{slotHead(slot)}{dv('dim-sm', formatSlotSummaryLine(slot))}</>,
                        dv('inline-row', pb('继续', () => loadSlot(slot.slotId), `resume-slot-${slot.slotId}`), delBtn(slot)),
                      ),
                    ),
                    abnormalSaves.map((slot) =>
                      slotRow(
                        slot,
                        <>{bd(slot.slotLabel)}{dv('span-damage dim-sm', slot.warningMessage ?? '存档异常')}</>,
                        slot.status === 'corrupt' ? delBtn(slot) : null,
                      ),
                    ),
                  )
                : null,
              pending?.k === 'del' ? confirmNode : null,
              dv(
                'combat-deck-row gap-b',
                pb('+ 新建侠客', () => { setShowCodeRestore(false); reset(true); }, 'entry-new-character-btn'),
                pb(impLabel, () => { setShowCodeRestore((v) => !v); setPending(null); }, 'toggle-wxm1-entry-btn'),
              ),
            )
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (currentSum !== targetSum) return setLocalMsg(`属性和须为 ${targetSum}（当前 ${currentSum}）`);
                  runOrPick((sid) => onStartNewGame({ name: name.trim() || '无名侠客', gender, innate, seed: 20261228 }, sid));
                }}
              >
                {dv(
                  'row-between gap-b',
                  dv(
                    'inline-row',
                    <label htmlFor="hero-name-input" className="sub-note">侠名</label>,
                    <input id="hero-name-input" type="text" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} data-testid="hero-name-input" className="name-input" />,
                  ),
                  <div role="group" aria-label="性别选择" className="inline-row">
                    {(['男', '女', '隐'] as const).map((lb, idx) => cb(lb, () => setGender(idx as GenderCode), `gender-btn-${idx}`, { a: gender === idx, k: idx }))}
                  </div>,
                )}

                {dv(
                  'row-between dim-sm',
                  sn('', `初始属性 ${currentSum}/${targetSum}${remaining > 0 ? `（余 ${remaining}）` : '（已满）'}`),
                  dv('inline-row', PRESETS.map(([lb, str, agi, int, bon]) => cb(lb, () => setInnate({ str, agi, int, bon }), undefined, { k: lb }))),
                )}

                {dv(
                  'soft-card pref-seg-card',
                  STAT_META.map(([key, lb, tag]) =>
                    dvk(
                      'stat-row',
                      key,
                      dv('', bd(lb), ' ', sn('dim-sm', tag)),
                      dv('inline-row', statBtn(key, lb, -1, innate[key] <= minStat), snt('stat-num', `stat-val-${key}`, innate[key]), statBtn(key, lb, 1, innate[key] >= maxStat || remaining <= 0)),
                    ),
                  ),
                )}

                {dvt(
                  'meta-sm gap-b',
                  'sect-affinity-section',
                  idealHints.length > 0
                    ? dvt('span-heal', 'sect-affinity-ideal', `推荐门派：${idealHints.map((h) => h.sectName).join('、')}`)
                    : dvt('', 'sect-affinity-neutral', '均衡，各门派皆宜'),
                  gateWarnings.map((w) => dvk('dim-sm', w.sectId, snt('', `sect-gate-warn-${w.sectId}`, w.hint))),
                  gender !== 0 ? dvt('dim-sm', 'gender-sect-hint', '注：八卦门仅收男弟子，花间阁仅收女弟子') : null,
                )}

                <button type="submit" disabled={currentSum !== targetSum} className="primary-ink-btn" data-testid="start-game-btn">
                  踏入江湖
                </button>
              </form>

              {dv('row-between dim-sm gap-t', cb(impLabel, () => setShowCodeRestore((v) => !v), 'toggle-wxm1-entry-btn', { c: 'meta-sm' }))}
            </>
          )}

          {showCodeRestore ? (
            <Wxm1ImportBox
              inputTestId="create-wxm1-textarea"
              submitTestId="create-wxm1-submit-btn"
              ariaLabel="存档码输入框"
              onImportCode={(code) => (code.trim() ? runOrPick((sid) => onImportWxm1(code, sid)) : setLocalMsg('请粘贴存档码。'))}
            />
          ) : null}

          {pending?.k === 'ov'
            ? dvt(
                'soft-card',
                'entry-overwrite-slot-picker',
                dv('row-between', bd('4 档已满，请选覆盖档位'), cb('取消', () => setPending(null), 'cancel-overwrite-picker-btn', { c: 'dim-sm' })),
                dv(
                  'row-wrap gap-t',
                  slotSummaries.map((slot) => {
                    const locked = slot.status === 'future_locked';
                    return pb(
                      locked ? `${slot.slotLabel}(高版本)` : `${slot.slotLabel}${slot.playerName ? `·${slot.playerName}` : ''}`,
                      () => setPending({ ...pending, sel: slot }),
                      `pick-overwrite-slot-${slot.slotId}`,
                      { d: locked, a: pending.sel?.slotId === slot.slotId, k: slot.slotId },
                    );
                  }),
                ),
                confirmNode,
              )
            : null}

          <VersionUpdateBar cardTestId="entry-version-card" onReloadApp={onReloadApp} />
        </>
      )}
    </main>
  );
}
