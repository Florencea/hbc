function createMaskedSkillRecord() {
  return {
    NONE: 0,
    WALL: 0,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 0,
  };
}

function sanitizePiece(piece, viewerTeamId) {
  if (!piece) return null;

  // Revealed pieces and teammate pieces remain visible
  if (piece.isRevealed || piece.teamId === viewerTeamId) {
    return { ...piece };
  }

  // Opponents see unrevealed pieces as normal pieces (skillType: NONE)
  return {
    ...piece,
    skillType: "NONE",
  };
}

function sanitizePlayer(player, viewerTeamId) {
  // Teammates and the viewer can see full telemetry
  if (player.teamId === viewerTeamId) {
    return {
      ...player,
      hand: { ...player.hand },
      charge: { ...player.charge },
    };
  }

  // Opponents: mask hand, charge, and isForcedSpecial
  return {
    ...player,
    hand: createMaskedSkillRecord(),
    charge: createMaskedSkillRecord(),
    isForcedSpecial: false,
  };
}

export function sanitizeForViewer(state, viewerPlayerId) {
  const viewer = state.players.find((p) => p.id === viewerPlayerId);
  const viewerTeamId = viewer?.teamId ?? -1;

  const maskedBoard = state.board.map((row) =>
    row.map((piece) => sanitizePiece(piece, viewerTeamId)),
  );
  const maskedPlayers = state.players.map((player) =>
    sanitizePlayer(player, viewerTeamId),
  );

  return {
    ...state,
    board: maskedBoard,
    players: maskedPlayers,
  };
}
