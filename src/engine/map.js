export class IllegalMoveError extends Error {
  constructor(message) {
    super(message);
    this.name = "IllegalMoveError";
  }
}

export function getDistance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function isWithinDropZone(coord, dropZone) {
  return getDistance(coord, dropZone.center) <= dropZone.radius;
}

export function createNeutralPiece() {
  return {
    teamId: 0,
    playerId: 0,
    skillType: "NONE",
    isRevealed: true,
  };
}

export function setPiece(board, x, y, piece) {
  const row = board[y];
  if (row) {
    row[x] = piece;
  }
}

export function getPiece(board, x, y) {
  return board[y]?.[x] ?? null;
}

function createEmptyBoard(size) {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  );
}

function createStartingPiece(teamId, playerId) {
  return {
    teamId,
    playerId,
    skillType: "NONE",
    isRevealed: true,
  };
}

function isInBounds(coord, size) {
  return coord.x >= 0 && coord.x < size && coord.y >= 0 && coord.y < size;
}

function placePlayerAnchors(board, dropZones, size, players, anchorPositions) {
  players.forEach((player, idx) => {
    const anchor = anchorPositions[idx % anchorPositions.length];
    if (anchor && isInBounds(anchor, size)) {
      setPiece(
        board,
        anchor.x,
        anchor.y,
        createStartingPiece(player.teamId, player.id),
      );
      dropZones.set(player.id, {
        center: { x: anchor.x, y: anchor.y },
        radius: 3,
      });
    }
  });
}

function placeCrossroadsCenter(board, mid, p1, p2) {
  const p1Team = p1 ? p1.teamId : 1;
  const p1Id = p1 ? p1.id : 1;
  const p2Team = p2 ? p2.teamId : 2;
  const p2Id = p2 ? p2.id : 2;

  setPiece(board, mid - 1, mid - 1, createStartingPiece(p1Team, p1Id));
  setPiece(board, mid, mid - 1, createStartingPiece(p2Team, p2Id));
  setPiece(board, mid - 1, mid, createStartingPiece(p2Team, p2Id));
  setPiece(board, mid, mid, createStartingPiece(p1Team, p1Id));
}

function getCrossroadsNeutralCoords(mid) {
  return [
    { x: mid - 2, y: mid - 1 },
    { x: mid - 2, y: mid },
    { x: mid + 1, y: mid - 1 },
    { x: mid + 1, y: mid },
    { x: mid - 1, y: mid - 2 },
    { x: mid, y: mid + 1 },
    { x: mid - 2, y: mid - 2 },
    { x: mid + 1, y: mid - 2 },
    { x: mid - 2, y: mid + 1 },
    { x: mid + 1, y: mid + 1 },
  ];
}

function assignCrossroadsDropZones(dropZones, mid, players) {
  const centers = [
    { x: mid - 1, y: mid - 1 },
    { x: mid, y: mid },
    { x: mid, y: mid - 1 },
    { x: mid - 1, y: mid },
  ];

  for (let i = 0; i < centers.length; i++) {
    const player = players[i];
    const center = centers[i];
    if (player && center) {
      dropZones.set(player.id, { center, radius: 3 });
    }
  }
}

function generateCrossroadsMap(size, players) {
  const board = createEmptyBoard(size);
  const dropZones = new Map();
  const mid = Math.floor(size / 2);
  const [p1, p2] = players;

  placeCrossroadsCenter(board, mid, p1, p2);

  for (const coord of getCrossroadsNeutralCoords(mid)) {
    if (isInBounds(coord, size) && getPiece(board, coord.x, coord.y) === null) {
      setPiece(board, coord.x, coord.y, createNeutralPiece());
    }
  }

  assignCrossroadsDropZones(dropZones, mid, players);
  return { board, dropZones };
}

function createIsland2x2(startX, startY) {
  return [
    { x: startX, y: startY },
    { x: startX + 1, y: startY },
    { x: startX, y: startY + 1 },
    { x: startX + 1, y: startY + 1 },
  ];
}

function generateArchipelagoMap(size, players) {
  const board = createEmptyBoard(size);
  const dropZones = new Map();
  const offset = Math.max(2, Math.floor(size / 5));

  const islands = [
    createIsland2x2(offset, offset),
    createIsland2x2(size - offset - 2, size - offset - 2),
    createIsland2x2(size - offset - 2, offset),
    createIsland2x2(offset, size - offset - 2),
  ];

  for (const island of islands) {
    for (const coord of island) {
      if (isInBounds(coord, size)) {
        setPiece(board, coord.x, coord.y, createNeutralPiece());
      }
    }
  }

  const playerAnchorPositions = [
    { x: offset - 1, y: offset },
    { x: size - offset, y: size - offset - 1 },
    { x: size - offset, y: offset },
    { x: offset - 1, y: size - offset - 1 },
  ];

  placePlayerAnchors(board, dropZones, size, players, playerAnchorPositions);
  return { board, dropZones };
}

function placeTrenchNeutrals(board, size, mid) {
  for (let x = mid - 2; x <= mid + 1; x++) {
    setPiece(board, x, mid, createNeutralPiece());
  }
  for (let y = mid - 2; y <= mid + 1; y++) {
    setPiece(board, mid, y, createNeutralPiece());
  }

  const outerCoords = [
    { x: 3, y: mid },
    { x: 4, y: mid },
    { x: size - 5, y: mid },
    { x: size - 4, y: mid },
    { x: mid, y: 3 },
    { x: mid, y: 4 },
    { x: mid, y: size - 5 },
    { x: mid, y: size - 4 },
  ];

  for (const coord of outerCoords) {
    setPiece(board, coord.x, coord.y, createNeutralPiece());
  }
}

function generateTrenchesMap(size, players) {
  const board = createEmptyBoard(size);
  const dropZones = new Map();
  const mid = Math.floor(size / 2);

  placeTrenchNeutrals(board, size, mid);

  const anchorPositions = [
    { x: 2, y: mid },
    { x: size - 3, y: mid },
    { x: mid, y: 2 },
    { x: mid, y: size - 3 },
  ];

  placePlayerAnchors(board, dropZones, size, players, anchorPositions);
  return { board, dropZones };
}

export function generateMap(preset, size, players) {
  switch (preset) {
    case "ARCHIPELAGO":
      return generateArchipelagoMap(size, players);
    case "TRENCHES":
      return generateTrenchesMap(size, players);
    default:
      return generateCrossroadsMap(size, players);
  }
}
