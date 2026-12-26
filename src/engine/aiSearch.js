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
import {
  collectSkillMoveLists,
  getCandidateSkills,
  scoreStandardSkillBonus,
} from "./aiSkills.js";
import { selectPioneerMove } from "./aiPioneer.js";

const DEFAULT_MINIMAX_BUDGET_MS = 280;

function nowMs() {
  return typeof globalThis.performance?.now === "function"
    ? globalThis.performance.now()
    : Date.now();
}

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

  const { standardCoords, pierceCoords } = collectSkillMoveLists(
    state,
    activePlayerId,
    candidateSkills,
  );
  const moves = [];
  for (const sk of candidateSkills) {
    const coords = sk === "PIERCE" ? pierceCoords : standardCoords;
    for (const coord of coords) {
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
  if (nowMs() >= ctx.deadline) {
    return evaluateBoardState(ctx.state, ctx.aiPlayerId, ctx.aiTeamId);
  }
  try {
    const { nextState } = dispatch(ctx.state, {
      type: "PASS_TURN",
      playerId: ctx.state.activePlayerId,
    });
    return minimaxSearch({
      ...ctx,
      state: nextState,
      depth: ctx.depth - 1,
      isMaximizing: nextIsMax,
    });
  } catch {
    return evaluateBoardState(ctx.state, ctx.aiPlayerId, ctx.aiTeamId);
  }
}

function searchBranchMoves(ctx, moves, isMaxNode) {
  let best = isMaxNode ? -Infinity : Infinity;
  let { alpha, beta } = ctx;

  for (const move of moves.slice(0, 8)) {
    if (nowMs() >= ctx.deadline) break;
    try {
      const { nextState } = dispatch(ctx.state, move);
      const ev = minimaxSearch({
        ...ctx,
        state: nextState,
        depth: ctx.depth - 1,
        alpha,
        beta,
        isMaximizing: nextState.activePlayerId === ctx.aiPlayerId,
      });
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

function minimaxSearch(params) {
  const { state, depth, isMaximizing, aiPlayerId, aiTeamId, deadline } = params;
  if (depth <= 0 || state.isGameOver || nowMs() >= deadline) {
    return evaluateBoardState(state, aiPlayerId, aiTeamId);
  }

  const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
  if (!activePlayer) {
    return evaluateBoardState(state, aiPlayerId, aiTeamId);
  }

  const moves = isMaximizing
    ? buildMaximizingMoves(state, activePlayer, state.activePlayerId)
    : buildMinimizingMoves(state, state.activePlayerId);
  if (moves.length === 0) {
    return searchPassBranch(params, !isMaximizing);
  }
  return searchBranchMoves(params, moves, isMaximizing);
}

function scoreMinimaxCandidate(ctx) {
  const { sanitized, player, playerId, coord, skill, isCounterReady } = ctx;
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
    raycasts,
  );

  return {
    action: { type: "PLACE_PIECE", playerId, coord, skillType: skill },
    heuristic1Ply: captureCount * 10 + posWeight * 1.5 + skillBonus - risk,
    riskPenalty: risk,
  };
}

function buildMinimaxCandidates(sanitized, player, playerId, skills, ready) {
  const scoredCandidates = [];
  const { standardCoords, pierceCoords } = collectSkillMoveLists(
    sanitized,
    playerId,
    skills,
  );
  for (const skill of skills) {
    const coords = skill === "PIERCE" ? pierceCoords : standardCoords;
    for (const coord of coords) {
      scoredCandidates.push(
        scoreMinimaxCandidate({
          sanitized,
          player,
          playerId,
          coord,
          skill,
          isCounterReady: ready,
        }),
      );
    }
  }
  return scoredCandidates;
}

function evaluateMinimaxBeam(sanitized, scoredCandidates, config) {
  const { depth, playerId, aiTeamId, deadline } = config;
  scoredCandidates.sort((a, b) => b.heuristic1Ply - a.heuristic1Ply);
  const minimaxDecisions = [];
  let alpha = -Infinity;

  for (const candidate of scoredCandidates.slice(0, 16)) {
    if (minimaxDecisions.length > 0 && nowMs() >= deadline) break;
    try {
      const { nextState } = dispatch(sanitized, candidate.action);
      const rawScore = nextState.isGameOver
        ? evaluateTerminalScore(nextState, aiTeamId)
        : minimaxSearch({
            state: nextState,
            depth: depth - 1,
            alpha,
            beta: Infinity,
            isMaximizing: nextState.activePlayerId === playerId,
            aiPlayerId: playerId,
            aiTeamId,
            deadline,
          });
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
 * 2-ply Minimax depth search with Alpha-Beta pruning, trap risk modeling,
 * and a hard wall-clock budget guard (< 350ms specification).
 */
export function selectBestMoveMinimax(
  state,
  playerId,
  depth = 2,
  options = {},
) {
  if (state.isGameOver) return { type: "PASS_TURN", playerId };

  const deadline = nowMs() + (options.budgetMs ?? DEFAULT_MINIMAX_BUDGET_MS);
  const sanitized = sanitizeForViewer(state, playerId);
  const player = sanitized.players.find((p) => p.id === playerId);
  if (!player) return { type: "PASS_TURN", playerId };

  const isCounterReady = isOpponentCounterReady(sanitized, player.teamId);
  const candidateSkills = getCandidateSkills(player);
  const scoredCandidates = buildMinimaxCandidates(
    sanitized,
    player,
    playerId,
    candidateSkills,
    isCounterReady,
  );

  if (scoredCandidates.length > 0) {
    const decisions = evaluateMinimaxBeam(sanitized, scoredCandidates, {
      depth,
      playerId,
      aiTeamId: player.teamId,
      deadline,
    });
    const chosen = pickFirstExecutableAction(sanitized, decisions);
    if (chosen) return chosen;
  }

  const pioneer = selectPioneerMove(
    sanitized,
    player,
    playerId,
    candidateSkills,
    true,
  );
  return pioneer ?? { type: "PASS_TURN", playerId };
}
