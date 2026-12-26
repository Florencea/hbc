import { dispatch } from "./pipeline.js";
import { collectAllRaycasts, getLegalMoves } from "./raycast.js";
import { SKILL_SPECS } from "./constants.js";

export const ALL_SPECIAL_SKILLS = [
  "WALL",
  "PIERCE",
  "BOMB",
  "PURIFY",
  "COUNTER",
];

export function getActionCoord(action) {
  return "coord" in action ? action.coord : null;
}

export function compareDecisions(a, b) {
  if (Math.abs(b.score - a.score) > 1e-6) {
    return b.score - a.score;
  }
  const aCoord = getActionCoord(a.action);
  const bCoord = getActionCoord(b.action);
  if (aCoord && bCoord) {
    if (aCoord.y !== bCoord.y) return aCoord.y - bCoord.y;
    return aCoord.x - bCoord.x;
  }
  return 0;
}

export function pickFirstExecutableAction(state, decisions) {
  for (const decision of decisions) {
    try {
      dispatch(state, decision.action);
      return decision.action;
    } catch {
      continue;
    }
  }
  return null;
}

function isCXSquare(coord, size) {
  const { x, y } = coord;
  const last = size - 1;

  if ((x === 1 && y === 0) || (x === 0 && y === 1) || (x === 1 && y === 1)) {
    return { isCX: true, corner: { x: 0, y: 0 } };
  }
  if (
    (x === last - 1 && y === 0) ||
    (x === last && y === 1) ||
    (x === last - 1 && y === 1)
  ) {
    return { isCX: true, corner: { x: last, y: 0 } };
  }
  if (
    (x === 0 && y === last - 1) ||
    (x === 1 && y === last) ||
    (x === 1 && y === last - 1)
  ) {
    return { isCX: true, corner: { x: 0, y: last } };
  }
  if (
    (x === last - 1 && y === last) ||
    (x === last && y === last - 1) ||
    (x === last - 1 && y === last - 1)
  ) {
    return { isCX: true, corner: { x: last, y: last } };
  }
  return null;
}

/**
 * Calculates the positional weight of a coordinate on an N x N board.
 */
export function getPositionalWeight(coord, board, size) {
  const { x, y } = coord;
  const last = size - 1;

  const isCorner =
    (x === 0 && y === 0) ||
    (x === last && y === 0) ||
    (x === 0 && y === last) ||
    (x === last && y === last);

  if (isCorner) return 100;

  const cx = isCXSquare(coord, size);
  if (cx && board[cx.corner.y]?.[cx.corner.x] === null) {
    return -30;
  }

  if (x === 0 || x === last || y === 0 || y === last) {
    return 20;
  }

  return 0;
}

export function isEdgeCoord(size, coord) {
  return (
    coord.x === 0 ||
    coord.x === size - 1 ||
    coord.y === 0 ||
    coord.y === size - 1
  );
}

export function isChokePoint(board, size, coord) {
  let emptyCount = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = coord.x + dx;
      const ny = coord.y + dy;
      if (
        nx >= 0 &&
        nx < size &&
        ny >= 0 &&
        ny < size &&
        board[ny]?.[nx] === null
      ) {
        emptyCount++;
      }
    }
  }
  return emptyCount <= 2;
}

export function countEnemyOrNeutralIn3x3(board, size, coord, friendlyTeamId) {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = coord.x + dx;
      const ny = coord.y + dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
      const piece = board[ny]?.[nx];
      if (piece && piece.teamId !== friendlyTeamId) {
        count++;
      }
    }
  }
  return count;
}

/**
 * Checks whether an opponent player has their COUNTER skill charged or ready to deploy.
 */
export function isOpponentCounterReady(state, friendlyTeamId) {
  for (const player of state.players) {
    if (
      player.teamId !== friendlyTeamId &&
      (player.hand.COUNTER > 0 ||
        player.charge.COUNTER >= SKILL_SPECS.COUNTER.cd)
    ) {
      return true;
    }
  }
  return state.currentTurn >= SKILL_SPECS.COUNTER.cd;
}

function hasUnrevealedEnemyInRay(board, capturedCoords, friendlyTeamId) {
  return capturedCoords.some((c) => {
    const piece = board[c.y]?.[c.x];
    return (
      piece !== null &&
      piece !== undefined &&
      piece.teamId !== friendlyTeamId &&
      !piece.isRevealed
    );
  });
}

/**
 * Evaluates trap risk and corner security blunder penalties for a candidate move.
 */
export function calculateRiskScore(
  board,
  size,
  coord,
  friendlyTeamId,
  skill,
  isCounterReady,
  precomputedRaycasts,
) {
  let riskPenalty = 0;

  if (isCounterReady && skill !== "PIERCE") {
    const raycasts =
      precomputedRaycasts ??
      collectAllRaycasts(board, size, coord, friendlyTeamId, skill);
    for (const r of raycasts) {
      if (
        r.capturedCoords.length > 2 &&
        hasUnrevealedEnemyInRay(board, r.capturedCoords, friendlyTeamId)
      ) {
        riskPenalty += 70 + r.capturedCoords.length * 10;
      }
    }
  }

  const cx = isCXSquare(coord, size);
  if (cx && board[cx.corner.y]?.[cx.corner.x] === null) {
    riskPenalty += 45;
  }

  return riskPenalty;
}

function scoreCorners(board, size, aiTeamId) {
  const last = size - 1;
  const corners = [
    { x: 0, y: 0 },
    { x: last, y: 0 },
    { x: 0, y: last },
    { x: last, y: last },
  ];

  let score = 0;
  for (const corner of corners) {
    const p = board[corner.y]?.[corner.x];
    if (!p) continue;
    if (p.teamId === aiTeamId) score += 120;
    else if (p.teamId !== 0) score -= 120;
  }
  return score;
}

function scoreBoardMaterial(board, size, aiTeamId) {
  let score = 0;
  let aiPieceCount = 0;
  let oppPieceCount = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const piece = board[y]?.[x];
      if (!piece) continue;
      if (piece.teamId === aiTeamId) {
        aiPieceCount++;
        score += getPositionalWeight({ x, y }, board, size);
      } else if (piece.teamId !== 0) {
        oppPieceCount++;
        score -= getPositionalWeight({ x, y }, board, size);
      }
    }
  }

  return score + (aiPieceCount - oppPieceCount) * 2;
}

function scoreSkillInventory(aiPlayer) {
  if (!aiPlayer) return 0;
  let specialsCount = 0;
  for (const sk of ALL_SPECIAL_SKILLS) {
    const val = aiPlayer.hand[sk];
    specialsCount += Number.isFinite(val) ? val : SKILL_SPECS[sk].maxHand;
  }
  return specialsCount * 8;
}

/**
 * Static board evaluation function for Minimax leaf states.
 */
export function evaluateBoardState(state, aiPlayerId, aiTeamId) {
  if (state.isGameOver) {
    if (state.winnerTeamId === aiTeamId) return 10000;
    if (state.winnerTeamId === null) return 0;
    return -10000;
  }

  let score =
    scoreCorners(state.board, state.size, aiTeamId) +
    scoreBoardMaterial(state.board, state.size, aiTeamId);

  const aiMobility = getLegalMoves(state, aiPlayerId, "NONE").length;
  const oppPlayer = state.players.find((p) => p.teamId !== aiTeamId);
  const oppMobility = oppPlayer
    ? getLegalMoves(state, oppPlayer.id, "NONE").length
    : 0;
  score += (aiMobility - oppMobility) * 6;

  const aiPlayer = state.players.find((p) => p.id === aiPlayerId);
  return score + scoreSkillInventory(aiPlayer);
}
