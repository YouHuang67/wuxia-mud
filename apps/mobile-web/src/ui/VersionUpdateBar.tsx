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
import { bd, cb, dv, dvt, ib, pb, sn, snt } from './CyclingTextControl.js';

export interface AppUpdateBannerProps {
  inCombat?: boolean;
  onReloadApp?: () => void;
}

export function AppUpdateBanner({
  inCombat = false,
  onReloadApp = reloadForAppUpdate,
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
    <div role="status" className="update-banner row-between" data-testid="app-update-banner">
      {sn(
        st === 1 && inCombat ? 'span-accent' : 'span-heal',
        st === 1
          ? inCombat
            ? '新版已就绪，战后可刷新'
            : '新版本已下载完成'
          : `已更新至 v${getAppVersion()}（存档已保留）`,
      )}
      {st === 1
        ? dv(
            'inline-row',
            !inCombat ? pb('立即刷新', onReloadApp, 'banner-reload-update-btn', { a: true }) : null,
            cb('稍后', () => setSt(2), 'banner-dismiss-update-btn', { c: 'sub-note' }),
          )
        : cb('知道了', () => setUpdated(false), 'banner-dismiss-updated-btn')}
    </div>
  );
}

export interface VersionUpdateBarProps {
  cardTestId: string;
  inCombat?: boolean;
  onReloadApp?: () => void;
}

export function VersionUpdateBar({
  cardTestId,
  inCombat = false,
  onReloadApp = reloadForAppUpdate,
}: VersionUpdateBarProps): React.JSX.Element {
  const [updateState, setUpdateState] = useState<{ status: UpdateCheckStatus; message: string }>(
    () => getPendingUpdateResult() ?? { status: 'idle', message: '' },
  );
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const sync = () => {
      const r = getPendingUpdateResult();
      if (r) {
        abortRef.current?.abort();
        setUpdateState(r);
      }
    };
    sync();
    const off = subscribePendingUpdate(sync);
    return () => {
      off();
      abortRef.current?.abort();
    };
  }, []);

  const handleCheck = () => {
    if (updateState.status === 'checking') return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setUpdateState({ status: 'checking', message: '正在检查更新…' });
    void checkForAppUpdate({ signal: ctrl.signal }).then((res) => {
      if (!ctrl.signal.aborted && res.status !== 'aborted') setUpdateState(res);
    });
  };

  const uSt = updateState.status;
  return dvt(
    'soft-card',
    cardTestId,
    dv(
      'row-between',
      dv('', bd('当前版本'), ' ', snt('sub-note', 'app-version-text', `v${getAppVersion()}`)),
      dv(
        'inline-row',
        uSt === 'ready' ? pb('立即切换', onReloadApp, 'apply-update-btn', { a: true }) : null,
        pb(uSt === 'checking' ? '检查中…' : '检查更新', handleCheck, 'check-update-btn', { d: uSt === 'checking' }),
      ),
    ),
    updateState.message ? (
      <div
        role="status"
        className={`sub-note gap-t${uSt === 'ready' ? ' span-heal' : uSt === 'error' ? ' span-damage' : ''}`}
        data-testid="update-status-text"
      >
        {updateState.message}
        {uSt === 'ready' && inCombat ? '（当前战局已实时存盘）' : null}
      </div>
    ) : null,
  );
}

export interface Wxm1ImportBoxProps {
  inputTestId: string;
  submitTestId: string;
  ariaLabel: string;
  onImportCode: (code: string) => void;
  onImportJsonFile?: (jsonText: string) => void;
}

export function Wxm1ImportBox({
  inputTestId,
  submitTestId,
  ariaLabel,
  onImportCode,
  onImportJsonFile,
}: Wxm1ImportBoxProps): React.JSX.Element {
  const [val, setVal] = useState('');
  const submitBtn = ib('读取存档', () => onImportCode(val), submitTestId);
  return dv(
    'soft-card',
    <textarea
      rows={2}
      className="cd-ta"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      placeholder="粘贴之前复制的存档码"
      aria-label={ariaLabel}
      data-testid={inputTestId}
    />,
    onImportJsonFile
      ? dv(
          'row-between',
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
                onImportJsonFile(await file.text());
                e.target.value = '';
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
