import {
  collectAllRaycasts,
  getAvailableMoves,
  sanitizeForViewer,
  selectBestMove,
} from "../engine/index.js";
import { FORCED_SPECIAL_PRIORITY } from "./state.js";

function countSpecials(player) {
  return (
    (player?.hand.WALL ?? 0) +
    (player?.hand.PIERCE ?? 0) +
    (player?.hand.BOMB ?? 0) +
    (player?.hand.PURIFY ?? 0) +
    (player?.hand.COUNTER ?? 0)
  );
}

function countBoardPieces(board) {
  let neutralCount = 0;
  let team1Count = 0;
  let team2Count = 0;
  for (const row of board) {
    for (const p of row) {
      if (!p) continue;
      if (p.teamId === 0) neutralCount += 1;
      else if (p.teamId === 1) team1Count += 1;
      else if (p.teamId === 2) team2Count += 1;
    }
  }
  return { neutralCount, team1Count, team2Count };
}

function resolveCachedAiAction(cache, state, isCurrentPlayerAi) {
  if (
    cache.gameState === state.gameState &&
    cache.isCurrentPlayerAi === isCurrentPlayerAi &&
    cache.aiDifficulty === state.aiDifficulty
  ) {
    return cache.action;
  }

  cache.gameState = state.gameState;
  cache.isCurrentPlayerAi = isCurrentPlayerAi;
  cache.aiDifficulty = state.aiDifficulty;

  if (state.gameState.isGameOver || !isCurrentPlayerAi) {
    cache.action = null;
    return null;
  }

  try {
    cache.action = selectBestMove(
      state.gameState,
      state.gameState.activePlayerId,
      state.aiDifficulty,
    );
  } catch {
    cache.action = null;
  }
  return cache.action;
}

function resolveEffectiveSkill(state, activePlayer, isCurrentPlayerAi, action) {
  if (isCurrentPlayerAi) {
    return action?.type === "PLACE_PIECE"
      ? (action.skillType ?? "NONE")
      : "NONE";
  }
  if (activePlayer?.isForcedSpecial === true) {
    if (
      state.selectedSkill !== "NONE" &&
      activePlayer.hand[state.selectedSkill] > 0
    ) {
      return state.selectedSkill;
    }
    return (
      FORCED_SPECIAL_PRIORITY.find((sk) => activePlayer.hand[sk] > 0) ?? "NONE"
    );
  }
  return state.selectedSkill;
}

function resolveCurrentBoard(state, displayedState, replayState, viewerTeamId) {
  if (replayState) {
    return replayState.board;
  }
  if (!state.intermediateBoard) {
    return displayedState.board;
  }
  if (state.isGodMode && state.gameMode !== "PVE") {
    return state.intermediateBoard;
  }
  return state.intermediateBoard.map((row) =>
    row.map((piece) => {
      if (!piece) return null;
      if (piece.isRevealed || piece.teamId === viewerTeamId) {
        return piece;
      }
      return { ...piece, skillType: "NONE" };
    }),
  );
}

function computePreviewCapturedSet({
  state,
  currentBoard,
  activePlayer,
  effectiveSkill,
  standardMoveSet,
}) {
  const previewCapturedSet = new Set();
  const canPreview =
    !state.isReplayMode &&
    state.hoveredCoord &&
    !state.isAnimating &&
    !state.gameState.isGameOver &&
    !(state.gameMode === "PVE" && state.gameState.activePlayerId === 2) &&
    state.gameMode !== "AI_VS_AI";

  if (!canPreview) {
    return previewCapturedSet;
  }

  const hoverKey = `${state.hoveredCoord.x},${state.hoveredCoord.y}`;
  if (!standardMoveSet.has(hoverKey)) {
    return previewCapturedSet;
  }

  const raycasts = collectAllRaycasts(
    currentBoard,
    state.gameState.size,
    state.hoveredCoord,
    activePlayer?.teamId ?? 1,
    effectiveSkill,
  );
  for (const r of raycasts) {
    for (const c of r.capturedCoords) {
      previewCapturedSet.add(`${c.x},${c.y}`);
    }
  }
  return previewCapturedSet;
}

function resolveDisplayedState(state) {
  if (state.gameMode === "PVE") {
    return sanitizeForViewer(state.gameState, 1);
  }
  if (state.isGodMode) {
    return state.gameState;
  }
  return sanitizeForViewer(state.gameState, state.gameState.activePlayerId);
}

function resolveMoveOverlay({
  state,
  displayedState,
  currentBoard,
  activePlayer,
  effectiveSkill,
}) {
  const availableMoves =
    state.isReplayMode ||
    (state.gameMode === "PVE" && state.gameState.activePlayerId === 2)
      ? { standardMoves: [], pioneerMoves: [], isPioneerActive: false }
      : getAvailableMoves(
          displayedState,
          state.gameState.activePlayerId,
          effectiveSkill,
        );

  const standardMoveSet = new Set(
    availableMoves.standardMoves.map((m) => `${m.x},${m.y}`),
  );
  const pioneerMoveSet = new Set(
    availableMoves.pioneerMoves.map((m) => `${m.x},${m.y}`),
  );
  const previewCapturedSet = computePreviewCapturedSet({
    state,
    currentBoard,
    activePlayer,
    effectiveSkill,
    standardMoveSet,
  });

  return {
    availableMoves,
    standardMoveSet,
    pioneerMoveSet,
    previewCapturedSet,
  };
}

function buildBoardDerived(state, activePlayer, effectiveSkill) {
  const displayedState = resolveDisplayedState(state);
  const viewerTeamId =
    state.gameMode === "PVE" ? 1 : (activePlayer?.teamId ?? 1);
  const replayState =
    state.isReplayMode && state.replaySession
      ? state.replaySession.getCurrentMaskedState(state.replayViewerId)
      : null;
  const currentBoard = resolveCurrentBoard(
    state,
    displayedState,
    replayState,
    viewerTeamId,
  );
  const effectiveDisplayedState = replayState ?? displayedState;
  const player1 = effectiveDisplayedState.players.find((p) => p.teamId === 1);
  const player2 = effectiveDisplayedState.players.find((p) => p.teamId === 2);

  return {
    viewerTeamId,
    currentBoard,
    effectiveDisplayedState,
    player1,
    player2,
    player1SpecialsCount: countSpecials(player1),
    player2SpecialsCount: countSpecials(player2),
    ...resolveMoveOverlay({
      state,
      displayedState,
      currentBoard,
      activePlayer,
      effectiveSkill,
    }),
    ...countBoardPieces(currentBoard),
  };
}

export function createDerivedSelector() {
  const aiCache = {
    gameState: null,
    isCurrentPlayerAi: false,
    aiDifficulty: "",
    action: null,
  };

  return function computeDerived(state) {
    const activePlayer = state.gameState.players.find(
      (p) => p.id === state.gameState.activePlayerId,
    );
    const isCurrentPlayerAi =
      state.gameMode === "AI_VS_AI" ||
      (state.gameMode === "PVE" && state.gameState.activePlayerId === 2);
    const isPlayer1Ai = state.gameMode === "AI_VS_AI";
    const isPlayer2Ai =
      state.gameMode === "PVE" || state.gameMode === "AI_VS_AI";
    const isHumanTurn =
      state.gameMode === "PVP" ||
      (state.gameMode === "PVE" && state.gameState.activePlayerId === 1);
    const aiAction = resolveCachedAiAction(aiCache, state, isCurrentPlayerAi);
    const effectiveSkill = resolveEffectiveSkill(
      state,
      activePlayer,
      isCurrentPlayerAi,
      aiAction,
    );
    const effectiveDropZone =
      state.gameMode === "PVE"
        ? state.gameState.players.find((p) => p.teamId === 1)?.dropZone
        : activePlayer?.dropZone;

    return {
      activePlayer,
      isCurrentPlayerAi,
      isPlayer1Ai,
      isPlayer2Ai,
      isHumanTurn,
      aiAction,
      effectiveSkill,
      effectiveDropZone,
      ...buildBoardDerived(state, activePlayer, effectiveSkill),
    };
  };
}
