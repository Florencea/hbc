import { createBattlefieldStatusBar } from "../ui/battlefieldStatusBar.js";
import { el, setData } from "../ui/dom.js";
import { createGameHeader } from "../ui/gameHeader.js";
import { createMapPresetBar } from "../ui/mapPresetBar.js";
import {
  createExportModal,
  createGameOverModal,
  createImportModal,
} from "../ui/modals.js";
import { createReplayControls } from "../ui/replayControls.js";
import { createToastHost } from "../ui/toastHost.js";

function createModalViews({ state, match, showToast, render }, signal) {
  const gameOverModal = createGameOverModal(
    {
      onClose: () => {
        state.showGameOverModal = false;
        render();
      },
      onReset: () => match.resetWithPreset(state.selectedPreset, true),
      onOpenReplay: () => match.replay.openReplay(0),
      onOpenExport: () => {
        state.isExportModalOpen = true;
        render();
      },
    },
    signal,
  );

  const exportModal = createExportModal(
    {
      onClose: () => {
        state.isExportModalOpen = false;
        render();
      },
      onShowToast: showToast,
    },
    signal,
  );

  const importModal = createImportModal(
    {
      onClose: () => {
        state.isImportModalOpen = false;
        render();
      },
      onImportSuccess: match.replay.importReplayHistory,
      onShowToast: showToast,
    },
    signal,
  );

  return { gameOverModal, exportModal, importModal };
}

function createHeaderModeCallbacks(state, render) {
  return {
    setGameMode: (mode) => {
      state.gameMode = mode;
      render();
    },
    setSelectedSkill: (skill) => {
      state.selectedSkill = skill;
      render();
    },
    setIsGodMode: (god) => {
      state.isGodMode = god;
      render();
    },
    toggleGodMode: () => {
      if (state.gameMode !== "PVE") {
        state.isGodMode = !state.isGodMode;
        render();
      }
    },
    setIsAiPlaying: (playing) => {
      state.isAiPlaying = playing;
      render();
    },
    toggleAiPlaying: () => {
      state.isAiPlaying = !state.isAiPlaying;
      render();
    },
    toggleAiSpeed: () => {
      state.aiSpeed = state.aiSpeed === "NORMAL" ? "FAST" : "NORMAL";
      render();
    },
  };
}

function createHeaderView({ state, match, showToast, render }, signal) {
  return createGameHeader(
    {
      ...createHeaderModeCallbacks(state, render),
      onAiStep: match.runAiTurnNow,
      setIsMuted: (muted) => {
        state.isMuted = muted;
        showToast(muted ? "音效已靜音" : "音效已開啟", "info");
      },
      onReset: () => match.resetWithPreset(state.selectedPreset, true),
      onToggleReplay: () => {
        if (state.isReplayMode) match.replay.exitReplay();
        else match.replay.openReplay();
      },
      onOpenExport: () => {
        state.isExportModalOpen = true;
        render();
      },
      onOpenImport: () => {
        state.isImportModalOpen = true;
        render();
      },
    },
    signal,
  );
}

function createBarViews({ state, match, render }, signal) {
  const mapPresetBar = createMapPresetBar(
    {
      onSelectPreset: (preset) => match.resetWithPreset(preset, false),
    },
    signal,
  );

  const replayControls = createReplayControls(
    {
      onStepChange: match.replay.stepChange,
      onStepPrev: match.replay.stepPrev,
      onStepNext: match.replay.stepNext,
      onStepLast: match.replay.stepLast,
      onTogglePlay: match.replay.togglePlay,
      onCycleSpeed: match.replay.cycleSpeed,
      onViewerChange: match.replay.setViewer,
      onExitReplay: match.replay.exitReplay,
      onOpenExport: () => {
        state.isExportModalOpen = true;
        render();
      },
    },
    signal,
  );

  const statusBar = createBattlefieldStatusBar(
    {
      onExitReplay: match.replay.exitReplay,
      onShowGameOverModal: () => {
        state.showGameOverModal = true;
        render();
      },
      onReset: () => match.resetWithPreset(state.selectedPreset, true),
    },
    signal,
  );

  return { mapPresetBar, replayControls, statusBar };
}

export function createChromeViews(deps, signal) {
  const toastHost = createToastHost({ onDismiss: deps.dismissToast }, signal);
  const screenFlashEl = el("div", {
    className: "screen-flash",
    "aria-hidden": "true",
    dataset: { active: "false" },
  });

  return {
    toastHost,
    screenFlashEl,
    ...createModalViews(deps, signal),
    gameHeader: createHeaderView(deps, signal),
    ...createBarViews(deps, signal),
  };
}

function updateModalViews(views, state, derived, matchTracker) {
  views.gameOverModal.update({
    isOpen: state.showGameOverModal && state.gameState.isGameOver,
    winnerTeamId: state.gameState.winnerTeamId,
    team1Count: derived.team1Count,
    team2Count: derived.team2Count,
    neutralCount: derived.neutralCount,
    currentTurn: state.gameState.currentTurn,
    mapPreset: state.gameState.mapPreset,
    gameMode: state.gameMode,
  });

  views.exportModal.update({
    isOpen: state.isExportModalOpen,
    history: matchTracker.getHistory(),
  });

  views.importModal.update({
    isOpen: state.isImportModalOpen,
  });
}

function updateBarViews(views, state, derived) {
  views.gameHeader.update({
    gameMode: state.gameMode,
    isAnimating: state.isAnimating,
    isGodMode: state.isGodMode,
    isAiPlaying: state.isAiPlaying,
    isGameOver: state.gameState.isGameOver,
    aiSpeed: state.aiSpeed,
    isMuted: state.isMuted,
    isReplayMode: state.isReplayMode,
    recordedTurns: state.recordedTurns,
  });

  views.mapPresetBar.update({
    selectedPreset: state.selectedPreset,
    isAnimating: state.isAnimating,
    neutralCount: derived.neutralCount,
  });

  views.replayControls.update({
    isReplayMode: state.isReplayMode,
    session: state.replaySession,
    replayIndex: state.replayIndex,
    isPlaying: state.isReplayAutoPlaying,
    speed: state.replaySpeed,
    viewerId: state.replayViewerId,
  });
}

export function updateChromeViews(views, state, derived, matchTracker) {
  views.toastHost.update(state.toast);
  setData(views.screenFlashEl, "active", state.screenFlash ? "true" : "false");

  updateModalViews(views, state, derived, matchTracker);
  updateBarViews(views, state, derived);

  const activePlayerName = derived.activePlayer
    ? derived.activePlayer.teamId === 1
      ? "第一隊"
      : "第二隊"
    : undefined;

  views.statusBar.update({
    isReplayMode: state.isReplayMode,
    replayIndex: state.replayIndex,
    replayStepNotation: state.replaySession?.getCurrentStep()?.notation,
    isGameOver: state.gameState.isGameOver,
    winnerTeamId: state.gameState.winnerTeamId,
    team1Count: derived.team1Count,
    team2Count: derived.team2Count,
    isAnimating: state.isAnimating,
    gameMode: state.gameMode,
    isAiPlaying: state.isAiPlaying,
    activePlayerName,
    activePlayerTeamId: derived.activePlayer?.teamId ?? 1,
    isCurrentPlayerAi: derived.isCurrentPlayerAi,
    isPioneerActive: derived.availableMoves.isPioneerActive,
    pioneerMovesCount: derived.availableMoves.pioneerMoves.length,
    isDropPhase: state.gameState.isDropPhase,
    dropTurnsRemaining: state.gameState.dropTurnsRemaining,
    dropZone: derived.effectiveDropZone,
    mapPreset: state.gameState.mapPreset,
  });
}
