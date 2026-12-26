// Pure board projection helpers for deterministic step-by-step event playback.

export function projectPiecePlaced(board, pos, piece) {
  return board.map((row, rY) =>
    row.map((cell, rX) => (rX === pos.x && rY === pos.y ? { ...piece } : cell)),
  );
}

export function projectPieceRevealed(board, pos, skillType) {
  return board.map((row, rY) =>
    row.map((cell, rX) =>
      rX === pos.x && rY === pos.y && cell
        ? { ...cell, skillType, isRevealed: true }
        : cell,
    ),
  );
}

export function projectPieceFlipped(board, pos, toTeamId) {
  return board.map((row, rY) =>
    row.map((cell, rX) =>
      rX === pos.x && rY === pos.y && cell
        ? {
            ...cell,
            teamId: toTeamId,
            skillType: cell.skillType === "BOMB" ? cell.skillType : "NONE",
            duration: undefined,
            isRevealed: true,
          }
        : cell,
    ),
  );
}

export function projectAreaCapture(board, coords, teamId, options = {}) {
  const coordSet = new Set(coords.map((c) => `${c.x},${c.y}`));
  const clearCenterKey = options.clearCenter
    ? `${options.clearCenter.x},${options.clearCenter.y}`
    : "";

  return board.map((row, rY) =>
    row.map((cell, rX) => {
      const key = `${rX},${rY}`;
      if (!cell) return null;
      if (key === clearCenterKey) {
        return {
          ...cell,
          teamId,
          skillType: "NONE",
          duration: undefined,
          isRevealed: true,
        };
      }
      if (!coordSet.has(key)) {
        return cell;
      }
      if (cell.skillType === "PIERCE") {
        return { ...cell, isRevealed: true };
      }
      return {
        ...cell,
        teamId,
        skillType: cell.skillType === "BOMB" ? cell.skillType : "NONE",
        duration: undefined,
        isRevealed: true,
      };
    }),
  );
}

export function projectPurifyPulse(
  board,
  affectedCoords,
  teamId,
  center = null,
  remainingDuration,
) {
  const affectedSet = new Set(affectedCoords.map((c) => `${c.x},${c.y}`));
  const centerKey = center ? `${center.x},${center.y}` : "";

  return board.map((row, rY) =>
    row.map((cell, rX) => {
      if (!cell) return null;
      const key = `${rX},${rY}`;

      let nextCell = cell;
      if (affectedSet.has(key)) {
        const nextSkill =
          cell.skillType === "BOMB" || cell.skillType === "COUNTER"
            ? "NONE"
            : cell.skillType;
        nextCell = {
          ...cell,
          teamId,
          skillType: nextSkill,
          isRevealed: true,
        };
      }

      if (key === centerKey && remainingDuration !== undefined) {
        return {
          ...nextCell,
          duration: remainingDuration,
          skillType: remainingDuration <= 0 ? "NONE" : nextCell.skillType,
        };
      }

      return nextCell;
    }),
  );
}

/**
 * Pure single-event reducer projecting an engine event onto an immutable board snapshot.
 */
export function applyEventToBoard(board, event) {
  switch (event.type) {
    case "PIECE_PLACED":
    case "PIONEER_PLACED":
      return projectPiecePlaced(board, event.coord, event.piece);
    case "PIECE_REVEALED":
      return projectPieceRevealed(board, event.coord, event.skillType);
    case "FLIP_BATCH": {
      let next = board;
      for (const coord of event.coords) {
        next = projectPieceFlipped(next, coord, event.toTeamId);
      }
      return next;
    }
    case "COUNTER_TRIGGERED":
      return projectAreaCapture(
        board,
        [...event.reversedCoords, event.coord],
        event.defenderTeamId,
        { clearCenter: event.coord },
      );
    case "BOMB_TRIGGERED":
      return projectAreaCapture(board, event.blastCoords, event.teamId, {
        clearCenter: event.coord,
      });
    case "PURIFY_PULSE":
      return projectPurifyPulse(
        board,
        event.affectedCoords,
        event.teamId,
        event.coord,
        event.remainingDuration,
      );
    default:
      return board;
  }
}
