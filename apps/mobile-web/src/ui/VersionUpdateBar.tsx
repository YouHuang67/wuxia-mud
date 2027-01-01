import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { SlotSummary } from '../platform/storage.js';
import {
  checkForAppUpdate,
  consumeJustUpdatedVersion,
  getAppVersion,
  getPendingUpdateResult,
  reloadForAppUpdate,
  subscribePendingUpdate,
  type UpdateCheckStatus,
} from '../platform/updateCheck.js';
import { bd, cb, dv, dvk, dvt, ib, ir, pb, rb, sn, snt } from './CyclingTextControl.js';

export interface AppUpdateBannerProps {
  ic?: boolean;
  onRl?: () => void;
}

export function AppUpdateBanner({
  ic = false,
  onRl = reloadForAppUpdate,
}: AppUpdateBannerProps): React.JSX.Element | null {
  const [st, setSt] = useState<0 | 1 | 2>(() => (getPendingUpdateResult() ? 1 : 0));
  const [updated, setUpdated] = useState(() => consumeJustUpdatedVersion() !== null);

  useEffect(() => {
    const sync = () => {
      if (getPendingUpdateResult()) setSt((v) => (v === 2 ? 2 : 1));
    };
    sync();
    return subscribePendingUpdate(sync);
  }, []);

  if (st !== 1 && !updated) return null;

  return (
    <div role="status" className="ub rb" data-testid="app-update-banner">
      {sn(
        st === 1 && ic ? 'span-accent' : 'span-heal',
        st === 1
          ? ic
            ? '新版已就绪，战后可刷新'
            : '新版本已下载完成'
          : `已更新至 v${getAppVersion()}（存档已保留）`,
      )}
      {st === 1
        ? ir(!ic ? pb('立即刷新', onRl, 'banner-reload-update-btn', { a: true }) : null, cb('稍后', () => setSt(2), 'banner-dismiss-update-btn', { c: 'sn' }))
        : cb('知道了', () => setUpdated(false), 'banner-dismiss-updated-btn')}
    </div>
  );
}

export interface VersionUpdateBarProps {
  tid: string;
  ic?: boolean;
  onRl?: () => void;
}

export function VersionUpdateBar({
  tid,
  ic = false,
  onRl = reloadForAppUpdate,
}: VersionUpdateBarProps): React.JSX.Element {
  const [updateState, setUpdateState] = useState<{ status: UpdateCheckStatus; message: string }>(
    () => getPendingUpdateResult() ?? { status: 'idle', message: '' },
  );
  const abortRef = useRef<AbortController | null>(null);

  const abort = () => abortRef.current?.abort();

  useEffect(() => {
    const sync = () => {
      const r = getPendingUpdateResult();
      if (r) { abort(); setUpdateState(r); }
    };
    sync();
    const off = subscribePendingUpdate(sync);
    return () => { off(); abort(); };
  }, []);

  const handleCheck = () => {
    if (updateState.status === 'checking') return;
    abort();
    const ctrl = (abortRef.current = new AbortController());
    setUpdateState({ status: 'checking', message: '正在检查更新…' });
    void checkForAppUpdate({ signal: ctrl.signal }).then((res) => {
      if (!ctrl.signal.aborted && res.status !== 'aborted') setUpdateState(res);
    });
  };

  const uSt = updateState.status;
  return dvt(
    'soft-card',
    tid,
    rb(
      dv('', bd('当前版本'), ' ', snt('sn', 'app-version-text', `v${getAppVersion()}`)),
      ir(
        uSt === 'ready' ? pb('立即切换', onRl, 'apply-update-btn', { a: true }) : null,
        pb(uSt === 'checking' ? '检查中…' : '检查更新', handleCheck, 'check-update-btn', { d: uSt === 'checking' }),
      ),
    ),
    updateState.message ? (
      <div
        role="status"
        className={`sn gt${uSt === 'ready' ? ' span-heal' : uSt === 'error' ? ' span-damage' : ''}`}
        data-testid="update-status-text"
      >
        {updateState.message}
        {uSt === 'ready' && ic ? '（当前战局已实时存盘）' : null}
      </div>
    ) : null,
  );
}

export interface Wxm1ImportBoxProps {
  inId: string;
  okId: string;
  al: string;
  onCode: (code: string) => void;
  onFile?: (jsonText: string) => void;
}

export function Wxm1ImportBox({
  inId,
  okId,
  al,
  onCode,
  onFile,
}: Wxm1ImportBoxProps): React.JSX.Element {
  const [val, setVal] = useState('');
  const submitBtn = ib('读取存档', () => onCode(val), okId);
  return dv(
    'soft-card',
    <textarea
      rows={2}
      className="cd-ta"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      placeholder="粘贴之前复制的存档码"
      aria-label={al}
      data-testid={inId}
    />,
    onFile
      ? rb(
          <label className="ol-b">
            从文件导入
            <input
              type="file"
              accept=".json,application/json"
              data-testid="import-json-input"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  onFile(file.size > 2_097_152 ? '' : await file.text());
                } catch {
                  onFile('');
                } finally {
                  e.target.value = '';
                }
              }}
            />
          </label>,
          submitBtn,
        )
      : submitBtn,
  );
}

export function formatSlotSummaryLine(slot: SlotSummary, withName = false): string {
  return [withName ? slot.playerName : '', slot.sectName, slot.realmName, slot.locationName, slot.recoveredFromBackup ? '已修复' : '']
    .filter(Boolean)
    .join(' · ');
}

export function formatSlotConfirmText(verb: '删除' | '覆盖', slot: SlotSummary): string {
  return `确认${verb}【${slot.slotLabel}】${slot.playerName ? `（${slot.playerName}）` : ''}？不可恢复。`;
}

const GUIDE_RAW = `一 · 四维属性与资历
臂力|加攻伤招架（基本拳脚每10级+1）
敏捷|加命中脱战（基本轻功每10级+1）
悟性|加速练功闪避（读书识字每10级+1）
根骨|抬内力与血限（基本内功每10级+1）
经验/潜能/银两|经验定武功上限；潜能请教练武；银两买药识字铸兵
道德/福缘/年岁|道德≥128正道、<128暗榜；福缘助学武；年岁真时增，高境驻颜

二 · 基本功与门派武学
威力公式|最终威力 = 门派武功 + 对应基本功 ÷ 2，半数加战力与血内上限
请教与自练|向师父请教不卡基本功；自练、耗潜能练与实战进度不超基本功
门派与散人|拜六派或读秘籍自立「逍遥散人」；胜现任师父出师可升拜或改投他派，旧武学保留

三 · 打坐修内与气血上限
怎么开内力|「武学」装门派/武馆内功（仅基本内功不能打坐），「休整→打坐修内」一键冲满
内力涨血限|气血上限 = 100 + 内力上限 ÷ 4 + 年龄加成，解锁绝招与自练
如何抬上限|随内功、基本内功、经验、年岁根骨升，满后升内功或攒经验

四 · 加力与内力增伤诀窍
什么是加力|出招耗内增伤，最高「内功有效等级 ÷ 2」
隐藏诀窍|加力 > 0（低档亦可）把剩余内力 ÷20（上限 +150）灌入伤害；设 0 无效
兵刃与空手|持兵刃加力折算 ÷6，低档蹭内力留内放绝招；空手吃满加力爆发高

五 · 战斗、疗伤与挂机
绝招与说明|绝招带「绝」标，点虚线招看缺项，顶栏「说明」查本战招式
外伤与内伤|血少外伤（休整/吃药）；血限降内伤（运功疗伤、金创药或客栈）
切磋与决斗|切磋战后复原且涨经验与武功进度，越级破防感悟更深，亦涨潜能；决斗分生死、胜恶徒赏丰
挂机增长|在线离线真时涨经验潜能银两，装内功与高悟性加速（离线不限时）

六 · 多档存档与热更新
独立多档|本机4独立角色互不覆盖，「更多」切角；换机用存档码；新版顶栏提示刷新`;

export function WuxiaGuideBody(): React.JSX.Element {
  return dvt(
    '',
    'help-guide-body',
    GUIDE_RAW.split('\n\n').map((sec) => {
      const [title, ...lines] = sec.split('\n');
      return dvk(
        'soft-card gd-c',
        title!,
        dv('gd-h', title!),
        lines.map((line) => {
          const [k, v] = line.split('|');
          return dvk('gd-i', k!, bd(k!), `：${v}`);
        }),
      );
    }),
  );
}
