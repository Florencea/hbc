import { generateMap } from "./map.js";

function createEmptyHand() {
  return {
    NONE: Infinity,
    WALL: 0,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 0,
  };
}

function createEmptyCharge() {
  return {
    NONE: 0,
    WALL: 0,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 0,
  };
}

function createDefaultPlayer(id, teamId, name) {
  return {
    id,
    teamId,
    name,
    hand: createEmptyHand(),
    charge: createEmptyCharge(),
    isForcedSpecial: false,
  };
}

function normalizePlayer(player) {
  return {
    id: player.id,
    teamId: player.teamId,
    name: player.name,
    hand: player.hand ? { ...player.hand } : createEmptyHand(),
    charge: player.charge ? { ...player.charge } : createEmptyCharge(),
    isForcedSpecial: player.isForcedSpecial ?? false,
    dropZone: player.dropZone ? { ...player.dropZone } : undefined,
  };
}

function parseInitialOptions(optionsOrSize, players, mapPreset) {
  let size = 16;
  let preset = "CROSSROADS";
  let rawPlayers = players;

  if (typeof optionsOrSize === "number") {
    size = optionsOrSize;
    if (mapPreset) {
      preset = mapPreset;
    }
  } else if (typeof optionsOrSize === "string") {
    preset = optionsOrSize;
  } else if (optionsOrSize && typeof optionsOrSize === "object") {
    size = optionsOrSize.boardSize ?? 16;
    preset = optionsOrSize.mapPreset ?? "CROSSROADS";
    rawPlayers = optionsOrSize.players ?? players;
  }

  return { size, preset, rawPlayers };
}

export function createInitialState(optionsOrSize, players, mapPreset) {
  const { size, preset, rawPlayers } = parseInitialOptions(
    optionsOrSize,
    players,
    mapPreset,
  );

  const initializedPlayers = rawPlayers
    ? rawPlayers.map((p) => normalizePlayer(p))
    : [
        createDefaultPlayer(1, 1, "Player 1"),
        createDefaultPlayer(2, 2, "Player 2"),
      ];

  const { board, dropZones } = generateMap(preset, size, initializedPlayers);

  for (const player of initializedPlayers) {
    player.dropZone ??= dropZones.get(player.id);
  }

  return {
    board,
    size,
    currentTurn: 1,
    activePlayerId: initializedPlayers[0]?.id ?? 1,
    players: initializedPlayers,
    isGameOver: false,
    winnerTeamId: null,
    mapPreset: preset,
    isDropPhase: true,
    dropTurnsRemaining: initializedPlayers.length * 2,
    consecutivePasses: 0,
  };
}

export function createInitialGame(optionsOrSize, players, mapPreset) {
  const state = createInitialState(optionsOrSize, players, mapPreset);
  const events = [
    {
      type: "DROP_PHASE_STARTED",
      mapPreset: state.mapPreset,
      players: state.players
        .filter((p) => p.dropZone !== undefined)
        .map((p) => ({ playerId: p.id, dropZone: p.dropZone })),
    },
  ];
  return { state, events };
}

export function cloneBoard(board) {
  return board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
}

export function clonePlayers(players) {
  return players.map((p) => ({
    ...p,
    hand: { ...p.hand },
    charge: { ...p.charge },
    dropZone: p.dropZone
      ? {
          center: { ...p.dropZone.center },
          radius: p.dropZone.radius,
        }
      : undefined,
  }));
}
