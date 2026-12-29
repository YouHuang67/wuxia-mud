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

export interface CharacterCreateViewProps {
  registry: ContentRegistry;
  slotSummaries: readonly SlotSummary[];
  prefs: UiPreferences;
  noticeBanner: string | null;
  onStartNewGame: (options: CreateGameOptions) => Promise<void>;
  onLoadSlot: (slotId: SaveSlotId) => Promise<{ ok: boolean; message: string }>;
  onImportWxm1: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
}

const STAT_META: ReadonlyArray<readonly [keyof InnateStats, string, string]> = [
  ['str', '膂力', '外攻·负重'],
  ['agi', '敏捷', '出手·身法'],
  ['int', '悟性', '参悟·拆招'],
  ['bon', '根骨', '气血·内息'],
];

const PRESETS: ReadonlyArray<readonly [string, InnateStats]> = [
  ['均衡', { str: 20, agi: 20, int: 20, bon: 20 }],
  ['刚猛', { str: 26, agi: 20, int: 14, bon: 20 }],
  ['轻灵', { str: 16, agi: 22, int: 22, bon: 20 }],
  ['颖悟', { str: 14, agi: 18, int: 28, bon: 20 }],
];

export function isSectCompatibleWithGender(
  lock: GenderId | null | undefined,
  gender: GenderCode,
): boolean {
  if (!lock) return true;
  return (lock === 'male' && gender === 0) || (lock === 'female' && gender === 1) || (lock === 'unknown' && gender === 2);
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
  const { innate_stat_min: minStat, innate_stat_max: maxStat, innate_stat_sum: targetSum } =
    registry.balance.character;

  const [name, setName] = useState('陆沉');
  const [gender, setGender] = useState<GenderCode>(0);
  const [innate, setInnate] = useState<InnateStats>({ str: 20, agi: 20, int: 20, bon: 20 });
  const [seed, setSeed] = useState<number>(20261228);
  const [showCodeRestore, setShowCodeRestore] = useState(false);
  const [wxm1Input, setWxm1Input] = useState('');
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const currentSum = innate.str + innate.agi + innate.int + innate.bon;
  const remaining = targetSum - currentSum;

  const adjustStat = (key: keyof InnateStats, delta: number) => {
    setInnate((prev) => {
      const nextVal = Math.max(minStat, Math.min(maxStat, prev[key] + delta));
      const diff = nextVal - prev[key];
      if (diff === 0) return prev;
      const nextTotal = prev.str + prev.agi + prev.int + prev.bon + diff;
      if (diff > 0 && nextTotal > targetSum) {
        let need = nextTotal - targetSum;
        const copy: InnateStats = { ...prev, [key]: nextVal };
        for (const ok of ['str', 'agi', 'int', 'bon'] as const) {
          if (ok === key || need <= 0) continue;
          const take = Math.min(Math.max(0, copy[ok] - minStat), need);
          copy[ok] -= take;
          need -= take;
        }
        return need > 0 ? prev : copy;
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const hints = selectSectAffinityHints(innate, registry);
  const idealHints = hints.filter(
    (h) => h.fit === 'ideal' && isSectCompatibleWithGender(registry.getSectMeta(h.sectId)?.gender_lock, gender),
  );
  const gateWarnings = hints.filter((h) => {
    const meta = registry.getSectMeta(h.sectId);
    return h.fit === 'mismatch' && Boolean(meta?.hard_innate_gate) && isSectCompatibleWithGender(meta?.gender_lock, gender);
  });

  const validSaves = slotSummaries.filter((s) => s.status === 'ok');

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentSum !== targetSum) {
      setLocalMsg(`四维总和须为 ${targetSum}（当前 ${currentSum}）。`);
      return;
    }
    await onStartNewGame({ name: name.trim() || '无名侠客', gender, innate, seed });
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
            {(['男', '女', '隐'] as const).map((lb, idx) => (
              <button
                key={idx}
                type="button"
                className={`chrome-action-btn${gender === idx ? ' is-active' : ''}`}
                data-testid={`gender-btn-${idx}`}
                onClick={() => setGender(idx as GenderCode)}
              >
                {lb}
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
            {PRESETS.map(([lb, stats]) => (
              <button key={lb} type="button" className="chrome-action-btn" onClick={() => setInnate(stats)}>
                {lb}
              </button>
            ))}
          </div>
        </div>

        <div className="soft-card" style={{ padding: '4px 12px' }}>
          {STAT_META.map(([key, label, tag]) => (
            <div key={key} className="stat-row">
              <div>
                <strong>{label}</strong> <span className="dim-sm">{tag}</span>
              </div>
              <div className="inline-row">
                <button
                  type="button"
                  className="chrome-action-btn"
                  disabled={innate[key] <= minStat}
                  aria-label={`减少${label}`}
                  data-testid={`stat-dec-${key}`}
                  onClick={() => adjustStat(key, -1)}
                >
                  −
                </button>
                <span data-testid={`stat-val-${key}`} className="stat-num">
                  {innate[key]}
                </span>
                <button
                  type="button"
                  className="chrome-action-btn"
                  disabled={innate[key] >= maxStat}
                  aria-label={`增加${label}`}
                  data-testid={`stat-inc-${key}`}
                  onClick={() => adjustStat(key, 1)}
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
