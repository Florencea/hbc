import { collectAllRaycasts } from "./raycast.js";
import { cloneBoard, clonePlayers } from "./pipelineState.js";
import { processBombQueue } from "./pipelineBombs.js";
import {
  processRaycastEvents,
  resolveCounterTrap,
  resolveStandardFlips,
} from "./pipelineSkills.js";
import { finalizeTurn } from "./pipelineTurn.js";
import {
  collectCapturedCoords,
  emitPurifyReveal,
  handlePioneerPlacement,
  isOptimisticBlockedMove,
  placeNewPiece,
  validatePlacementAction,
} from "./pipelinePlacement.js";

export { createInitialState, createInitialGame } from "./pipelineState.js";

function handlePassTurn(state, newBoard, newPlayers, attacker, action, events) {
  if (action.playerId !== state.activePlayerId) {
    throw new Error("Not active player's turn to pass");
  }
  const consecutivePasses = state.isDropPhase
    ? 0
    : (state.consecutivePasses ?? 0) + 1;
  return finalizeTurn({
    state,
    newBoard,
    newPlayers,
    attacker,
    actionPlayerId: action.playerId,
    events,
    consecutivePasses,
  });
}

function findEnemyCounterCoord(board, capturedCoords, attackerTeamId) {
  return capturedCoords.find((c) => {
    const piece = board[c.y]?.[c.x];
    return piece?.skillType === "COUNTER" && piece.teamId !== attackerTeamId;
  });
}

function handleStandardPlacement(ctx) {
  const { state, newBoard, attacker, action, attackerSkill, raycasts, events } =
    ctx;
  const newPiece = placeNewPiece(
    newBoard,
    attacker,
    action,
    attackerSkill,
    events,
  );
  emitPurifyReveal(action.coord, attackerSkill, events);
  processRaycastEvents(raycasts, newBoard, newPiece, action.coord, events);

  const counterCoord = findEnemyCounterCoord(
    state.board,
    ctx.capturedCoords,
    attacker.teamId,
  );
  const bombQueue = [];
  const processedBombs = new Set();
  const resolutionCtx = {
    ...ctx,
    newPiece,
    counterCoord,
    bombQueue,
    processedBombs,
  };

  if (counterCoord && attackerSkill !== "PIERCE") {
    resolveCounterTrap(resolutionCtx);
  } else {
    resolveStandardFlips(resolutionCtx);
  }

  processBombQueue(newBoard, state.size, bombQueue, processedBombs, events);
  return finalizeTurn({
    ...ctx,
    actionPlayerId: action.playerId,
    consecutivePasses: 0,
  });
}

function buildPlacementContext(
  state,
  newBoard,
  newPlayers,
  attacker,
  action,
  events,
) {
  const attackerSkill = validatePlacementAction(
    state,
    newBoard,
    attacker,
    action,
  );
  const raycasts = collectAllRaycasts(
    state.board,
    state.size,
    action.coord,
    attacker.teamId,
    attackerSkill,
  );
  return {
    state,
    newBoard,
    newPlayers,
    attacker,
    action,
    attackerSkill,
    raycasts,
    capturedCoords: collectCapturedCoords(raycasts),
    events,
  };
}

export function dispatch(state, action) {
  if (state.isGameOver) {
    throw new Error("Game is already over");
  }

  const events = [];
  const newBoard = cloneBoard(state.board);
  const newPlayers = clonePlayers(state.players);
  const attacker = newPlayers.find((p) => p.id === action.playerId);
  if (!attacker) {
    throw new Error("Player not found in state");
  }

  if (action.type === "PASS_TURN") {
    return handlePassTurn(
      state,
      newBoard,
      newPlayers,
      attacker,
      action,
      events,
    );
  }

  const ctx = buildPlacementContext(
    state,
    newBoard,
    newPlayers,
    attacker,
    action,
    events,
  );
  if (
    ctx.capturedCoords.length === 0 &&
    !isOptimisticBlockedMove(state, action, ctx.attackerSkill)
  ) {
    return handlePioneerPlacement(ctx);
  }

  return handleStandardPlacement(ctx);
}

export function resolveAction(state, action) {
  return dispatch(state, action);
}
