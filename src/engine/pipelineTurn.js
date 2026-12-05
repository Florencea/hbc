import { SKILL_SPECS, SPECIAL_SKILL_TYPES } from "./constants.js";
import { isValidCoord } from "./raycast.js";
import { revealPiercePiece } from "./pipelineBombs.js";

function applyTurnEndUpkeep(player, events) {
  for (const skill of SPECIAL_SKILL_TYPES) {
    if (player.hand[skill] >= SKILL_SPECS[skill].maxHand) {
      player.charge[skill] = 0;
      continue;
    }

    player.charge[skill] += 1;
    if (player.charge[skill] >= SKILL_SPECS[skill].cd) {
      player.hand[skill] += 1;
      player.charge[skill] = 0;
      events.push({
        type: "SKILL_ACQUIRED",
        playerId: player.id,
        skillType: skill,
        currentHandCount: player.hand[skill],
      });
    }
  }

  const isHandSaturated = SPECIAL_SKILL_TYPES.every(
    (skill) => player.hand[skill] >= SKILL_SPECS[skill].maxHand,
  );
  if (isHandSaturated && !player.isForcedSpecial) {
    player.isForcedSpecial = true;
    events.push({
      type: "FORCED_SPECIAL_TRIGGERED",
      playerId: player.id,
    });
  }
}

function collectSortedPurifyPieces(board, size, activeTeamId) {
  const purifyPieces = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const piece = board[y]?.[x];
      if (piece?.skillType === "PURIFY") {
        purifyPieces.push({ coord: { x, y }, piece });
      }
    }
  }

  if (activeTeamId !== undefined) {
    purifyPieces.sort((a, b) => {
      const aActive = a.piece.teamId === activeTeamId ? 1 : 0;
      const bActive = b.piece.teamId === activeTeamId ? 1 : 0;
      return bActive - aActive;
    });
  }

  return purifyPieces;
}

function applyPurifyCell(
  board,
  size,
  coord,
  purifierTeamId,
  affectedCoords,
  events,
) {
  if (!isValidCoord(size, coord)) return;
  const target = board[coord.y]?.[coord.x];
  if (!target) return;

  if (target.skillType === "PIERCE") {
    revealPiercePiece(target, coord, "AURA", events);
    return;
  }

  if (target.teamId === purifierTeamId) return;

  target.teamId = purifierTeamId;
  if (target.skillType === "BOMB" || target.skillType === "COUNTER") {
    target.skillType = "NONE";
    target.isRevealed = true;
  } else if (target.skillType === "WALL" || target.skillType === "PURIFY") {
    target.isRevealed = true;
  }
  affectedCoords.push(coord);
}

function applySinglePurifyPulse(board, size, coord, piece, events) {
  const affectedCoords = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      applyPurifyCell(
        board,
        size,
        { x: coord.x + dx, y: coord.y + dy },
        piece.teamId,
        affectedCoords,
        events,
      );
    }
  }

  piece.duration = (piece.duration ?? 3) - 1;
  if (piece.duration <= 0) {
    piece.skillType = "NONE";
  }

  events.push({
    type: "PURIFY_PULSE",
    coord,
    center: coord,
    teamId: piece.teamId,
    factionId: piece.teamId,
    affectedCoords,
    affected: affectedCoords,
    remainingDuration: Math.max(0, piece.duration ?? 0),
  });
}

function applyPurifyPulses(board, size, events, activeTeamId) {
  const purifyPieces = collectSortedPurifyPieces(board, size, activeTeamId);
  for (const { coord, piece } of purifyPieces) {
    if (piece.skillType === "PURIFY") {
      applySinglePurifyPulse(board, size, coord, piece, events);
    }
  }
}

function hasEmptyBoardCell(board, size) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (board[y]?.[x] === null) {
        return true;
      }
    }
  }
  return false;
}

function checkGameOver(
  board,
  size,
  consecutivePasses,
  playerCount,
  isDropPhase,
) {
  if (!isDropPhase && consecutivePasses >= playerCount) {
    return true;
  }
  return !hasEmptyBoardCell(board, size);
}

function calculateWinnerTeam(board, size) {
  const counts = new Map();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const piece = board[y]?.[x];
      if (piece && piece.teamId !== 0) {
        counts.set(piece.teamId, (counts.get(piece.teamId) ?? 0) + 1);
      }
    }
  }

  let maxCount = -1;
  let winner = null;
  let isTie = false;

  for (const [teamId, count] of counts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      winner = teamId;
      isTie = false;
    } else if (count === maxCount) {
      isTie = true;
    }
  }

  return isTie ? null : winner;
}

function advanceDropPhase(state, events) {
  let { isDropPhase, dropTurnsRemaining } = state;
  if (!isDropPhase) {
    return { isDropPhase, dropTurnsRemaining };
  }

  dropTurnsRemaining -= 1;
  if (dropTurnsRemaining <= 0) {
    isDropPhase = false;
    dropTurnsRemaining = 0;
    events.push({ type: "DROP_PHASE_ENDED" });
  }
  return { isDropPhase, dropTurnsRemaining };
}

function resolveGameOverState(
  newBoard,
  size,
  consecutivePasses,
  playerCount,
  isDropPhase,
  events,
) {
  const isGameOver = checkGameOver(
    newBoard,
    size,
    consecutivePasses,
    playerCount,
    isDropPhase,
  );
  let winnerTeamId = null;
  if (isGameOver) {
    winnerTeamId = calculateWinnerTeam(newBoard, size);
    events.push({ type: "GAME_OVER", winnerTeamId });
  }
  return { isGameOver, winnerTeamId };
}

function buildNextTurnState(ctx, nextPlayer, phaseState, gameOverState) {
  return {
    ...ctx.state,
    board: ctx.newBoard,
    size: ctx.state.size,
    currentTurn: ctx.state.currentTurn + 1,
    activePlayerId: nextPlayer.id,
    players: ctx.newPlayers,
    isGameOver: gameOverState.isGameOver,
    winnerTeamId: gameOverState.winnerTeamId,
    mapPreset: ctx.state.mapPreset,
    isDropPhase: phaseState.isDropPhase,
    dropTurnsRemaining: phaseState.dropTurnsRemaining,
    consecutivePasses: ctx.consecutivePasses,
  };
}

export function finalizeTurn(ctx) {
  const { state, newBoard, newPlayers, attacker, actionPlayerId, events } = ctx;

  applyPurifyPulses(newBoard, state.size, events, attacker.teamId);
  applyTurnEndUpkeep(attacker, events);

  const phaseState = advanceDropPhase(state, events);
  const activeIdx = newPlayers.findIndex((p) => p.id === actionPlayerId);
  const nextPlayer =
    newPlayers[(activeIdx + 1) % newPlayers.length] ?? attacker;

  events.push({
    type: "TURN_CHANGED",
    previousPlayerId: actionPlayerId,
    nextPlayerId: nextPlayer.id,
    turn: state.currentTurn + 1,
  });

  const gameOverState = resolveGameOverState(
    newBoard,
    state.size,
    ctx.consecutivePasses,
    newPlayers.length,
    phaseState.isDropPhase,
    events,
  );

  return {
    nextState: buildNextTurnState(ctx, nextPlayer, phaseState, gameOverState),
    events,
  };
}
