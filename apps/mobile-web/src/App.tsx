import { useCallback, useEffect, useState } from 'react';
import type React from 'react';
import type { StoreApi } from 'zustand';
import { useStore } from 'zustand';
import type { GameStoreState } from './store/gameStore.js';
import { AppViewportShell } from './ui/AppViewportShell.js';
import { CharacterCreateView } from './ui/CharacterCreateView.js';
import { ContextQuickTextRow } from './ui/ContextQuickTextRow.js';
import { PureTextOverlaySheet } from './ui/PureTextOverlaySheet.js';
import { PureTextScrollStage } from './ui/PureTextScrollStage.js';
import { PureTextStatusHeader } from './ui/PureTextStatusHeader.js';

export interface AppProps {
  store: StoreApi<GameStoreState>;
}

export function App({ store }: AppProps): React.JSX.Element {
  const s = useStore(store);
  const [, setIdleTick] = useState(0);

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
    };
    const pause = (reason: string) => {
      if (store.getState().autoCombatActive) store.getState().stopAutoCombat(reason);
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') settle();
      else pause('已切至后台，自动战斗已暂停。');
    };
    const onHide = () => pause('已离开页面，自动战斗已暂停。');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', settle);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', settle);
      window.removeEventListener('pagehide', onHide);
    };
  }, [store]);

  const handleCloseTopLayer = useCallback(() => {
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
  }, [isPlaying, s]);

  const liveIdlePreview = shouldPollLiveIdle ? s.getPendingIdlePreview() : null;
  // V11-E1-05: During combat, ONLY the read-only 'replay' overlay is permitted!
  const showOverlay =
    isPlaying && s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay');
  const activeOverlay = showOverlay ? s.activeOverlay : null;

  return (
    <AppViewportShell
      theme={s.prefs.theme}
      showBottomTabs={isPlaying && !isCombatDisplayActive && !inDialogue}
      activeOverlay={activeOverlay}
      quickDrawer={isPlaying ? s.quickDrawer : null}
      onSelectTab={s.setActiveOverlay}
      onCloseTopLayer={handleCloseTopLayer}
    >
      {!isPlaying ? (
        <CharacterCreateView
          registry={s.registry}
          slotSummaries={s.slotSummaries}
          prefs={s.prefs}
          noticeBanner={s.noticeBanner}
          onStartNewGame={s.startNewGame}
          onLoadSlot={s.loadFromSlot}
          onImportWxm1={s.importFromWxm1}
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
              tab={activeOverlay}
              state={committed}
              registry={s.registry}
              prefs={s.prefs}
              slotSummaries={s.slotSummaries}
              batchGranularity={s.batchGranularity}
              isCombatDisplayActive={isCombatDisplayActive}
              combatReplays={s.combatReplays}
              selectedReplayBattleId={s.selectedReplayBattleId}
              activeEnding={s.activeEnding}
              noticeBanner={s.noticeBanner}
              overlayFeedback={s.overlayFeedback}
              liveIdlePreview={liveIdlePreview}
              onSelectOverlayTab={s.setActiveOverlay}
              onOpenReplay={s.openReplay}
              onOpenEnding={s.openEndingSummary}
              onOpenNpcSection={s.openNpcFromDialogue}
              onClose={() => s.setActiveOverlay(null)}
              onDispatchCommand={s.dispatchCommand}
              onSetBatchGranularity={s.setBatchGranularity}
              onRunInstantBatch={s.runInstantBatch}
              onStudyManualBatch={s.studyManualBatch}
              onUpdatePrefs={s.updatePreferences}
              onSaveManualSlot={s.saveToManualSlot}
              onLoadSlot={s.loadFromSlot}
              onImportWxm1={s.importFromWxm1}
              onImportJson={s.importFromJson}
              onExportWxm1={s.exportCurrentWxm1}
              onExportJson={s.exportCurrentJson}
              onReturnToCreate={s.returnToCreateScreen}
            />
          ) : (
            <ContextQuickTextRow s={s} state={committed} liveIdlePreview={liveIdlePreview} />
          )}
        </>
      )}
    </AppViewportShell>
  );
}
