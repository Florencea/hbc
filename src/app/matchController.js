import {
  createInitialGame,
  createReplaySession,
  dispatch,
  selectBestMove,
} from "../engine/index.js";
import { formatErrorMessage } from "../ui/gameUiConstants.js";
import { clearTransientFxState } from "./state.js";

function nextReplaySpeed(current) {
  if (current === "0.5x") return "1x";
  if (current === "1x") return "2x";
  return "0.5x";
}

function openReplaySession(ctx, history, targetIndex) {
  const { state, clearFxTimers, render } = ctx;
  clearFxTimers?.();
  clearTransientFxState(state);
  const session = createReplaySession(
    history,
    targetIndex ?? history.steps.length - 1,
  );
  state.replaySession = session;
  state.replayIndex = session.getCurrentIndex();
  state.isReplayAutoPlaying = false;
  state.isReplayMode = true;
  render();
}

function jumpReplayStep(state, render, index) {
  if (!state.replaySession) return;
  state.replaySession.jumpToStep(index);
  state.replayIndex = state.replaySession.getCurrentIndex();
  render();
}

function createReplayController(ctx) {
  const { state, matchTracker, render } = ctx;
  return {
    openReplay: (targetIndex) =>
      openReplaySession(ctx, matchTracker.getHistory(), targetIndex),
    importReplayHistory: (importedHistory) =>
      openReplaySession(ctx, importedHistory, importedHistory.steps.length - 1),
    exitReplay: () => {
      state.isReplayAutoPlaying = false;
      state.isReplayMode = false;
      state.replaySession = null;
      render();
    },
    stepChange: (index) => jumpReplayStep(state, render, index),
    stepPrev: () => {
      if (state.replaySession?.canStepBackward()) {
        jumpReplayStep(state, render, state.replayIndex - 1);
      }
    },
    stepNext: () => {
      if (state.replaySession?.canStepForward()) {
        jumpReplayStep(state, render, state.replayIndex + 1);
      }
    },
    stepLast: () => {
      if (state.replaySession) {
        jumpReplayStep(state, render, state.replaySession.getTotalSteps() - 1);
      }
    },
    togglePlay: () => {
      state.isReplayAutoPlaying = !state.isReplayAutoPlaying;
      render();
    },
    cycleSpeed: () => {
      state.replaySpeed = nextReplaySpeed(state.replaySpeed);
      render();
    },
    setViewer: (viewerId) => {
      state.replayViewerId = viewerId;
      render();
    },
  };
}

function executeAiTurn(ctx) {
  const { state, computeDerived, executeEventChoreography, showToast } = ctx;
  const derived = computeDerived();
  if (
    state.isReplayMode ||
    state.gameState.isGameOver ||
    state.isAnimating ||
    !derived.isCurrentPlayerAi
  ) {
    return;
  }
  try {
    const action = selectBestMove(
      state.gameState,
      state.gameState.activePlayerId,
      state.aiDifficulty,
    );
    const { nextState, events } = dispatch(state.gameState, action);
    void executeEventChoreography(nextState, events, action);
  } catch (err) {
    if (err instanceof Error) {
      showToast(formatErrorMessage(err.message), "error");
    }
    try {
      const passAction = {
        type: "PASS_TURN",
        playerId: state.gameState.activePlayerId,
      };
      const { nextState, events } = dispatch(state.gameState, passAction);
      void executeEventChoreography(nextState, events, passAction);
    } catch {
      // Failsafe: keep current state
    }
  }
}

function executeCellClick(ctx, coord) {
  const { state, computeDerived, executeEventChoreography, showToast } = ctx;
  if (state.isReplayMode || state.isAnimating) return;
  if (state.gameMode === "AI_VS_AI") {
    showToast(
      "雙 AI 演示模式進行中，棋盤由 AI 自主落子。若需手動下棋請切換至雙人或人機模式。",
      "info",
    );
    return;
  }
  if (state.gameMode === "PVE" && state.gameState.activePlayerId === 2) {
    return;
  }

  const { effectiveSkill } = computeDerived();
  try {
    const placeAction = {
      type: "PLACE_PIECE",
      playerId: state.gameState.activePlayerId,
      coord,
      skillType: effectiveSkill,
    };
    const { nextState, events } = dispatch(state.gameState, placeAction);
    void executeEventChoreography(nextState, events, placeAction);
  } catch (err) {
    if (err instanceof Error) {
      showToast(formatErrorMessage(err.message), "error");
    }
  }
}

function executePassTurn(ctx) {
  const { state, computeDerived, executeEventChoreography, showToast } = ctx;
  const derived = computeDerived();
  if (
    state.isReplayMode ||
    state.isAnimating ||
    derived.isCurrentPlayerAi ||
    state.gameState.isGameOver
  ) {
    return;
  }
  if (
    derived.availableMoves.standardMoves.length > 0 ||
    derived.availableMoves.pioneerMoves.length > 0
  ) {
    showToast("目前盤面仍有合法落子點，無法跳過回合！", "warning");
    return;
  }
  try {
    const passAction = {
      type: "PASS_TURN",
      playerId: state.gameState.activePlayerId,
    };
    const { nextState, events } = dispatch(state.gameState, passAction);
    void executeEventChoreography(nextState, events, passAction);
  } catch (err) {
    if (err instanceof Error) {
      showToast(formatErrorMessage(err.message), "error");
    }
  }
}

function executeResetWithPreset(ctx, preset, notify) {
  const { state, matchTracker, clearFxTimers, showToast, render } = ctx;
  if (state.isAnimating) return;
  clearFxTimers?.();
  clearTransientFxState(state);
  state.selectedPreset = preset;
  const nextInit = createInitialGame({ mapPreset: preset, boardSize: 16 });
  state.gameState = nextInit.state;
  state.intermediateBoard = null;
  state.eventLogs = nextInit.events;
  state.selectedSkill = "NONE";
  state.showGameOverModal = false;
  matchTracker.reset(nextInit.state);
  state.recordedTurns = 0;
  state.isReplayMode = false;
  state.replaySession = null;
  state.isReplayAutoPlaying = false;
  if (notify) {
    showToast("對局已重設", "info");
  } else {
    render();
  }
}

export function createMatchController(ctx) {
  return {
    runAiTurnNow: () => executeAiTurn(ctx),
    handleCellClick: (coord) => executeCellClick(ctx, coord),
    handlePassTurn: () => executePassTurn(ctx),
    resetWithPreset: (preset, notify) =>
      executeResetWithPreset(ctx, preset, notify),
    replay: createReplayController(ctx),
  };
}
