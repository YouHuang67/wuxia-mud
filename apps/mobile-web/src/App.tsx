import React, { useCallback, useEffect } from 'react';
import type { StoreApi } from 'zustand';
import { useStore } from 'zustand';
import {
  gameStore as defaultGameStore,
  type GameStoreState,
  type OverlayTab,
} from './store/gameStore.js';
import { AppViewportShell } from './ui/AppViewportShell.js';
import { CharacterCreateView } from './ui/CharacterCreateView.js';
import { ContextQuickTextRow } from './ui/ContextQuickTextRow.js';
import { PureTextOverlaySheet } from './ui/PureTextOverlaySheet.js';
import { PureTextScrollStage } from './ui/PureTextScrollStage.js';
import { PureTextStatusHeader } from './ui/PureTextStatusHeader.js';

export interface AppProps {
  store?: StoreApi<GameStoreState>;
}

export function App({ store = defaultGameStore }: AppProps): React.JSX.Element {
  const s = useStore(store);

  useEffect(() => {
    if (!s.booted) {
      void s.boot();
    }
  }, [s]);

  const handleToggleHeaderOverlay = useCallback(
    (tab: OverlayTab) => {
      s.setActiveOverlay(s.activeOverlay === tab ? null : tab);
    },
    [s],
  );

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
  const inDialogue = state.activeDialogue !== null;
  const isCombatDisplayActive =
    state.activeCombat !== null || (s.isPlayingBeats && s.presentedCombatMeta !== null);
  const showOverlay = s.activeOverlay !== null && !isCombatDisplayActive;
  const showBottomTabs = !isCombatDisplayActive && !inDialogue;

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
        prefs={s.prefs}
        onToggleOverlay={handleToggleHeaderOverlay}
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
        externalConfirmRequest={s.externalConfirmRequest}
        onSetReviewing={(r) => s.setReviewing(r)}
        onDispatchCommand={(cmd) => s.dispatchCommand(cmd)}
        onFastForwardBeats={() => s.fastForwardBeats()}
      />

      {showOverlay && s.activeOverlay ? (
        <PureTextOverlaySheet
          tab={s.activeOverlay}
          state={state}
          registry={s.registry}
          prefs={s.prefs}
          slotSummaries={s.slotSummaries}
          batchGranularity={s.batchGranularity}
          noticeBanner={s.noticeBanner}
          overlayFeedback={s.overlayFeedback}
          onSelectOverlayTab={(nextTab) => s.setActiveOverlay(nextTab)}
          onClose={() => s.setActiveOverlay(null)}
          onDispatchCommand={(cmd, opts) => s.dispatchCommand(cmd, opts)}
          onSetBatchGranularity={(g) => s.setBatchGranularity(g)}
          onStartLiveBatch={(plan, label) => s.startLiveBatch(plan, label)}
          onResolveOfflineNow={() => s.resolveOfflineNow()}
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
          activeBatch={s.activeBatch}
          isPlayingBeats={s.isPlayingBeats}
          presentedFrame={s.presentedFrame}
          presentedCombatMeta={s.presentedCombatMeta}
          prefs={s.prefs}
          onDispatchCommand={(cmd, opts) => s.dispatchCommand(cmd, opts)}
          onToggleDrawer={(d) => s.toggleQuickDrawer(d)}
          onSetBatchGranularity={(g) => s.setBatchGranularity(g)}
          onStartLiveBatch={(plan, label) => s.startLiveBatch(plan, label)}
          onStopLiveBatch={() => s.stopLiveBatch()}
          onSubmitTextCommand={(raw) => {
            s.submitTextCommand(raw);
          }}
          onFastForwardBeats={() => s.fastForwardBeats()}
        />
      )}
    </AppViewportShell>
  );
}
