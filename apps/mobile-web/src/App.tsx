import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type React from 'react';
import type { StoreApi } from 'zustand';
import { ev, probeAppUpdateInBackground, reloadForAppUpdate } from './platform/updateCheck.js';
import type { GameStoreState } from './store/gameStore.js';
import { AppViewportShell, SUB_TABS_UNDER_MORE } from './ui/AppViewportShell.js';
import { CharacterCreateView } from './ui/CharacterCreateView.js';
import { ContextQuickTextRow } from './ui/ContextQuickTextRow.js';
import { fr } from './ui/CyclingTextControl.js';
import { PureTextOverlaySheet } from './ui/PureTextOverlaySheet.js';
import { PureTextScrollStage } from './ui/PureTextScrollStage.js';
import { PureTextStatusHeader } from './ui/PureTextStatusHeader.js';
import { AppUpdateBanner } from './ui/VersionUpdateBar.js';

export interface AppProps {
  store: StoreApi<GameStoreState>;
  onReloadApp?: () => void;
}

export function App({ store, onReloadApp }: AppProps): React.JSX.Element {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  const [, setIdleTick] = useState(0);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!s.booted) void s.boot();
  }, [s]);

  const committed = s.committedState;
  const isPlaying = s.screen === 'playing' && committed !== null;
  const inDialogue = Boolean(isPlaying && committed.activeDialogue !== null);
  const isCombatDisplayActive =
    isPlaying && (committed.activeCombat !== null || (s.isPlayingBeats && s.pMeta !== null));
  const shouldPollLiveIdle = isPlaying && !isCombatDisplayActive && !inDialogue;

  useEffect(() => {
    if (!shouldPollLiveIdle) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setIdleTick((n) => (n + 1) & 0x3fffffff);
    }, 1000);
    return () => clearInterval(timer);
  }, [shouldPollLiveIdle]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const settle = () => {
      const cur = store.getState();
      if (cur.screen === 'playing' && cur.committedState !== null) cur.settleIdleNow();
      void probeAppUpdateInBackground();
    };
    const pause = (tag: string) => {
      const cur = store.getState();
      if (cur.sparRun) cur.stopContinuousSpar(tag);
      else if (cur.autoCombatActive) cur.stopAutoCombat(`${tag}自动战斗。`);
      void cur.flushPendingSaveNow();
    };
    const binds: ReadonlyArray<readonly [EventTarget, string, EventListener]> = [
      [document, 'visibilitychange', () => (document.visibilityState === 'visible' ? settle() : pause('后台暂停'))],
      [window, 'pageshow', settle],
      [window, 'pagehide', () => pause('离页暂停')],
    ];
    void probeAppUpdateInBackground();
    const set = (on?: boolean) => binds.forEach(([t, n, f]) => ev(t, n, f, on));
    set(true);
    return () => set();
  }, [store]);

  const idle = shouldPollLiveIdle ? s.getPendingIdlePreview() : null;
  const showOverlay =
    isPlaying && s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay');
  const ov = showOverlay ? s.activeOverlay : null;

  const handleSafeReload = () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    void store.getState().flushPendingSaveNow().catch(() => {}).finally(onReloadApp ?? reloadForAppUpdate);
  };

  return (
    <AppViewportShell
      s={s}
      tabs={shouldPollLiveIdle && !s.sparRun}
      ov={ov}
      open={ov !== null || (isPlaying && s.quickDrawer !== null)}
      onEsc={() => {
        if (!isPlaying) return false;
        if (!isCombatDisplayActive && s.activeOverlay !== null && SUB_TABS_UNDER_MORE.has(s.activeOverlay)) {
          s.setActiveOverlay('more');
          return true;
        }
        if (s.activeOverlay !== null) return (s.setActiveOverlay(null), true);
        if (s.quickDrawer !== null) return (s.toggleQuickDrawer(null), true);
        return false;
      }}
    >
      <AppUpdateBanner ic={isCombatDisplayActive} onRl={handleSafeReload} />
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
      ) : fr(
        <PureTextStatusHeader s={s} state={committed} ov={ov} idle={idle} />,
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
          postRep={s.postRep}
          onSetReviewing={s.setReviewing}
          onDispatchCommand={s.dispatchCommand}
          onFastForwardBeats={s.fastForwardBeats}
          onOpenReplay={s.openReplay}
          onOpenNpcFromDialogue={s.openNpcFromDialogue}
        />,
        ov ? (
          <PureTextOverlaySheet
            s={s}
            tab={ov}
            state={committed}
            isCombatDisplayActive={isCombatDisplayActive}
            idle={idle}
            onReloadApp={handleSafeReload}
          />
        ) : (
          <ContextQuickTextRow s={s} state={committed} idle={idle} />
        ),
      )}
    </AppViewportShell>
  );
}
