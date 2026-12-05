import { DIRECTIONS, isValidCoord } from "./raycast.js";

export function coordKey(x, y) {
  return `${x.toString()},${y.toString()}`;
}

export function revealPiercePiece(piece, coord, reason, events) {
  if (piece.isRevealed) return;
  piece.isRevealed = true;
  events.push({
    type: "PIECE_REVEALED",
    coord,
    pos: coord,
    skillType: "PIERCE",
    reason,
  });
}

export function enqueueAdjacentBombs(
  newBoard,
  size,
  origin,
  teamId,
  bombQueue,
  processedBombs,
) {
  for (const dir of DIRECTIONS) {
    const nx = origin.x + dir.x;
    const ny = origin.y + dir.y;
    if (!isValidCoord(size, { x: nx, y: ny })) continue;

    const adjPiece = newBoard[ny]?.[nx];
    const key = coordKey(nx, ny);
    if (adjPiece?.skillType === "BOMB" && !processedBombs.has(key)) {
      processedBombs.add(key);
      bombQueue.push({ coord: { x: nx, y: ny }, teamId });
    }
  }
}

function applyBombBlastCell(
  newBoard,
  size,
  coord,
  bombTeamId,
  bombQueue,
  processedBombs,
  blastCoords,
  events,
) {
  if (!isValidCoord(size, coord)) return;
  const targetPiece = newBoard[coord.y]?.[coord.x];
  if (!targetPiece) return;

  if (targetPiece.skillType === "PIERCE") {
    revealPiercePiece(targetPiece, coord, "TRIGGER", events);
    return;
  }

  blastCoords.push(coord);
  const prevSkill = targetPiece.skillType;
  const key = coordKey(coord.x, coord.y);

  if (prevSkill === "BOMB" && !processedBombs.has(key)) {
    processedBombs.add(key);
    bombQueue.push({ coord, teamId: bombTeamId });
  }

  if (prevSkill === "COUNTER") {
    targetPiece.skillType = "NONE";
    targetPiece.isRevealed = true;
    enqueueAdjacentBombs(
      newBoard,
      size,
      coord,
      bombTeamId,
      bombQueue,
      processedBombs,
    );
  }

  targetPiece.teamId = bombTeamId;
  if (targetPiece.skillType !== "BOMB") {
    targetPiece.skillType = "NONE";
    targetPiece.isRevealed = true;
  }
}

export function processBombQueue(
  newBoard,
  size,
  bombQueue,
  processedBombs,
  events,
) {
  while (bombQueue.length > 0) {
    const bombItem = bombQueue.shift();
    if (!bombItem) break;
    const bombPiece = newBoard[bombItem.coord.y]?.[bombItem.coord.x];
    if (!bombPiece) continue;

    bombPiece.skillType = "NONE";
    bombPiece.isRevealed = true;
    bombPiece.teamId = bombItem.teamId;

    const blastCoords = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        applyBombBlastCell(
          newBoard,
          size,
          { x: bombItem.coord.x + dx, y: bombItem.coord.y + dy },
          bombItem.teamId,
          bombQueue,
          processedBombs,
          blastCoords,
          events,
        );
      }
    }

    events.push({
      type: "BOMB_TRIGGERED",
      coord: bombItem.coord,
      center: bombItem.coord,
      teamId: bombItem.teamId,
      factionId: bombItem.teamId,
      blastCoords,
      affected: blastCoords,
    });
  }
}
