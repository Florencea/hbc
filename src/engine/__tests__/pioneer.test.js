import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IllegalMoveError } from "../map.js";
import { dispatch } from "../pipeline.js";
import {
  getAvailableMoves,
  getLegalMoves,
  getPioneerMoves,
} from "../raycast.js";

import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function hasCoord(list, expected) {
  return list.some((item) => item.x === expected.x && item.y === expected.y);
}

function testPioneerActivatesWhenNoCaptures() {
  const board = createEmptyBoard(16);
  // Player 1 at (5, 5), Player 2 far away at (12, 12)
  setCell(board, 5, 5, makePiece(1, 1, "NONE"));
  setCell(board, 12, 12, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);

  assert.strictEqual(getLegalMoves(state, 1).length, 0);

  const available = getAvailableMoves(state, 1);
  assert.strictEqual(available.isPioneerActive, true);
  assert.strictEqual(available.standardMoves.length, 0);

  const pioneerMoves = getPioneerMoves(state, 1);
  assert.deepStrictEqual(available.pioneerMoves, pioneerMoves);
  // Chebyshev distance <= 2 forms a 5x5 square around (5, 5), minus center = 24 cells
  assert.strictEqual(pioneerMoves.length, 24);

  for (const coord of pioneerMoves) {
    const dist = Math.max(Math.abs(coord.x - 5), Math.abs(coord.y - 5));
    assert.ok(dist >= 1);
    assert.ok(dist <= 2);
  }

  assert.ok(!hasCoord(pioneerMoves, { x: 5, y: 8 }));
  assert.ok(!hasCoord(pioneerMoves, { x: 0, y: 0 }));
}

function testPioneerPlacementSucceedsWithoutCapture() {
  const board = createEmptyBoard(16);
  setCell(board, 5, 5, makePiece(1, 1, "NONE"));
  setCell(board, 12, 12, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);

  // Player 1 places at (5, 7), which is Chebyshev distance 2 from (5, 5)
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 7 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[7]?.[5]?.teamId, 1);
  assert.strictEqual(nextState.board[7]?.[5]?.playerId, 1);
  assert.strictEqual(nextState.activePlayerId, 2);
  assert.strictEqual(nextState.currentTurn, 2);

  assert.notStrictEqual(
    events.find((e) => e.type === "PIECE_PLACED"),
    undefined,
  );
  assert.notStrictEqual(
    events.find((e) => e.type === "PIONEER_PLACED"),
    undefined,
  );
  assert.strictEqual(nextState.consecutivePasses, 0);
}

function testPioneerRejectedWhenStandardCaptureAvailable() {
  const board = createEmptyBoard(16);
  // Standard sandwich setup: P1 at (5, 5), P2 at (5, 6). Placing at (5, 7) captures (5, 6).
  setCell(board, 5, 5, makePiece(1, 1, "NONE"));
  setCell(board, 6, 5, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);

  const available = getAvailableMoves(state, 1);
  assert.strictEqual(available.isPioneerActive, false);
  assert.ok(hasCoord(available.standardMoves, { x: 5, y: 7 }));
  assert.strictEqual(available.pioneerMoves.length, 0);

  // Attempting a non-capturing move at (5, 4) (near (5, 5)) must be rejected
  assert.throws(() => {
    dispatch(state, {
      type: "PLACE_PIECE",
      playerId: 1,
      coord: { x: 5, y: 4 },
      skillType: "NONE",
    });
  }, new IllegalMoveError("Illegal move: must capture at least one piece"));
}

function testPioneerBridgingEnablesSubsequentCaptures() {
  const board = createEmptyBoard(16);
  // Island gap scenario across row y = 5: (4, 5) Team 1, (7, 5) Team 2
  setCell(board, 5, 4, makePiece(1, 1, "NONE"));
  setCell(board, 5, 7, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  assert.strictEqual(getLegalMoves(state, 1).length, 0);

  // Player 1 bridges by placing a pioneer piece at (6, 5)
  const { nextState: turn2State, events: p1Events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 6, y: 5 },
    skillType: "NONE",
  });

  assert.strictEqual(
    p1Events.some((e) => e.type === "PIONEER_PLACED"),
    true,
  );
  assert.strictEqual(turn2State.board[5]?.[6]?.teamId, 1);
  assert.strictEqual(turn2State.activePlayerId, 2);

  // Player 2 can now place at (5, 5) to sandwich (6, 5) against (7, 5)
  const p2LegalMoves = getLegalMoves(turn2State, 2);
  assert.ok(hasCoord(p2LegalMoves, { x: 5, y: 5 }));

  const { nextState: turn3State, events: p2Events } = dispatch(turn2State, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 5, y: 5 },
    skillType: "NONE",
  });

  assert.strictEqual(turn3State.board[5]?.[6]?.teamId, 2);

  const flipEvent = p2Events.find((e) => e.type === "FLIP_BATCH");
  assert.notStrictEqual(flipEvent, undefined);
  assert.strictEqual(flipEvent?.toTeamId, 2);
  assert.ok(hasCoord(flipEvent?.coords ?? [], { x: 6, y: 5 }));
}

function testPioneerWithSpecialSkillAndPurifyPulse() {
  const board = createEmptyBoard(16);
  // Player 1 at (5, 5), Player 2 piece at (7, 6) (no 8-dir line exists)
  setCell(board, 5, 5, makePiece(1, 1, "NONE"));
  setCell(board, 6, 7, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  assert.strictEqual(getLegalMoves(state, 1).length, 0);

  // Player 1 places PURIFY as a pioneer piece at (6, 5)
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 6, y: 5 },
    skillType: "PURIFY",
  });

  // In test state with infinite hand
  const p1 = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(p1?.hand.PURIFY, Infinity);

  assert.strictEqual(
    events.some((e) => e.type === "PIECE_PLACED"),
    true,
  );
  assert.strictEqual(
    events.some((e) => e.type === "PIONEER_PLACED"),
    true,
  );
  assert.strictEqual(
    events.some((e) => e.type === "PIECE_REVEALED" && e.skillType === "PURIFY"),
    true,
  );

  // PURIFY pulse activates at turn end, converting adjacent enemy at (7, 6)
  const pulseEvent = events.find((e) => e.type === "PURIFY_PULSE");
  assert.notStrictEqual(pulseEvent, undefined);
  assert.strictEqual(nextState.board[6]?.[7]?.teamId, 1);
}

function testPioneerRejectedBeyondDistanceLimit() {
  const board = createEmptyBoard(16);
  setCell(board, 5, 5, makePiece(1, 1, "NONE"));
  setCell(board, 12, 12, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);

  // Placing at (5, 8) has Chebyshev distance 3 from (5, 5) -> illegal pioneer move
  assert.throws(() => {
    dispatch(state, {
      type: "PLACE_PIECE",
      playerId: 1,
      coord: { x: 5, y: 8 },
      skillType: "NONE",
    });
  }, new IllegalMoveError("Illegal pioneer move: target must be within 2 tiles of friendly territory"));
}

function testPioneerDropPhaseRespectsDropZone() {
  const board = createEmptyBoard(16);
  setCell(board, 4, 4, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  state.isDropPhase = true;
  state.dropTurnsRemaining = 4;
  const player1 = state.players.find((p) => p.id === 1);
  if (player1) {
    player1.dropZone = { center: { x: 4, y: 4 }, radius: 2 };
  }

  const pioneerMoves = getPioneerMoves(state, 1);
  // All pioneer moves must be within dropZone (Chebyshev distance <= 2 of center (4, 4))
  for (const c of pioneerMoves) {
    const dist = Math.max(Math.abs(c.x - 4), Math.abs(c.y - 4));
    assert.ok(dist <= 2);
  }

  // Target at (4, 7) is outside dropZone (radius 2)
  assert.throws(() => {
    dispatch(state, {
      type: "PLACE_PIECE",
      playerId: 1,
      coord: { x: 4, y: 7 },
      skillType: "NONE",
    });
  }, new IllegalMoveError("Placement outside assigned drop zone during Drop Phase"));
}

describe("pioneer placement (開拓落子 / bridge step)", () => {
  it(
    "pioneer_activates_when_no_standard_captures_exist",
    testPioneerActivatesWhenNoCaptures,
  );
  it(
    "pioneer_placement_succeeds_without_capture",
    testPioneerPlacementSucceedsWithoutCapture,
  );
  it(
    "pioneer_placement_rejected_if_standard_capture_is_available",
    testPioneerRejectedWhenStandardCaptureAvailable,
  );
  it(
    "pioneer_bridging_enables_subsequent_captures",
    testPioneerBridgingEnablesSubsequentCaptures,
  );
  it(
    "pioneer_with_special_skill_and_purify_pulse",
    testPioneerWithSpecialSkillAndPurifyPulse,
  );
  it(
    "pioneer_rejected_when_target_exceeds_distance_limit",
    testPioneerRejectedBeyondDistanceLimit,
  );
  it(
    "pioneer_drop_phase_respects_drop_zone",
    testPioneerDropPhaseRespectsDropZone,
  );
});
