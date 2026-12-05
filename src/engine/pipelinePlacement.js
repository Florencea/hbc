import { IllegalMoveError, isWithinDropZone, setPiece } from "./map.js";
import { getLegalMoves, getPioneerMoves, isValidCoord } from "./raycast.js";
import { sanitizeForViewer } from "./sanitize.js";
import { finalizeTurn } from "./pipelineTurn.js";

export function validatePlacementAction(state, newBoard, attacker, action) {
  if (action.playerId !== state.activePlayerId) {
    throw new Error("Not active player's turn");
  }
  if (
    state.isDropPhase &&
    attacker.dropZone &&
    !isWithinDropZone(action.coord, attacker.dropZone)
  ) {
    throw new IllegalMoveError(
      "Placement outside assigned drop zone during Drop Phase",
    );
  }
  if (!isValidCoord(state.size, action.coord)) {
    throw new Error("Target coordinate is out of bounds");
  }
  if (newBoard[action.coord.y]?.[action.coord.x] !== null) {
    throw new Error("Target coordinate is already occupied");
  }

  const attackerSkill = action.skillType ?? "NONE";
  if (
    action.skillType &&
    action.skillType !== "NONE" &&
    attacker.hand[action.skillType] <= 0
  ) {
    throw new Error("Player does not have this skill in hand");
  }
  if (attacker.isForcedSpecial && attackerSkill === "NONE") {
    throw new Error("Forced special move required: hand cap reached");
  }
  return attackerSkill;
}

export function collectCapturedCoords(raycasts) {
  const capturedMap = new Map();
  for (const ray of raycasts) {
    for (const c of ray.capturedCoords) {
      capturedMap.set(`${c.x.toString()},${c.y.toString()}`, c);
    }
  }
  return [...capturedMap.values()];
}

export function placeNewPiece(
  newBoard,
  attacker,
  action,
  attackerSkill,
  events,
) {
  if (action.skillType && action.skillType !== "NONE") {
    attacker.hand[action.skillType] -= 1;
    attacker.isForcedSpecial = false;
  }

  const isPurify = attackerSkill === "PURIFY";
  const newPiece = {
    teamId: attacker.teamId,
    playerId: attacker.id,
    skillType: attackerSkill,
    isRevealed: isPurify || attackerSkill === "NONE",
    duration: isPurify ? 3 : undefined,
  };
  setPiece(newBoard, action.coord.x, action.coord.y, newPiece);

  events.push({
    type: "PIECE_PLACED",
    coord: action.coord,
    piece: { ...newPiece },
  });

  return newPiece;
}

export function emitPurifyReveal(actionCoord, attackerSkill, events) {
  if (attackerSkill === "PURIFY") {
    events.push({
      type: "PIECE_REVEALED",
      coord: actionCoord,
      skillType: "PURIFY",
      reason: "AURA",
    });
  }
}

export function isOptimisticBlockedMove(state, action, attackerSkill) {
  const optimisticState = sanitizeForViewer(state, action.playerId);
  const optimisticMoves = getLegalMoves(
    optimisticState,
    action.playerId,
    attackerSkill,
  );
  return optimisticMoves.some(
    (c) => c.x === action.coord.x && c.y === action.coord.y,
  );
}

export function handlePioneerPlacement(ctx) {
  const {
    state,
    newBoard,
    newPlayers,
    attacker,
    action,
    attackerSkill,
    events,
  } = ctx;
  const standardMoves = getLegalMoves(state, action.playerId, attackerSkill);
  if (standardMoves.length > 0) {
    throw new IllegalMoveError("Illegal move: must capture at least one piece");
  }

  const pioneerMoves = getPioneerMoves(state, action.playerId);
  const isValidPioneer = pioneerMoves.some(
    (c) => c.x === action.coord.x && c.y === action.coord.y,
  );
  if (!isValidPioneer) {
    throw new IllegalMoveError(
      "Illegal pioneer move: target must be within 2 tiles of friendly territory",
    );
  }

  const newPiece = placeNewPiece(
    newBoard,
    attacker,
    action,
    attackerSkill,
    events,
  );
  events.push({
    type: "PIONEER_PLACED",
    coord: action.coord,
    playerId: action.playerId,
    piece: { ...newPiece },
  });
  emitPurifyReveal(action.coord, attackerSkill, events);

  return finalizeTurn({
    state,
    newBoard,
    newPlayers,
    attacker,
    actionPlayerId: action.playerId,
    events,
    consecutivePasses: 0,
  });
}
