import { useCallback, useEffect, useState } from 'react';
import type React from 'react';
import type { StoreApi } from 'zustand';
import { useStore } from 'zustand';
import type { GameStoreState, OverlayTab } from './store/gameStore.js';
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
  const inDialogue = committed?.activeDialogue !== null;
  const isCombatDisplayActive =
    committed !== null &&
    (committed.activeCombat !== null || (s.isPlayingBeats && s.presentedCombatMeta !== null));
  const shouldPollLiveIdle =
    s.screen === 'playing' && committed !== null && !isCombatDisplayActive && !inDialogue;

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
    const triggerSettle = () => {
      const cur = store.getState();
      if (cur.screen === 'playing' && cur.committedState !== null) {
        cur.settleIdleNow();
      }
    };
    const triggerPauseAuto = (reason: string) => {
      const cur = store.getState();
      if (cur.autoCombatActive) {
        cur.stopAutoCombat(reason);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSettle();
      } else {
        triggerPauseAuto('已切至后台，自动战斗已暂停。');
      }
    };
    const handlePageHide = () => {
      triggerPauseAuto('已离开页面，自动战斗已暂停。');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', triggerSettle);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', triggerSettle);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [store]);

  const handleToggleHeaderOverlay = useCallback(
    (tab: OverlayTab) => {
      s.setActiveOverlay(s.activeOverlay === tab ? null : tab);
    },
    [s],
  );

  const handleToggleRestDrawer = useCallback(() => {
    if (s.activeOverlay !== null) {
      s.setActiveOverlay(null);
      s.toggleQuickDrawer({ kind: 'cultivate' });
      return;
    }
    s.toggleQuickDrawer({ kind: 'cultivate' });
  }, [s]);

  const handleToggleCombatReplay = useCallback(() => {
    if (s.activeOverlay === 'replay') {
      s.setActiveOverlay(null);
    } else {
      s.openReplay();
    }
  }, [s]);

  const handleCloseTopLayer = useCallback(() => {
    if (s.activeOverlay !== null) {
      s.setActiveOverlay(null);
      return true;
    }
    if (s.quickDrawer !== null) {
      s.toggleQuickDrawer(null);
      return true;
    }
    return false;
  }, [s]);

  if (s.screen === 'create' || !s.committedState) {
    return (
      <AppViewportShell
        theme={s.prefs.theme}
        showBottomTabs={false}
        activeOverlay={null}
        quickDrawer={null}
        onSelectTab={() => {}}
        onCloseTopLayer={() => false}
      >
        <CharacterCreateView
          registry={s.registry}
          slotSummaries={s.slotSummaries}
          prefs={s.prefs}
          noticeBanner={s.noticeBanner}
          onStartNewGame={(opts) => s.startNewGame(opts)}
          onLoadSlot={(slotId) => s.loadFromSlot(slotId)}
          onImportWxm1={(code) => s.importFromWxm1(code)}
        />
      </AppViewportShell>
    );
  }

  const state = s.committedState;
  const liveIdlePreview = shouldPollLiveIdle ? s.getPendingIdlePreview() : null;
  // V11-E1-05: During combat, ONLY the read-only 'replay' overlay is permitted!
  const showOverlay =
    s.activeOverlay !== null && (!isCombatDisplayActive || s.activeOverlay === 'replay');
  const showBottomTabs = !isCombatDisplayActive && !inDialogue;

  const currentCombatReplay = s.activeBattleId
    ? s.combatReplays.find((r) => r.battleId === s.activeBattleId)
    : undefined;
  const replayRoundCount = currentCombatReplay?.rounds.length ?? 0;

  return (
    <AppViewportShell
      theme={s.prefs.theme}
      showBottomTabs={showBottomTabs}
      activeOverlay={showOverlay ? s.activeOverlay : null}
      quickDrawer={s.quickDrawer}
      onSelectTab={(tab) => s.setActiveOverlay(tab)}
      onCloseTopLayer={handleCloseTopLayer}
    >
      <PureTextStatusHeader
        state={state}
        registry={s.registry}
        presentedFrame={s.presentedFrame}
        presentedCombatMeta={s.presentedCombatMeta}
        isPlayingBeats={s.isPlayingBeats}
        activeOverlay={showOverlay ? s.activeOverlay : null}
        isRestDrawerOpen={!showOverlay && s.quickDrawer?.kind === 'cultivate'}
        replayRoundCount={replayRoundCount}
        liveIdlePreview={liveIdlePreview}
        prefs={s.prefs}
        onToggleOverlay={handleToggleHeaderOverlay}
        onToggleRestDrawer={handleToggleRestDrawer}
        onToggleCombatReplay={handleToggleCombatReplay}
        onDispatchCommand={(cmd) => s.dispatchCommand(cmd)}
        onUpdatePrefs={(patch, opts) => s.updatePreferences(patch, opts)}
        onFastForwardBeats={() => s.fastForwardBeats()}
      />

      <PureTextScrollStage
        blocks={s.blocks}
        beatProgress={s.beatProgress}
        isReviewing={s.isReviewing}
        isPlayingBeats={s.isPlayingBeats}
        isCombatDisplayActive={isCombatDisplayActive}
        hidden={showOverlay}
        committedState={state}
        registry={s.registry}
        prefs={s.prefs}
        postCombatReplayMeta={s.postCombatReplayMeta}
        onSetReviewing={(r) => s.setReviewing(r)}
        onDispatchCommand={(cmd) => s.dispatchCommand(cmd)}
        onFastForwardBeats={() => s.fastForwardBeats()}
        onOpenReplay={(battleId) => s.openReplay(battleId)}
        onOpenNpcFromDialogue={(npcId, focusSection) => s.openNpcFromDialogue(npcId, focusSection)}
      />

      {showOverlay && s.activeOverlay ? (
        <PureTextOverlaySheet
          tab={s.activeOverlay}
          state={state}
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
          onSelectOverlayTab={(nextTab) => s.setActiveOverlay(nextTab)}
          onOpenReplay={(battleId) => s.openReplay(battleId)}
          onOpenEnding={(endingId) => s.openEndingSummary(endingId)}
          onOpenNpcSection={(npcId, focusSection) => s.openNpcFromDialogue(npcId, focusSection)}
          onClose={() => s.setActiveOverlay(null)}
          onDispatchCommand={(cmd, opts) => s.dispatchCommand(cmd, opts)}
          onSetBatchGranularity={(g) => s.setBatchGranularity(g)}
          onRunInstantBatch={(plan) => s.runInstantBatch(plan)}
          onStudyManualBatch={(itemId, skillId) => s.studyManualBatch(itemId, skillId)}
          onUpdatePrefs={(patch, opts) => s.updatePreferences(patch, opts)}
          onSaveManualSlot={(slotId) => s.saveToManualSlot(slotId)}
          onLoadSlot={(slotId) => s.loadFromSlot(slotId)}
          onImportWxm1={(code) => s.importFromWxm1(code)}
          onImportJson={(json) => s.importFromJson(json)}
          onExportWxm1={() => s.exportCurrentWxm1()}
          onExportJson={(slotId) => s.exportCurrentJson(slotId)}
          onReturnToCreate={() => s.returnToCreateScreen()}
        />
      ) : (
        <ContextQuickTextRow
          state={state}
          registry={s.registry}
          quickDrawer={s.quickDrawer}
          batchGranularity={s.batchGranularity}
          isPlayingBeats={s.isPlayingBeats}
          presentedCombatMeta={s.presentedCombatMeta}
          autoCombatActive={s.autoCombatActive}
          autoCombatNotice={s.autoCombatNotice}
          liveIdlePreview={liveIdlePreview}
          onDispatchCommand={(cmd, opts) => s.dispatchCommand(cmd, opts)}
          onToggleDrawer={(d) => s.toggleQuickDrawer(d)}
          onSetBatchGranularity={(g) => s.setBatchGranularity(g)}
          onRunInstantBatch={(plan) => s.runInstantBatch(plan)}
          onFastForwardBeats={() => s.fastForwardBeats()}
          onStartAutoCombat={() => s.startAutoCombat()}
          onStopAutoCombat={(reason) => s.stopAutoCombat(reason)}
        />
      )}
    </AppViewportShell>
  );
}
