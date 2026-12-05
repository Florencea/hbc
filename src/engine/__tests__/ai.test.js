import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getPositionalWeight, selectBestMove } from "../ai.js";
import { createInitialGame, dispatch } from "../pipeline.js";
import { sanitizeForViewer } from "../sanitize.js";

import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function testPositionalWeightMatrix() {
  const board = createEmptyBoard(16);
  const size = 16;

  // Corners: +100
  assert.strictEqual(getPositionalWeight({ x: 0, y: 0 }, board, size), 100);
  assert.strictEqual(getPositionalWeight({ x: 15, y: 0 }, board, size), 100);
  assert.strictEqual(getPositionalWeight({ x: 0, y: 15 }, board, size), 100);
  assert.strictEqual(getPositionalWeight({ x: 15, y: 15 }, board, size), 100);

  // C-squares and X-squares when corner (0, 0) is empty: -30
  assert.strictEqual(getPositionalWeight({ x: 1, y: 0 }, board, size), -30);
  assert.strictEqual(getPositionalWeight({ x: 0, y: 1 }, board, size), -30);
  assert.strictEqual(getPositionalWeight({ x: 1, y: 1 }, board, size), -30);

  // Stable Edge (far from empty corners): +20
  assert.strictEqual(getPositionalWeight({ x: 5, y: 0 }, board, size), 20);
  assert.strictEqual(getPositionalWeight({ x: 0, y: 5 }, board, size), 20);

  // Interior squares: 0
  assert.strictEqual(getPositionalWeight({ x: 5, y: 5 }, board, size), 0);

  // When corner (0, 0) is occupied, adjacent edge square (1, 0) becomes a stable edge (+20)
  setCell(board, 0, 0, makePiece(1, 1, "NONE"));
  assert.strictEqual(getPositionalWeight({ x: 1, y: 0 }, board, size), 20);
}

function testAiSelectsValidLegalMove() {
  const presets = ["CROSSROADS", "ARCHIPELAGO", "TRENCHES"];

  for (const mapPreset of presets) {
    const { state } = createInitialGame({ mapPreset, boardSize: 16 });
    const activePlayerId = state.activePlayerId;

    const actionMedium = selectBestMove(state, activePlayerId, "MEDIUM");
    assert.strictEqual(actionMedium.type, "PLACE_PIECE");
    assert.doesNotThrow(() => dispatch(state, actionMedium));

    const actionEasy = selectBestMove(state, activePlayerId, "EASY");
    assert.strictEqual(actionEasy.type, "PLACE_PIECE");
    assert.doesNotThrow(() => dispatch(state, actionEasy));

    const actionHard = selectBestMove(state, activePlayerId, "HARD");
    assert.strictEqual(actionHard.type, "PLACE_PIECE");
    assert.doesNotThrow(() => dispatch(state, actionHard));
  }
}

function testAiHandlesForcedSpecialStatus() {
  const { state } = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
  assert.notStrictEqual(activePlayer, undefined);
  if (!activePlayer) return;

  activePlayer.isForcedSpecial = true;
  activePlayer.hand = {
    NONE: Infinity,
    WALL: 1,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 0,
  };

  const action = selectBestMove(state, activePlayer.id, "MEDIUM");

  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction1 = action.type === "PLACE_PIECE" ? action : null;
  assert.notStrictEqual(placeAction1?.skillType, "NONE");
  assert.strictEqual(placeAction1?.skillType, "WALL");
  assert.ok(activePlayer.hand[placeAction1?.skillType ?? "NONE"] > 0);

  const res = dispatch(state, action);
  assert.notStrictEqual(res.nextState, undefined);
}

function testAiSelectsPioneerBridge() {
  const board = createEmptyBoard(16);
  // Player 1 isolated at (4, 4), Player 2 far away at (12, 12)
  setCell(board, 4, 4, makePiece(1, 1, "NONE"));
  setCell(board, 12, 12, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const action = selectBestMove(state, 1, "MEDIUM");

  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction2 = action.type === "PLACE_PIECE" ? action : null;
  const x = placeAction2?.coord.x ?? -1;
  const y = placeAction2?.coord.y ?? -1;
  const distFromFriendly = Math.max(Math.abs(x - 4), Math.abs(y - 4));
  assert.ok(distFromFriendly >= 1);
  assert.ok(distFromFriendly <= 2);

  assert.ok(x >= 4);
  assert.ok(y >= 4);
  assert.strictEqual(x, 6);
  assert.strictEqual(y, 6);

  const { nextState, events } = dispatch(state, action);
  assert.strictEqual(nextState.board[6]?.[6]?.teamId, 1);
  const pioneerEvent = events.find((e) => e.type === "PIONEER_PLACED");
  assert.notStrictEqual(pioneerEvent, undefined);
}

function testAiPassesWhenNoMovesPossible() {
  const board = createEmptyBoard(16);
  // Player 2 has pieces, but Player 1 has NO pieces anywhere
  setCell(board, 7, 7, makePiece(2, 2, "NONE"));
  setCell(board, 8, 8, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const action = selectBestMove(state, 1, "MEDIUM");

  assert.deepStrictEqual(action, {
    type: "PASS_TURN",
    playerId: 1,
  });
}

function testAiOperatesOnSanitizedState() {
  const board = createEmptyBoard(16);
  // Player 1 at (7, 5), Player 2 has hidden traps at (6, 7) and (7, 7)
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));
  setCell(board, 7, 6, makePiece(2, 2, "BOMB", false));
  setCell(board, 7, 7, makePiece(2, 2, "COUNTER", false));

  const state = makeTestState(board, 1);

  assert.strictEqual(state.board[7]?.[6]?.skillType, "BOMB");
  assert.strictEqual(state.board[7]?.[7]?.skillType, "COUNTER");

  const sanitized = sanitizeForViewer(state, 1);
  assert.strictEqual(sanitized.board[7]?.[6]?.skillType, "NONE");
  assert.strictEqual(sanitized.board[7]?.[7]?.skillType, "NONE");

  assert.doesNotThrow(() => selectBestMove(sanitized, 1, "MEDIUM"));

  const action = selectBestMove(state, 1, "HARD");
  assert.notStrictEqual(action, undefined);
}

describe("Heuristic AI Engine (src/engine/ai.ts)", () => {
  describe("Positional Weight Matrix", () => {
    it(
      "evaluates corners, stable edges, and C/X squares correctly",
      testPositionalWeightMatrix,
    );
  });

  describe("Required Specification Tests", () => {
    it(
      "ai_selects_valid_legal_move: AI returns a valid legal move on Crossroads, Archipelago, and Trenches presets",
      testAiSelectsValidLegalMove,
    );
    it(
      "ai_handles_forced_special_status: when player has isForcedSpecial: true, AI selects a special piece from available hand",
      testAiHandlesForcedSpecialStatus,
    );
    it(
      "ai_selects_pioneer_bridge_when_no_captures_exist: in an isolated archipelago scenario, AI selects an empty tile within distance <= 2 that bridges toward target territory",
      testAiSelectsPioneerBridge,
    );
    it(
      "ai_passes_when_no_moves_possible: returns PASS_TURN when no standard or pioneer moves are available",
      testAiPassesWhenNoMovesPossible,
    );
    it(
      "ai_operates_on_sanitized_state: verify AI evaluation does not throw when fed with sanitizeForViewer(state, botId)",
      testAiOperatesOnSanitizedState,
    );
  });
});
