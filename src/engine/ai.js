import { collectAllRaycasts, getLegalMoves } from "./raycast.js";
import { sanitizeForViewer } from "./sanitize.js";
import {
  calculateRiskScore,
  compareDecisions,
  getPositionalWeight,
  isOpponentCounterReady,
  pickFirstExecutableAction,
} from "./aiHeuristics.js";
import { getCandidateSkills, scoreStandardSkillBonus } from "./aiSkills.js";
import { selectPioneerMove } from "./aiPioneer.js";
import { selectBestMoveMinimax } from "./aiSearch.js";

export {
  getPositionalWeight,
  isOpponentCounterReady,
  calculateRiskScore,
  evaluateBoardState,
} from "./aiHeuristics.js";
export { isSuicidePioneerMove } from "./aiPioneer.js";
export { selectBestMoveMinimax } from "./aiSearch.js";

function scoreStandardCandidate(
  sanitized,
  player,
  coord,
  skill,
  difficulty,
  isCounterReady,
) {
  const raycasts = collectAllRaycasts(
    sanitized.board,
    sanitized.size,
    coord,
    player.teamId,
    skill,
  );
  const captureCount = raycasts.reduce(
    (acc, r) => acc + r.capturedCoords.length,
    0,
  );
  const posWeight = getPositionalWeight(coord, sanitized.board, sanitized.size);

  let score = captureCount * 10;
  score +=
    difficulty === "EASY"
      ? posWeight * 0.2 + (Math.random() - 0.5) * 4
      : posWeight;

  score += scoreStandardSkillBonus({
    sanitized,
    player,
    coord,
    skill,
    raycasts,
    captureCount,
    posWeight,
    extended: true,
  });

  if (difficulty !== "EASY") {
    score -= calculateRiskScore(
      sanitized.board,
      sanitized.size,
      coord,
      player.teamId,
      skill,
      isCounterReady,
    );
  }
  return score;
}

function collectStandardDecisions(
  sanitized,
  player,
  playerId,
  candidateSkills,
  difficulty,
  isCounterReady,
) {
  const candidateDecisions = [];
  for (const skill of candidateSkills) {
    for (const coord of getLegalMoves(sanitized, playerId, skill)) {
      const score = scoreStandardCandidate(
        sanitized,
        player,
        coord,
        skill,
        difficulty,
        isCounterReady,
      );
      candidateDecisions.push({
        action: { type: "PLACE_PIECE", playerId, coord, skillType: skill },
        score,
      });
    }
  }
  candidateDecisions.sort(compareDecisions);
  return candidateDecisions;
}

/**
 * Pure deterministic heuristic evaluation that selects the best move for a given player.
 * Operates strictly on a sanitized state perspective to prevent information leaks.
 */
export function selectBestMove(state, playerId, difficulty = "MEDIUM") {
  if (difficulty === "HARD") {
    return selectBestMoveMinimax(state, playerId, 2);
  }
  if (state.isGameOver) {
    return { type: "PASS_TURN", playerId };
  }

  const sanitized = sanitizeForViewer(state, playerId);
  const player = sanitized.players.find((p) => p.id === playerId);
  if (!player) {
    return { type: "PASS_TURN", playerId };
  }

  const isCounterReady = isOpponentCounterReady(state, player.teamId);
  const candidateSkills = getCandidateSkills(player);
  const candidateDecisions = collectStandardDecisions(
    sanitized,
    player,
    playerId,
    candidateSkills,
    difficulty,
    isCounterReady,
  );

  const chosen = pickFirstExecutableAction(state, candidateDecisions);
  if (chosen) return chosen;

  const pioneer = selectPioneerMove(
    state,
    sanitized,
    player,
    playerId,
    candidateSkills,
    difficulty !== "EASY",
  );
  if (pioneer) return pioneer;

  return { type: "PASS_TURN", playerId };
}
