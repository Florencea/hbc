import { SKILL_SPECS } from "./constants.js";
import { getLegalMoves } from "./raycast.js";
import {
  ALL_SPECIAL_SKILLS,
  countEnemyOrNeutralIn3x3,
  isChokePoint,
  isEdgeCoord,
} from "./aiHeuristics.js";

export function collectSkillMoveLists(state, playerId, candidateSkills) {
  const hasNonPierce = candidateSkills.some((sk) => sk !== "PIERCE");
  const hasPierce = candidateSkills.includes("PIERCE");
  const standardCoords = hasNonPierce
    ? getLegalMoves(state, playerId, "NONE")
    : [];
  const pierceCoords = hasPierce
    ? getLegalMoves(state, playerId, "PIERCE")
    : [];
  return { standardCoords, pierceCoords };
}

export function getCandidateSkills(player) {
  if (player.isForcedSpecial) {
    const available = ALL_SPECIAL_SKILLS.filter((sk) => player.hand[sk] > 0);
    return available.length > 0 ? available : ["WALL"];
  }

  const candidateSkills = ["NONE"];
  for (const sk of ALL_SPECIAL_SKILLS) {
    if (player.hand[sk] > 0) {
      candidateSkills.push(sk);
    }
  }
  return candidateSkills;
}

function scoreClusterBonus(cluster, high, mid, low) {
  if (cluster >= 4) return high;
  if (cluster >= 2) return mid;
  if (cluster >= 1) return low;
  return 0;
}

function scoreWallStandard(sanitized, coord, captureCount, posWeight) {
  let bonus = 0;
  if (posWeight >= 100) bonus += 50;
  else if (isEdgeCoord(sanitized.size, coord)) bonus += 35;
  if (isChokePoint(sanitized.board, sanitized.size, coord)) bonus += 30;
  if (captureCount >= 2) bonus += 15;
  return bonus;
}

function scorePierceStandard(
  sanitized,
  player,
  coord,
  raycasts,
  captureCount,
  extended,
) {
  let bonus = 0;
  if (raycasts.some((r) => r.penetratedWallCoords.length > 0)) bonus += 65;
  bonus += scoreClusterBonus(captureCount, 35, 20, 10);

  if (extended) {
    const enemyInCluster = countEnemyOrNeutralIn3x3(
      sanitized.board,
      sanitized.size,
      coord,
      player.teamId,
    );
    if (enemyInCluster >= 2) bonus += 15;
    if (player.isForcedSpecial) bonus += 15;
  }
  return bonus;
}

function scoreBombStandard(sanitized, player, coord, posWeight, extended) {
  const cluster = countEnemyOrNeutralIn3x3(
    sanitized.board,
    sanitized.size,
    coord,
    player.teamId,
  );
  let bonus = scoreClusterBonus(cluster, 45, 30, 20);
  if (posWeight < 0) bonus += 45;
  else if (extended && isEdgeCoord(sanitized.size, coord)) bonus += 25;
  if (extended && player.isForcedSpecial) bonus += 15;
  return bonus;
}

function scoreCounterStandard(
  sanitized,
  player,
  coord,
  captureCount,
  posWeight,
  extended,
) {
  let bonus = 0;
  if (posWeight < 0) bonus += 55;
  else if (isEdgeCoord(sanitized.size, coord)) bonus += 35;
  if (captureCount >= 2) bonus += 20;
  if (extended && player.isForcedSpecial) bonus += 15;
  return bonus;
}

function scorePurifyStandard(sanitized, player, coord, extended) {
  const cluster = countEnemyOrNeutralIn3x3(
    sanitized.board,
    sanitized.size,
    coord,
    player.teamId,
  );
  let bonus = scoreClusterBonus(cluster, 50, 35, 25);
  if (extended && player.isForcedSpecial) bonus += 15;
  return bonus;
}

function scoreSkillTacticalBonus(ctx) {
  const {
    sanitized,
    player,
    coord,
    skill,
    raycasts,
    captureCount,
    posWeight,
    extended,
  } = ctx;

  if (skill === "WALL") {
    return scoreWallStandard(sanitized, coord, captureCount, posWeight);
  }
  if (skill === "PIERCE") {
    return scorePierceStandard(
      sanitized,
      player,
      coord,
      raycasts,
      captureCount,
      extended,
    );
  }
  if (skill === "BOMB") {
    return scoreBombStandard(sanitized, player, coord, posWeight, extended);
  }
  if (skill === "COUNTER") {
    return scoreCounterStandard(
      sanitized,
      player,
      coord,
      captureCount,
      posWeight,
      extended,
    );
  }
  return scorePurifyStandard(sanitized, player, coord, extended);
}

export function scoreStandardSkillBonus(ctx) {
  const { player, skill } = ctx;
  if (skill === "NONE") return 0;

  const spec = SKILL_SPECS[skill];
  const handCount = player.hand[skill];
  const isSaturated = handCount >= spec.maxHand;
  const isAboutToCharge = player.charge[skill] >= spec.cd - 1;

  let bonus = 12;
  if (isSaturated) bonus += 15;
  else if (isAboutToCharge) bonus += 8;

  bonus += scoreSkillTacticalBonus(ctx);

  if (!player.isForcedSpecial && !isSaturated && handCount <= 1) {
    bonus -= 14;
  }
  return bonus;
}
