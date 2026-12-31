import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { StoreApi } from 'zustand';
import { useStore } from 'zustand';
import { probeAppUpdateInBackground, reloadForAppUpdate } from './platform/updateCheck.js';
import type { GameStoreState } from './store/gameStore.js';
import { AppViewportShell } from './ui/AppViewportShell.js';
import { CharacterCreateView } from './ui/CharacterCreateView.js';
import { ContextQuickTextRow } from './ui/ContextQuickTextRow.js';
import { PureTextOverlaySheet } from './ui/PureTextOverlaySheet.js';
import { PureTextScrollStage } from './ui/PureTextScrollStage.js';
import { PureTextStatusHeader } from './ui/PureTextStatusHeader.js';
import { AppUpdateBanner } from './ui/VersionUpdateBar.js';

export interface AppProps {
  store: StoreApi<GameStoreState>;
  onReloadApp?: () => void;
}

export function App({ store, onReloadApp }: AppProps): React.JSX.Element {
  const s = useStore(store);
  const [, setIdleTick] = useState(0);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!s.booted) {
      void s.boot();
    }
  }, [s]);

  const committed = s.committedState;
  const isPlaying = s.screen === 'playing' && committed !== null;
  const inDialogue = Boolean(isPlaying && committed.activeDialogue !== null);
  const isCombatDisplayActive =
    isPlaying &&
    (committed.activeCombat !== null || (s.isPlayingBeats && s.presentedCombatMeta !== null));
  const shouldPollLiveIdle = isPlaying && !isCombatDisplayActive && !inDialogue;

  // Read-only 1s live idle preview heartbeat (0 step / 0 IDB write)
  useEffect(() => {
    if (!shouldPollLiveIdle) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setIdleTick((n) => (n + 1) & 0x3fffffff);
    }, 1000);
    return () => clearInterval(timer);
  }, [shouldPollLiveIdle]);

  // Wall-clock idle settlement on foreground return + mandatory auto-combat pause on background/hide (#394)
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const settle = () => {
      const cur = store.getState();
      if (cur.screen === 'playing' && cur.committedState !== null) cur.settleIdleNow();
      void probeAppUpdateInBackground();
    };
    const pause = (reason: string) => {
      if (store.getState().autoCombatActive) store.getState().stopAutoCombat(reason);
    };
    const onVis = () => (document.visibilityState === 'visible' ? settle() : pause('后台暂停自动战斗。'));
    const onHide = () => pause('离页暂停自动战斗。');
    void probeAppUpdateInBackground();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', settle);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', settle);
      window.removeEventListener('pagehide', onHide);
    };
  }, [store]);

  const handleCloseTopLayer = () => {
    if (!isPlaying) return false;
    if (s.activeOverlay !== null) {
      s.setActiveOverlay(null);
      return true;
    }
    if (s.quickDrawer !== null) {
      s.toggleQuickDrawer(null);
      return true;
    }
    return false;
  };

  const liveIdlePreview = shouldPollLiveIdle ? s.getPendingIdlePreview() : null;
  // V11-E1-05: During combat, ONLY the read-only 'replay' overlay is permitted!
  const showOverlay =
    isPlaying && s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay');
  const activeOverlay = showOverlay ? s.activeOverlay : null;

  const handleSafeReload = () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    const run = onReloadApp ?? reloadForAppUpdate;
    void store.getState().flushPendingSaveNow().catch(() => {}).finally(run);
  };

  return (
    <AppViewportShell
      s={s}
      showBottomTabs={isPlaying && !isCombatDisplayActive && !inDialogue}
      activeOverlay={activeOverlay}
      hasOpenLayer={activeOverlay !== null || (isPlaying && s.quickDrawer !== null)}
      onCloseTopLayer={handleCloseTopLayer}
    >
      <AppUpdateBanner inCombat={isCombatDisplayActive} onReloadApp={handleSafeReload} />
      {!isPlaying ? (
        <CharacterCreateView
          registry={s.registry}
          slotSummaries={s.slotSummaries}
          prefs={s.prefs}
          noticeBanner={s.noticeBanner}
          booted={s.booted}
          onStartNewGame={s.startNewGame}
          onLoadSlot={s.loadFromSlot}
          onImportWxm1={s.importFromWxm1}
          onDeleteSlot={s.deleteSlot}
          onReloadApp={handleSafeReload}
        />
      ) : (
        <>
          <PureTextStatusHeader
            s={s}
            state={committed}
            activeOverlay={activeOverlay}
            liveIdlePreview={liveIdlePreview}
          />

          <PureTextScrollStage
            blocks={s.blocks}
            beatProgress={s.beatProgress}
            isReviewing={s.isReviewing}
            isPlayingBeats={s.isPlayingBeats}
            isCombatDisplayActive={isCombatDisplayActive}
            hidden={showOverlay}
            committedState={committed}
            registry={s.registry}
            prefs={s.prefs}
            postCombatReplayMeta={s.postCombatReplayMeta}
            onSetReviewing={s.setReviewing}
            onDispatchCommand={s.dispatchCommand}
            onFastForwardBeats={s.fastForwardBeats}
            onOpenReplay={s.openReplay}
            onOpenNpcFromDialogue={s.openNpcFromDialogue}
          />

          {activeOverlay ? (
            <PureTextOverlaySheet
              s={s}
              tab={activeOverlay}
              state={committed}
              isCombatDisplayActive={isCombatDisplayActive}
              liveIdlePreview={liveIdlePreview}
              onReloadApp={handleSafeReload}
            />
          ) : (
            <ContextQuickTextRow s={s} state={committed} liveIdlePreview={liveIdlePreview} />
          )}
        </>
      )}
    </AppViewportShell>
  );
}
