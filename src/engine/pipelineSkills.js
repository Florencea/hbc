import {
  coordKey,
  enqueueAdjacentBombs,
  revealPiercePiece,
} from "./pipelineBombs.js";

function handleBlockedWallRay(ray, newBoard, originCoord, events) {
  if (!ray.isBlockedByWall || !ray.blockedCoord) return;
  const wallPiece = newBoard[ray.blockedCoord.y]?.[ray.blockedCoord.x];
  if (!wallPiece) return;

  if (!wallPiece.isRevealed) {
    wallPiece.isRevealed = true;
    events.push({
      type: "PIECE_REVEALED",
      coord: ray.blockedCoord,
      pos: ray.blockedCoord,
      skillType: "WALL",
      reason: "BLOCK",
    });
  }

  events.push({
    type: "RAYCAST_BLOCKED",
    coord: ray.blockedCoord,
    pos: originCoord,
    wallPos: ray.blockedCoord,
    blockerPiece: { ...wallPiece },
    direction: ray.direction,
  });
}

export function processRaycastEvents(
  raycasts,
  newBoard,
  newPiece,
  originCoord,
  events,
) {
  for (const ray of raycasts) {
    handleBlockedWallRay(ray, newBoard, originCoord, events);
    if (ray.penetratedWallCoords.length > 0) {
      revealPiercePiece(newPiece, originCoord, "PENETRATE", events);
    }
  }
}

function isRayPathBlockedByWall(ray, newBoard, actionCoord, counterCoord) {
  const dx = ray.direction.x;
  const dy = ray.direction.y;
  let cx = counterCoord.x - dx;
  let cy = counterCoord.y - dy;

  while (cx !== actionCoord.x || cy !== actionCoord.y) {
    if (newBoard[cy]?.[cx]?.skillType === "WALL") {
      return true;
    }
    cx -= dx;
    cy -= dy;
  }

  return false;
}

function isBacklashBlockedByWall(
  raycasts,
  newBoard,
  actionCoord,
  counterCoord,
) {
  for (const ray of raycasts) {
    const containsCounter = ray.capturedCoords.some(
      (c) => c.x === counterCoord.x && c.y === counterCoord.y,
    );
    if (
      containsCounter &&
      isRayPathBlockedByWall(ray, newBoard, actionCoord, counterCoord)
    ) {
      return true;
    }
  }
  return false;
}

function applyCounterReversal(ctx, defenderTeamId, defenderPlayerId, blocked) {
  const rawReversed = [ctx.action.coord, ...ctx.capturedCoords];
  const reversedCoords = [];

  for (const c of rawReversed) {
    const isBlockedOrigin =
      blocked && c.x === ctx.action.coord.x && c.y === ctx.action.coord.y;
    const piece = isBlockedOrigin ? null : ctx.newBoard[c.y]?.[c.x];
    if (!piece) continue;

    if (piece.skillType === "PIERCE") {
      revealPiercePiece(piece, c, "TRIGGER", ctx.events);
      continue;
    }

    piece.teamId = defenderTeamId;
    piece.playerId = defenderPlayerId;
    if (piece.skillType !== "BOMB") {
      piece.skillType = "NONE";
      piece.duration = undefined;
      piece.isRevealed = true;
    }
    reversedCoords.push(c);
  }

  return reversedCoords;
}

function enqueueCounterBombs(ctx, reversedCoords, defenderTeamId) {
  for (const c of reversedCoords) {
    const isOrigin = c.x === ctx.action.coord.x && c.y === ctx.action.coord.y;
    const orig =
      ctx.state.board[c.y]?.[c.x] ?? (isOrigin ? ctx.newPiece : null);
    const key = coordKey(c.x, c.y);
    if (orig?.skillType === "BOMB" && !ctx.processedBombs.has(key)) {
      ctx.processedBombs.add(key);
      ctx.bombQueue.push({ coord: c, teamId: defenderTeamId });
    }
  }

  for (const c of reversedCoords) {
    enqueueAdjacentBombs(
      ctx.newBoard,
      ctx.state.size,
      c,
      defenderTeamId,
      ctx.bombQueue,
      ctx.processedBombs,
    );
  }
}

export function resolveCounterTrap(ctx) {
  const { counterCoord, newBoard, events } = ctx;
  const counterPiece = newBoard[counterCoord.y]?.[counterCoord.x];
  if (!counterPiece) return;

  const defenderTeamId = counterPiece.teamId;
  const defenderPlayerId = counterPiece.playerId;

  counterPiece.skillType = "NONE";
  counterPiece.isRevealed = true;

  const blocked = isBacklashBlockedByWall(
    ctx.raycasts,
    newBoard,
    ctx.action.coord,
    counterCoord,
  );
  const reversedCoords = applyCounterReversal(
    ctx,
    defenderTeamId,
    defenderPlayerId,
    blocked,
  );

  events.push({
    type: "COUNTER_TRIGGERED",
    coord: counterCoord,
    source: counterCoord,
    defenderTeamId,
    factionId: defenderTeamId,
    reversedCoords,
    hijackedBatch: reversedCoords,
  });

  enqueueCounterBombs(ctx, reversedCoords, defenderTeamId);
}

function flipCapturedPiece(ctx, coord) {
  const originalPiece = ctx.state.board[coord.y]?.[coord.x];
  const currentPiece = ctx.newBoard[coord.y]?.[coord.x];
  if (!originalPiece || !currentPiece) return;

  currentPiece.teamId = ctx.attacker.teamId;
  currentPiece.playerId = ctx.attacker.id;

  if (originalPiece.skillType === "BOMB") {
    const key = coordKey(coord.x, coord.y);
    if (!ctx.processedBombs.has(key)) {
      ctx.processedBombs.add(key);
      ctx.bombQueue.push({ coord, teamId: originalPiece.teamId });
    }
  } else {
    currentPiece.skillType = "NONE";
    currentPiece.duration = undefined;
    currentPiece.isRevealed = true;
  }
}

export function resolveStandardFlips(ctx) {
  if (ctx.counterCoord && ctx.attackerSkill === "PIERCE") {
    revealPiercePiece(ctx.newPiece, ctx.action.coord, "TRIGGER", ctx.events);
  }

  const fromTeamIds = [
    ...new Set(
      ctx.capturedCoords.map((c) => ctx.state.board[c.y]?.[c.x]?.teamId ?? 0),
    ),
  ];

  for (const coord of ctx.capturedCoords) {
    flipCapturedPiece(ctx, coord);
  }

  if (ctx.capturedCoords.length > 0) {
    ctx.events.push({
      type: "FLIP_BATCH",
      coords: ctx.capturedCoords,
      fromTeamIds,
      toTeamId: ctx.attacker.teamId,
    });
  }
}
