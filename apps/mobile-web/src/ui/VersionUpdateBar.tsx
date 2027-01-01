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
import { bd, cb, dv, dvk, dvt, ib, ir, jn, pb, rb, sn, snt } from './CyclingTextControl.js';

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

  useEffect(() => {
    const sync = () => {
      const r = getPendingUpdateResult();
      if (r) { abortRef.current?.abort(); setUpdateState(r); }
    };
    sync();
    const off = subscribePendingUpdate(sync);
    return () => { off(); abortRef.current?.abort(); };
  }, []);

  const uSt = updateState.status;
  return dvt(
    'soft-card',
    tid,
    rb(
      dv('', bd('当前版本'), ' ', snt('sn', 'app-version-text', `v${getAppVersion()}`)),
      ir(
        uSt === 'ready' ? pb('立即切换', onRl, 'apply-update-btn', { a: true }) : null,
        pb(
          uSt === 'checking' ? '检查中…' : '检查更新',
          () => {
            if (uSt === 'checking') return;
            abortRef.current?.abort();
            const ctrl = (abortRef.current = new AbortController());
            setUpdateState({ status: 'checking', message: '正在检查更新…' });
            void checkForAppUpdate({ signal: ctrl.signal }).then((res) => {
              if (!ctrl.signal.aborted && res.status !== 'aborted') setUpdateState(res);
            });
          },
          'check-update-btn',
          { d: uSt === 'checking' },
        ),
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
  return jn([withName && slot.playerName, slot.sectName, slot.realmName, slot.locationName, slot.recoveredFromBackup && '已修复']);
}

export function formatSlotConfirmText(verb: '删除' | '覆盖', slot: SlotSummary): string {
  return `确认${verb}【${slot.slotLabel}】${slot.playerName ? `（${slot.playerName}）` : ''}？不可恢复。`;
}

export function WuxiaGuideBody({ raw }: { raw?: string }): React.JSX.Element {
  const txt = raw?.trim();
  return dvt(
    txt ? '' : 'dn',
    'help-guide-body',
    txt
      ? txt.split('\n\n').map((sec) => {
          const [title, ...lines] = sec.split('\n');
          return dvk(
            'soft-card gd-c',
            title!,
            dv('gd-h', title!),
            lines.map((line) => {
              const i = line.indexOf('|');
              const k = i >= 0 ? line.slice(0, i) : line;
              const v = i >= 0 ? line.slice(i + 1) : '';
              return dvk('gd-i', k, bd(k), v ? `：${v}` : null);
            }),
          );
        })
      : '玩法指南暂不可用。',
  );
}
