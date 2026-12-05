import { isWithinDropZone } from "./map.js";
import { dispatch } from "./pipeline.js";
import {
  collectAllRaycasts,
  getAvailableMoves,
  getLegalMoves,
} from "./raycast.js";
import { SKILL_SPECS } from "./constants.js";
import {
  compareDecisions,
  countEnemyOrNeutralIn3x3,
  getPositionalWeight,
  isChokePoint,
  isEdgeCoord,
  pickFirstExecutableAction,
} from "./aiHeuristics.js";

function canOpponentCaptureCoord(nextState, oppPlayer, targetCoord) {
  const oppLegalMoves = getLegalMoves(nextState, oppPlayer.id, "NONE");
  for (const oppCoord of oppLegalMoves) {
    const raycasts = collectAllRaycasts(
      nextState.board,
      nextState.size,
      oppCoord,
      oppPlayer.teamId,
      "NONE",
    );
    const hitsTarget = raycasts.some((r) =>
      r.capturedCoords.some(
        (c) => c.x === targetCoord.x && c.y === targetCoord.y,
      ),
    );
    if (hitsTarget) return true;
  }
  return false;
}

/**
 * Checks whether placing a pioneer piece immediately gifts the opponent an advantageous sandwich capture line.
 */
export function isSuicidePioneerMove(state, playerId, pCoord, skill = "NONE") {
  try {
    const { nextState } = dispatch(state, {
      type: "PLACE_PIECE",
      playerId,
      coord: pCoord,
      skillType: skill,
    });

    const friendly = state.players.find((p) => p.id === playerId);
    const friendlyTeamId = friendly?.teamId ?? -1;
    const oppPlayer = nextState.players.find(
      (p) => p.id === nextState.activePlayerId,
    );
    if (oppPlayer && oppPlayer.teamId !== friendlyTeamId) {
      return canOpponentCaptureCoord(nextState, oppPlayer, pCoord);
    }
  } catch {
    return true;
  }
  return false;
}

function collectPioneerTargets(sanitized, teamId) {
  const targets = [];
  for (let y = 0; y < sanitized.size; y++) {
    for (let x = 0; x < sanitized.size; x++) {
      const piece = sanitized.board[y]?.[x];
      if (piece && piece.teamId !== teamId) {
        targets.push({ x, y });
      }
    }
  }
  return targets;
}

function findNearestTargetDistance(pCoord, targets, boardSize) {
  if (targets.length === 0) {
    const center = (boardSize - 1) / 2;
    return Math.hypot(pCoord.x - center, pCoord.y - center);
  }

  let best = Infinity;
  for (const target of targets) {
    const dist = Math.hypot(pCoord.x - target.x, pCoord.y - target.y);
    if (dist < best) best = dist;
  }
  return best;
}

function scorePioneerSkillTactical(
  sanitized,
  pCoord,
  skill,
  clusterCount,
  dist,
) {
  let bonus = 10;
  if (skill === "WALL") {
    if (isEdgeCoord(sanitized.size, pCoord)) bonus += 30;
    if (isChokePoint(sanitized.board, sanitized.size, pCoord)) bonus += 25;
  } else if (skill === "BOMB") {
    if (clusterCount >= 1) bonus += 35;
    if (dist <= 3) bonus += 20;
  } else if (skill === "PURIFY") {
    if (clusterCount >= 1) bonus += 40;
  } else if (skill === "COUNTER") {
    if (dist <= 3) bonus += 30;
    if (isEdgeCoord(sanitized.size, pCoord)) bonus += 20;
  }
  return bonus;
}

function scorePioneerSkillBonus(sanitized, player, pCoord, skill, dist) {
  if (skill === "NONE") return 0;

  const spec = SKILL_SPECS[skill];
  const handCount = player.hand[skill];
  const isSaturated = handCount >= spec.maxHand;
  const clusterCount = countEnemyOrNeutralIn3x3(
    sanitized.board,
    sanitized.size,
    pCoord,
    player.teamId,
  );

  let bonus = isSaturated ? 15 : 0;
  bonus += scorePioneerSkillTactical(
    sanitized,
    pCoord,
    skill,
    clusterCount,
    dist,
  );

  if (!player.isForcedSpecial && !isSaturated && handCount <= 1) {
    bonus -= 12;
  }
  return bonus;
}

function scorePioneerTileDecisions(
  sanitized,
  player,
  playerId,
  pCoord,
  targets,
  candidateSkills,
  penalizeSuicide,
) {
  const dist = findNearestTargetDistance(pCoord, targets, sanitized.size);
  const posWeight = getPositionalWeight(
    pCoord,
    sanitized.board,
    sanitized.size,
  );
  const baseScore = -dist * 50 + posWeight * 0.1;
  const isSuicide = isSuicidePioneerMove(sanitized, playerId, pCoord, "NONE");
  const suicidePenalty = isSuicide && penalizeSuicide ? 200 : 0;

  return candidateSkills.map((skill) => ({
    action: {
      type: "PLACE_PIECE",
      playerId,
      coord: pCoord,
      skillType: skill,
    },
    score:
      baseScore -
      suicidePenalty +
      scorePioneerSkillBonus(sanitized, player, pCoord, skill, dist),
  }));
}

export function selectPioneerMove(
  state,
  sanitized,
  player,
  playerId,
  candidateSkills,
  penalizeSuicide,
) {
  const available = getAvailableMoves(
    sanitized,
    playerId,
    candidateSkills[0] ?? "NONE",
  );
  if (available.pioneerMoves.length === 0) return null;

  const targets = collectPioneerTargets(sanitized, player.teamId);
  const pioneerDecisions = [];

  for (const pCoord of available.pioneerMoves) {
    if (
      sanitized.isDropPhase &&
      player.dropZone &&
      !isWithinDropZone(pCoord, player.dropZone)
    ) {
      continue;
    }

    pioneerDecisions.push(
      ...scorePioneerTileDecisions(
        sanitized,
        player,
        playerId,
        pCoord,
        targets,
        candidateSkills,
        penalizeSuicide,
      ),
    );
  }

  pioneerDecisions.sort(compareDecisions);
  return pickFirstExecutableAction(state, pioneerDecisions);
}
