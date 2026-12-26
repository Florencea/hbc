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

function buildPlayerTeamMap(players) {
  const map = new Map();
  for (const player of players) {
    map.set(player.id, player.teamId);
  }
  return map;
}

function sanitizeEvent(event, viewerTeamId, playerTeams) {
  if (event.type === "PIECE_PLACED" || event.type === "PIONEER_PLACED") {
    return {
      ...event,
      piece: sanitizePiece(event.piece, viewerTeamId),
    };
  }

  if (
    event.type === "SKILL_ACQUIRED" ||
    event.type === "FORCED_SPECIAL_TRIGGERED"
  ) {
    const ownerTeamId = playerTeams.get(event.playerId);
    if (ownerTeamId !== viewerTeamId) {
      return null;
    }
  }

  return event;
}

export function sanitizeEventsForViewer(events, players, viewerPlayerId) {
  const viewer = players.find((p) => p.id === viewerPlayerId);
  const viewerTeamId = viewer?.teamId ?? -1;
  const playerTeams = buildPlayerTeamMap(players);
  const masked = [];

  for (const event of events) {
    const sanitized = sanitizeEvent(event, viewerTeamId, playerTeams);
    if (sanitized !== null) {
      masked.push(sanitized);
    }
  }

  return masked;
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
