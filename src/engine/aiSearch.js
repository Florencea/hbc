import { dispatch } from "./pipeline.js";
import { collectAllRaycasts, getLegalMoves } from "./raycast.js";
import { sanitizeForViewer } from "./sanitize.js";
import {
  ALL_SPECIAL_SKILLS,
  calculateRiskScore,
  compareDecisions,
  evaluateBoardState,
  getPositionalWeight,
  isOpponentCounterReady,
  pickFirstExecutableAction,
} from "./aiHeuristics.js";
import { getCandidateSkills, scoreStandardSkillBonus } from "./aiSkills.js";
import { selectPioneerMove } from "./aiPioneer.js";

function evaluateTerminalScore(state, aiTeamId) {
  if (state.winnerTeamId === aiTeamId) return 10000;
  if (state.winnerTeamId === null) return 0;
  return -10000;
}

function buildMaximizingMoves(state, activePlayer, activePlayerId) {
  const candidateSkills = activePlayer.isForcedSpecial
    ? ALL_SPECIAL_SKILLS.filter((sk) => activePlayer.hand[sk] > 0)
    : ["NONE"];
  if (candidateSkills.length === 0) candidateSkills.push("NONE");

  const moves = [];
  for (const sk of candidateSkills) {
    for (const coord of getLegalMoves(state, activePlayerId, sk)) {
      moves.push({
        type: "PLACE_PIECE",
        playerId: activePlayerId,
        coord,
        skillType: sk,
      });
    }
  }
  return moves;
}

function buildMinimizingMoves(state, activePlayerId) {
  const legalCoords = getLegalMoves(state, activePlayerId, "NONE");
  legalCoords.sort(
    (a, b) =>
      getPositionalWeight(b, state.board, state.size) -
      getPositionalWeight(a, state.board, state.size),
  );
  return legalCoords.map((coord) => ({
    type: "PLACE_PIECE",
    playerId: activePlayerId,
    coord,
    skillType: "NONE",
  }));
}

function searchPassBranch(ctx, nextIsMax) {
  try {
    const { nextState } = dispatch(ctx.state, {
      type: "PASS_TURN",
      playerId: ctx.state.activePlayerId,
    });
    return minimaxSearch(
      nextState,
      ctx.depth - 1,
      ctx.alpha,
      ctx.beta,
      nextIsMax,
      ctx.aiPlayerId,
      ctx.aiTeamId,
    );
  } catch {
    return evaluateBoardState(ctx.state, ctx.aiPlayerId, ctx.aiTeamId);
  }
}

function searchBranchMoves(ctx, moves, isMaxNode) {
  let best = isMaxNode ? -Infinity : Infinity;
  let { alpha, beta } = ctx;

  for (const move of moves.slice(0, 8)) {
    try {
      const { nextState } = dispatch(ctx.state, move);
      const ev = minimaxSearch(
        nextState,
        ctx.depth - 1,
        alpha,
        beta,
        nextState.activePlayerId === ctx.aiPlayerId,
        ctx.aiPlayerId,
        ctx.aiTeamId,
      );
      if (isMaxNode) {
        best = Math.max(best, ev);
        alpha = Math.max(alpha, ev);
      } else {
        best = Math.min(best, ev);
        beta = Math.min(beta, ev);
      }
      if (beta <= alpha) break;
    } catch {
      continue;
    }
  }

  const sentinel = isMaxNode ? -Infinity : Infinity;
  return best === sentinel
    ? evaluateBoardState(ctx.state, ctx.aiPlayerId, ctx.aiTeamId)
    : best;
}

function minimaxSearch(
  state,
  depth,
  alpha,
  beta,
  isMaximizing,
  aiPlayerId,
  aiTeamId,
) {
  if (depth <= 0 || state.isGameOver) {
    return evaluateBoardState(state, aiPlayerId, aiTeamId);
  }

  const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
  if (!activePlayer) {
    return evaluateBoardState(state, aiPlayerId, aiTeamId);
  }

  const ctx = { state, depth, alpha, beta, aiPlayerId, aiTeamId };
  const moves = isMaximizing
    ? buildMaximizingMoves(state, activePlayer, state.activePlayerId)
    : buildMinimizingMoves(state, state.activePlayerId);
  if (moves.length === 0) {
    return searchPassBranch(ctx, !isMaximizing);
  }
  return searchBranchMoves(ctx, moves, isMaximizing);
}

function scoreMinimaxCandidate(
  sanitized,
  player,
  playerId,
  coord,
  skill,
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
  const skillBonus = scoreStandardSkillBonus({
    sanitized,
    player,
    coord,
    skill,
    raycasts,
    captureCount,
    posWeight,
    extended: false,
  });
  const risk = calculateRiskScore(
    sanitized.board,
    sanitized.size,
    coord,
    player.teamId,
    skill,
    isCounterReady,
  );

  return {
    action: { type: "PLACE_PIECE", playerId, coord, skillType: skill },
    heuristic1Ply: captureCount * 10 + posWeight * 1.5 + skillBonus - risk,
    riskPenalty: risk,
  };
}

function buildMinimaxCandidates(
  sanitized,
  player,
  playerId,
  candidateSkills,
  isCounterReady,
) {
  const scoredCandidates = [];
  for (const skill of candidateSkills) {
    for (const coord of getLegalMoves(sanitized, playerId, skill)) {
      scoredCandidates.push(
        scoreMinimaxCandidate(
          sanitized,
          player,
          playerId,
          coord,
          skill,
          isCounterReady,
        ),
      );
    }
  }
  return scoredCandidates;
}

function evaluateMinimaxBeam(
  sanitized,
  scoredCandidates,
  depth,
  playerId,
  aiTeamId,
) {
  scoredCandidates.sort((a, b) => b.heuristic1Ply - a.heuristic1Ply);
  const minimaxDecisions = [];
  let alpha = -Infinity;

  for (const candidate of scoredCandidates.slice(0, 16)) {
    try {
      const { nextState } = dispatch(sanitized, candidate.action);
      const rawScore = nextState.isGameOver
        ? evaluateTerminalScore(nextState, aiTeamId)
        : minimaxSearch(
            nextState,
            depth - 1,
            alpha,
            Infinity,
            nextState.activePlayerId === playerId,
            playerId,
            aiTeamId,
          );
      const score = rawScore - candidate.riskPenalty;
      alpha = Math.max(alpha, score);
      minimaxDecisions.push({ action: candidate.action, score });
    } catch {
      continue;
    }
  }

  minimaxDecisions.sort(compareDecisions);
  return minimaxDecisions;
}

/**
 * 2-ply Minimax depth search with Alpha-Beta pruning and trap risk modeling.
 */
export function selectBestMoveMinimax(state, playerId, depth = 2) {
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
  const scoredCandidates = buildMinimaxCandidates(
    sanitized,
    player,
    playerId,
    candidateSkills,
    isCounterReady,
  );

  if (scoredCandidates.length > 0) {
    const decisions = evaluateMinimaxBeam(
      sanitized,
      scoredCandidates,
      depth,
      playerId,
      player.teamId,
    );
    const chosen = pickFirstExecutableAction(state, decisions);
    if (chosen) return chosen;
  }

  const pioneer = selectPioneerMove(
    state,
    sanitized,
    player,
    playerId,
    candidateSkills,
    true,
  );
  if (pioneer) return pioneer;

  return { type: "PASS_TURN", playerId };
}
