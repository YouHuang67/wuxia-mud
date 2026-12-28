import type { ContentRegistry, GenderId } from '@wuxia/content-schema';
import {
  selectSectAffinityHints,
  type CreateGameOptions,
  type GenderCode,
  type InnateStats,
} from '@wuxia/engine';
import React, { useState } from 'react';
import type { SaveSlotId, SlotSummary, UiPreferences } from '../platform/storage.js';

export interface CharacterCreateViewProps {
  registry: ContentRegistry;
  slotSummaries: readonly SlotSummary[];
  prefs: UiPreferences;
  noticeBanner: string | null;
  onStartNewGame: (options: CreateGameOptions) => Promise<void>;
  onLoadSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onImportWxm1: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
}

const STAT_META: ReadonlyArray<{
  key: keyof InnateStats;
  label: string;
  tag: string;
}> = [
  { key: 'str', label: '膂力', tag: '外攻·负重' },
  { key: 'agi', label: '敏捷', tag: '出手·身法' },
  { key: 'int', label: '悟性', tag: '参悟·拆招' },
  { key: 'bon', label: '根骨', tag: '气血·内息' },
];

export function isSectCompatibleWithGender(
  genderLock: GenderId | null | undefined,
  gender: GenderCode,
): boolean {
  if (!genderLock) return true;
  if (genderLock === 'male') return gender === 0;
  if (genderLock === 'female') return gender === 1;
  if (genderLock === 'unknown') return gender === 2;
  return true;
}

export function CharacterCreateView({
  registry,
  slotSummaries,
  prefs,
  noticeBanner,
  onStartNewGame,
  onLoadSlot,
  onImportWxm1,
}: CharacterCreateViewProps): React.JSX.Element {
  const charCfg = registry.balance.character;
  const minStat = charCfg.innate_stat_min;
  const maxStat = charCfg.innate_stat_max;
  const targetSum = charCfg.innate_stat_sum;

  const [name, setName] = useState('陆沉');
  const [gender, setGender] = useState<GenderCode>(0);
  const [innate, setInnate] = useState<InnateStats>({
    str: 20,
    agi: 20,
    int: 20,
    bon: 20,
  });
  const [seed, setSeed] = useState<number>(20261228);
  const [showCodeRestore, setShowCodeRestore] = useState(false);
  const [wxm1Input, setWxm1Input] = useState('');
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const currentSum = innate.str + innate.agi + innate.int + innate.bon;
  const remaining = targetSum - currentSum;

  const adjustStat = (key: keyof InnateStats, delta: number) => {
    setInnate((prev) => {
      const cur = prev[key];
      const nextVal = Math.max(minStat, Math.min(maxStat, cur + delta));
      const actualDelta = nextVal - cur;
      if (actualDelta === 0) return prev;

      const nextTotal = prev.str + prev.agi + prev.int + prev.bon + actualDelta;
      if (actualDelta > 0 && nextTotal > targetSum) {
        let borrowNeeded = nextTotal - targetSum;
        const copy: InnateStats = { ...prev, [key]: nextVal };
        const otherKeys = (['str', 'agi', 'int', 'bon'] as const).filter((k) => k !== key);
        for (const ok of otherKeys) {
          if (borrowNeeded <= 0) break;
          const spare = copy[ok] - minStat;
          if (spare > 0) {
            const take = Math.min(spare, borrowNeeded);
            copy[ok] -= take;
            borrowNeeded -= take;
          }
        }
        if (borrowNeeded > 0) return prev;
        return copy;
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const affinityHints = selectSectAffinityHints(innate, registry);
  const idealHints = affinityHints.filter((h) => {
    if (h.fit !== 'ideal') return false;
    const meta = registry.getSectMeta(h.sectId);
    return isSectCompatibleWithGender(meta?.gender_lock, gender);
  });
  const gateWarnings = affinityHints.filter((h) => {
    if (h.fit !== 'mismatch') return false;
    const meta = registry.getSectMeta(h.sectId);
    if (!meta?.hard_innate_gate) return false;
    return isSectCompatibleWithGender(meta.gender_lock, gender);
  });

  const validSaves = slotSummaries.filter((s) => s.status === 'ok');

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentSum !== targetSum) {
      setLocalMsg(`四维总和须为 ${targetSum}（当前 ${currentSum}）。`);
      return;
    }
    await onStartNewGame({
      name: name.trim() || '无名侠客',
      gender,
      innate,
      seed,
    });
  };

  return (
    <main
      className="overlay-sheet create-main"
      style={{ ['--font-size-body' as string]: `${prefs.fontSizeBody}px` }}
      data-testid="character-create-view"
    >
      <div style={{ marginBottom: '12px' }}>
        <div className="create-title">{registry.naming.world_title}</div>
        <div className="meta-sm">{registry.naming.starter_town.name} · 初涉江湖</div>
      </div>

      {noticeBanner || localMsg ? (
        <div className="span-damage meta-sm">{localMsg ?? noticeBanner}</div>
      ) : null}

      {validSaves.length > 0 ? (
        <section className="soft-card">
          {validSaves.map((slot) => (
            <div key={slot.slotId} className="row-between sub-note">
              <span>
                <strong>{slot.playerName}</strong> · {slot.locationName} · {slot.realmName}
              </span>
              <button
                type="button"
                className="overlay-inline-btn"
                data-testid={`resume-slot-${slot.slotId}`}
                onClick={() => void onLoadSlot(slot.slotId)}
              >
                续游
              </button>
            </div>
          ))}
        </section>
      ) : null}

      <form onSubmit={(e) => void handleStart(e)}>
        <div className="row-between" style={{ marginBottom: '10px', fontSize: '14px' }}>
          <div className="inline-row">
            <label htmlFor="hero-name-input" className="sub-note">
              名号
            </label>
            <input
              id="hero-name-input"
              type="text"
              maxLength={12}
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="hero-name-input"
              className="name-input"
            />
          </div>

          <div role="group" aria-label="性别选择" className="inline-row">
            {(
              [
                { code: 0 as GenderCode, label: '男' },
                { code: 1 as GenderCode, label: '女' },
                { code: 2 as GenderCode, label: '隐' },
              ] as const
            ).map((g) => (
              <button
                key={g.code}
                type="button"
                className={`chrome-action-btn${gender === g.code ? ' is-active' : ''}`}
                data-testid={`gender-btn-${g.code}`}
                onClick={() => setGender(g.code)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="row-between dim-sm">
          <span>
            先天禀赋 {currentSum}/{targetSum}
            {remaining > 0 ? `（余 ${remaining}）` : ''}
          </span>
          <div className="inline-row">
            {(
              [
                { label: '均衡', stats: { str: 20, agi: 20, int: 20, bon: 20 } },
                { label: '刚猛', stats: { str: 26, agi: 20, int: 14, bon: 20 } },
                { label: '轻灵', stats: { str: 16, agi: 22, int: 22, bon: 20 } },
                { label: '颖悟', stats: { str: 14, agi: 18, int: 28, bon: 20 } },
              ] as const
            ).map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="chrome-action-btn"
                onClick={() => setInnate(preset.stats)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="soft-card" style={{ padding: '4px 12px' }}>
          {STAT_META.map((st) => (
            <div key={st.key} className="stat-row">
              <div>
                <strong>{st.label}</strong> <span className="dim-sm">{st.tag}</span>
              </div>
              <div className="inline-row">
                <button
                  type="button"
                  className="chrome-action-btn"
                  disabled={innate[st.key] <= minStat}
                  aria-label={`减少${st.label}`}
                  data-testid={`stat-dec-${st.key}`}
                  onClick={() => adjustStat(st.key, -1)}
                >
                  −
                </button>
                <span data-testid={`stat-val-${st.key}`} className="stat-num">
                  {innate[st.key]}
                </span>
                <button
                  type="button"
                  className="chrome-action-btn"
                  disabled={innate[st.key] >= maxStat}
                  aria-label={`增加${st.label}`}
                  data-testid={`stat-inc-${st.key}`}
                  onClick={() => adjustStat(st.key, 1)}
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="meta-sm" style={{ marginBottom: '12px' }} data-testid="sect-affinity-section">
          {idealHints.length > 0 ? (
            <div className="span-heal" data-testid="sect-affinity-ideal">
              相契流派：{idealHints.map((h) => h.sectName).join('、')}
            </div>
          ) : (
            <div data-testid="sect-affinity-neutral">四维平正，百家武学皆可涉猎</div>
          )}
          {gateWarnings.map((w) => (
            <div key={w.sectId} className="dim-sm" data-testid={`sect-gate-warn-${w.sectId}`}>
              {w.hint}
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={currentSum !== targetSum}
          className="primary-ink-btn"
          data-testid="start-game-btn"
        >
          踏入江湖
        </button>

        <div className="row-between dim-sm" style={{ marginTop: '4px' }}>
          <button
            type="button"
            className="chrome-action-btn meta-sm"
            data-testid="toggle-wxm1-entry-btn"
            onClick={() => setShowCodeRestore((v) => !v)}
          >
            {showCodeRestore ? '收起密令' : '粘贴密令恢复'}
          </button>

          <button
            type="button"
            className="chrome-action-btn dim-sm"
            onClick={() => setSeed((s) => (s + 137) % 99999999)}
          >
            命数 {seed}
          </button>
        </div>
      </form>

      {showCodeRestore ? (
        <div className="soft-card">
          <textarea
            rows={2}
            value={wxm1Input}
            onChange={(e) => setWxm1Input(e.target.value)}
            placeholder="粘贴 WXM1.<载荷>.<校验> 江湖密令"
            aria-label="江湖密令输入框"
            data-testid="create-wxm1-textarea"
            className="code-textarea"
          />
          <button
            type="button"
            className="overlay-inline-btn"
            data-testid="create-wxm1-submit-btn"
            onClick={async () => {
              const res = await onImportWxm1(wxm1Input);
              if (!res.ok) setLocalMsg(res.message);
            }}
          >
            核验入局
          </button>
        </div>
      ) : null}
    </main>
  );
}
