import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateRiskScore,
  evaluateBoardState,
  isOpponentCounterReady,
  isSuicidePioneerMove,
  selectBestMove,
  selectBestMoveMinimax,
} from "../ai.js";
import { createInitialGame, dispatch } from "../pipeline.js";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function testMinimaxBlocksOpponentCornerCapture() {
  const board = createEmptyBoard(16);

  // Setup near top-left corner (0, 0):
  // If Team 1 plays at (1, 0), Team 2 can capture (0, 0) on the next ply.
  setCell(board, 0, 2, makePiece(2, 2, "NONE"));
  setCell(board, 0, 3, makePiece(1, 1, "NONE"));
  setCell(board, 0, 4, makePiece(2, 2, "NONE"));
  setCell(board, 0, 5, makePiece(1, 1, "NONE"));

  // Safe alternative move in interior at (8, 8)
  setCell(board, 8, 7, makePiece(2, 2, "NONE"));
  setCell(board, 8, 6, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);

  // 2-ply Minimax search
  const action = selectBestMove(state, 1, "HARD");

  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction1 = action.type === "PLACE_PIECE" ? action : null;
  assert.notDeepStrictEqual(placeAction1?.coord, { x: 1, y: 0 });
  assert.deepStrictEqual(placeAction1?.coord, { x: 8, y: 8 });
}

function setupCounterSuspectedState() {
  const board = createEmptyBoard(16);
  // Long capture line of 3 unrevealed enemy pieces at (2, 5), (3, 5), (4, 5)
  setCell(board, 5, 2, makePiece(2, 2, "NONE", false));
  setCell(board, 5, 3, makePiece(2, 2, "NONE", false));
  setCell(board, 5, 4, makePiece(2, 2, "NONE", false));
  setCell(board, 5, 5, makePiece(1, 1, "NONE", true));

  const state = makeTestState(board, 1);
  state.currentTurn = 7;
  const p1 = state.players.find((p) => p.id === 1);
  const p2 = state.players.find((p) => p.id === 2);
  assert.notStrictEqual(p1, undefined);
  assert.notStrictEqual(p2, undefined);
  if (p1 && p2) {
    // Opponent has COUNTER cooldown charged at turn 7
    p2.charge.COUNTER = 7;
    // P1 has 1 PIERCE in hand
    p1.hand = {
      NONE: Infinity,
      WALL: 0,
      PIERCE: 1,
      BOMB: 0,
      PURIFY: 0,
      COUNTER: 0,
    };
  }
  return state;
}

function testAiPrefersPierceWhenCounterSuspected() {
  const state = setupCounterSuspectedState();

  const counterReady = isOpponentCounterReady(state, 1);
  assert.strictEqual(counterReady, true);

  const riskNone = calculateRiskScore(
    state.board,
    state.size,
    { x: 1, y: 5 },
    1,
    "NONE",
    true,
  );
  const riskPierce = calculateRiskScore(
    state.board,
    state.size,
    { x: 1, y: 5 },
    1,
    "PIERCE",
    true,
  );
  assert.ok(riskNone > 0);
  assert.strictEqual(riskPierce, 0);

  // HARD AI selection
  const action = selectBestMove(state, 1, "HARD");

  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction2 = action.type === "PLACE_PIECE" ? action : null;
  assert.deepStrictEqual(placeAction2?.coord, { x: 1, y: 5 });
  // AI chooses PIERCE to safely bypass potential COUNTER backlash trap
  assert.strictEqual(placeAction2?.skillType, "PIERCE");
}

function testPioneerAvoidsImmediateSuicideBridges() {
  const board = createEmptyBoard(16);

  // Pioneer scenario: no standard moves for Player 1 anywhere
  setCell(board, 4, 4, makePiece(1, 1, "NONE"));

  // Placing at (6, 6) lets opponent place at (6, 7) and capture (6, 6)
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 8, 6, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);

  const suicideCoord = { x: 6, y: 6 };
  const safeCoord = { x: 2, y: 4 };

  const isSuicide = isSuicidePioneerMove(state, 1, suicideCoord, "NONE");
  assert.strictEqual(isSuicide, true);

  const isSafe = isSuicidePioneerMove(state, 1, safeCoord, "NONE");
  assert.strictEqual(isSafe, false);

  const action = selectBestMove(state, 1, "HARD");

  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction3 = action.type === "PLACE_PIECE" ? action : null;
  assert.notDeepStrictEqual(placeAction3?.coord, suicideCoord);
  assert.doesNotThrow(() => dispatch(state, action));
}

function testPerformanceWithinBudget() {
  const { state } = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });

  const start = performance.now();
  const action = selectBestMove(state, state.activePlayerId, "HARD");
  const duration = performance.now() - start;

  assert.strictEqual(action.type, "PLACE_PIECE");
  // Must complete within budget (< 500ms, targeting < 350ms)
  assert.ok(duration < 500);

  // Also verify direct call to selectBestMoveMinimax
  const minimaxAction = selectBestMoveMinimax(state, state.activePlayerId, 2);
  assert.strictEqual(minimaxAction.type, "PLACE_PIECE");
}

function testLeafEvaluation() {
  const board = createEmptyBoard(16);
  // Corners for Team 1
  setCell(board, 0, 0, makePiece(1, 1, "NONE"));
  // Team 2 piece
  setCell(board, 5, 5, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const scoreP1 = evaluateBoardState(state, 1, 1);
  const scoreP2 = evaluateBoardState(state, 2, 2);

  assert.ok(scoreP1 > scoreP2);
}

describe("AI Search & Trap Risk Modeling (src/engine/ai.ts)", () => {
  it(
    "minimax_blocks_opponent_corner_capture: HARD AI looks ahead 2 plies and avoids moves that hand the opponent an immediate corner capture",
    testMinimaxBlocksOpponentCornerCapture,
  );
  it(
    "ai_prefers_pierce_when_counter_trap_suspected: when opponent COUNTER is active/likely, HARD AI favors PIERCE on high-value lines",
    testAiPrefersPierceWhenCounterSuspected,
  );
  it(
    "pioneer_avoids_immediate_suicide_bridges: AI avoids pioneer tiles that immediately offer the opponent an advantageous sandwich",
    testPioneerAvoidsImmediateSuicideBridges,
  );
  it(
    "performance_within_budget: verify a 2-ply Minimax search evaluates 16x16 boards within reasonable time constraints (< 500ms)",
    testPerformanceWithinBudget,
  );
  it(
    "evaluates board state accurately for leaf evaluation",
    testLeafEvaluation,
  );
});
