import {
  collectAllRaycasts,
  getAvailableMoves,
  sanitizeEventsForViewer,
  sanitizeForViewer,
} from "../engine/index.js";
import { FORCED_SPECIAL_PRIORITY } from "./state.js";

function createMemoSlot() {
  let lastDeps = null;
  let lastValue = null;
  return (deps, compute) => {
    if (lastDeps && deps.every((dep, idx) => dep === lastDeps[idx])) {
      return lastValue;
    }
    lastDeps = deps;
    lastValue = compute();
    return lastValue;
  };
}

function countSpecials(player) {
  if (!player) return 0;
  const { WALL, PIERCE, BOMB, PURIFY, COUNTER } = player.hand;
  return WALL + PIERCE + BOMB + PURIFY + COUNTER;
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

function resolveEffectiveSkill(state, activePlayer, isCurrentPlayerAi) {
  if (isCurrentPlayerAi) return "NONE";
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
  if (replayState) return replayState.board;
  if (!state.intermediateBoard) return displayedState.board;
  if (state.isGodMode && state.gameMode !== "PVE") {
    return state.intermediateBoard;
  }
  return state.intermediateBoard.map((row) =>
    row.map((piece) => {
      if (!piece) return null;
      if (piece.isRevealed || piece.teamId === viewerTeamId) return piece;
      return { ...piece, skillType: "NONE" };
    }),
  );
}

function computePreviewCapturedSet(ctx) {
  const { state, currentBoard, activePlayer, effectiveSkill, standardMoveSet } =
    ctx;
  const previewCapturedSet = new Set();
  const canPreview =
    !state.isReplayMode &&
    state.hoveredCoord &&
    !state.isAnimating &&
    !state.gameState.isGameOver &&
    !(state.gameMode === "PVE" && state.gameState.activePlayerId === 2) &&
    state.gameMode !== "AI_VS_AI";

  if (!canPreview) return previewCapturedSet;
  const hoverKey = `${state.hoveredCoord.x},${state.hoveredCoord.y}`;
  if (!standardMoveSet.has(hoverKey)) return previewCapturedSet;

  const raycasts = collectAllRaycasts(
    currentBoard,
    state.gameState.size,
    state.hoveredCoord,
    activePlayer?.teamId ?? 1,
    effectiveSkill,
  );
  for (const r of raycasts) {
    for (const c of r.capturedCoords) previewCapturedSet.add(`${c.x},${c.y}`);
  }
  return previewCapturedSet;
}

function computeBoardLayer(state, activePlayer) {
  const displayedState =
    state.gameMode === "PVE"
      ? sanitizeForViewer(state.gameState, 1)
      : state.isGodMode
        ? state.gameState
        : sanitizeForViewer(state.gameState, state.gameState.activePlayerId);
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
    displayedState,
    viewerTeamId,
    currentBoard,
    effectiveDisplayedState,
    player1,
    player2,
    player1SpecialsCount: countSpecials(player1),
    player2SpecialsCount: countSpecials(player2),
    ...countBoardPieces(currentBoard),
  };
}

function computeMovesLayer(state, displayedState, effectiveSkill) {
  const availableMoves =
    state.isReplayMode ||
    (state.gameMode === "PVE" && state.gameState.activePlayerId === 2)
      ? { standardMoves: [], pioneerMoves: [], isPioneerActive: false }
      : getAvailableMoves(
          displayedState,
          state.gameState.activePlayerId,
          effectiveSkill,
        );

  return {
    availableMoves,
    standardMoveSet: new Set(
      availableMoves.standardMoves.map((m) => `${m.x},${m.y}`),
    ),
    pioneerMoveSet: new Set(
      availableMoves.pioneerMoves.map((m) => `${m.x},${m.y}`),
    ),
  };
}

function computeTurnFlags(state) {
  const { gameState, gameMode } = state;
  const activePlayer = gameState.players.find(
    (p) => p.id === gameState.activePlayerId,
  );
  const isCurrentPlayerAi =
    gameMode === "AI_VS_AI" ||
    (gameMode === "PVE" && gameState.activePlayerId === 2);
  const isPlayer1Ai = gameMode === "AI_VS_AI";
  const isPlayer2Ai = gameMode === "PVE" || gameMode === "AI_VS_AI";
  const isHumanTurn =
    gameMode === "PVP" ||
    (gameMode === "PVE" && gameState.activePlayerId === 1);
  const effectiveSkill = resolveEffectiveSkill(
    state,
    activePlayer,
    isCurrentPlayerAi,
  );
  const effectiveDropZone =
    gameMode === "PVE"
      ? gameState.players.find((p) => p.teamId === 1)?.dropZone
      : activePlayer?.dropZone;
  return {
    activePlayer,
    isCurrentPlayerAi,
    isPlayer1Ai,
    isPlayer2Ai,
    isHumanTurn,
    effectiveSkill,
    effectiveDropZone,
  };
}

function selectBoardAndEvents(slots, state, flags) {
  const boardLayer = slots.board(
    [
      state.gameState,
      state.gameMode,
      state.isGodMode,
      state.isReplayMode,
      state.replaySession,
      state.replayIndex,
      state.replayViewerId,
      state.intermediateBoard,
    ],
    () => computeBoardLayer(state, flags.activePlayer),
  );
  const isUnmasked = state.isGodMode && state.gameMode !== "PVE";
  const viewerId =
    state.gameMode === "PVE" ? 1 : state.gameState.activePlayerId;
  const visibleEventLogs = slots.events(
    [state.eventLogs, state.gameState.players, isUnmasked, viewerId],
    () =>
      isUnmasked
        ? state.eventLogs
        : sanitizeEventsForViewer(
            state.eventLogs,
            state.gameState.players,
            viewerId,
          ),
  );
  return { boardLayer, visibleEventLogs };
}

function selectMovesAndPreview(slots, state, flags, boardLayer) {
  const { displayedState, currentBoard } = boardLayer;
  const { effectiveSkill, activePlayer } = flags;
  const movesLayer = slots.moves(
    [
      displayedState,
      state.isReplayMode,
      state.gameMode,
      state.gameState.activePlayerId,
      effectiveSkill,
    ],
    () => computeMovesLayer(state, displayedState, effectiveSkill),
  );
  const { standardMoveSet } = movesLayer;
  const previewCapturedSet = slots.preview(
    [
      currentBoard,
      state.hoveredCoord?.x ?? -1,
      state.hoveredCoord?.y ?? -1,
      effectiveSkill,
      state.isAnimating,
      state.isReplayMode,
      state.gameMode,
      state.gameState.activePlayerId,
      state.gameState.isGameOver,
      standardMoveSet,
    ],
    () =>
      computePreviewCapturedSet({
        state,
        currentBoard,
        activePlayer,
        effectiveSkill,
        standardMoveSet,
      }),
  );
  return { movesLayer, previewCapturedSet };
}

function evaluateDerived(slots, state) {
  const flags = computeTurnFlags(state);
  const { boardLayer, visibleEventLogs } = selectBoardAndEvents(
    slots,
    state,
    flags,
  );
  const { movesLayer, previewCapturedSet } = selectMovesAndPreview(
    slots,
    state,
    flags,
    boardLayer,
  );
  return {
    ...flags,
    visibleEventLogs,
    ...boardLayer,
    ...movesLayer,
    previewCapturedSet,
  };
}

export function createDerivedSelector() {
  const slots = {
    board: createMemoSlot(),
    events: createMemoSlot(),
    moves: createMemoSlot(),
    preview: createMemoSlot(),
  };

  return (state) => evaluateDerived(slots, state);
}
