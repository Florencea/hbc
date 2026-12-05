import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";
import { createInitialState, dispatch } from "../pipeline.js";

function hasCoord(list, expected) {
  return list.some((item) => item.x === expected.x && item.y === expected.y);
}

function testInitializeStandardCenterBoard() {
  const state = createInitialState(16);
  assert.strictEqual(state.size, 16);
  assert.strictEqual(state.currentTurn, 1);
  assert.strictEqual(state.board[7]?.[7]?.teamId, 1);
  assert.strictEqual(state.board[7]?.[8]?.teamId, 2);
  assert.strictEqual(state.board[8]?.[7]?.teamId, 2);
  assert.strictEqual(state.board[8]?.[8]?.teamId, 1);
}

function testStandardPlacementFlipAndTurnChange() {
  const state = createInitialState(16);
  // Player 1 plays at (8, 6), which flanks (8, 7) [Team 2] against (8, 8) [Team 1]
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[6]?.[8]?.teamId, 1);
  // Flipped!
  assert.strictEqual(nextState.board[7]?.[8]?.teamId, 1);
  assert.strictEqual(nextState.activePlayerId, 2);
  assert.strictEqual(nextState.currentTurn, 2);

  const placedEvent = events.find((e) => e.type === "PIECE_PLACED");
  assert.notStrictEqual(placedEvent, undefined);

  const flipEvent = events.find((e) => e.type === "FLIP_BATCH");
  assert.notStrictEqual(flipEvent, undefined);
  assert.strictEqual(flipEvent?.toTeamId, 1);
  assert.ok(hasCoord(flipEvent?.coords ?? [], { x: 8, y: 7 }));
}

function testRaycastBlockingByWall() {
  const board = createEmptyBoard(16);
  // Attacker Team 1 at (2, 2)
  // Ray right: (3, 2) Team 2 NONE; (4, 2) Team 2 WALL (unrevealed); (5, 2) Team 1 NONE
  // Ray down: (2, 3) Team 2 NONE; (2, 4) Team 1 NONE (valid capture path)
  setCell(board, 2, 3, makePiece(2, 2, "NONE"));
  setCell(board, 2, 4, makePiece(2, 2, "WALL", false));
  setCell(board, 2, 5, makePiece(1, 1, "NONE"));

  setCell(board, 3, 2, makePiece(2, 2, "NONE"));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  // Wall at (4, 2) should be revealed
  assert.strictEqual(nextState.board[2]?.[4]?.isRevealed, true);
  // Piece at (3, 2) behind wall should NOT be flipped (still Team 2)
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 2);
  // But downwards ray did capture (2, 3)
  assert.strictEqual(nextState.board[3]?.[2]?.teamId, 1);

  const blockedEvent = events.find((e) => e.type === "RAYCAST_BLOCKED");
  assert.notStrictEqual(blockedEvent, undefined);
  assert.deepStrictEqual(blockedEvent?.coord, { x: 4, y: 2 });
}

function testPiercePenetrationThroughWall() {
  const board = createEmptyBoard(16);
  // Attacker Team 1 at (2, 2) using PIERCE
  // (3, 2) Team 2 WALL; (4, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "WALL", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  // Placed piece at (2, 2) is revealed as PIERCE
  assert.strictEqual(nextState.board[2]?.[2]?.isRevealed, true);
  assert.strictEqual(nextState.board[2]?.[2]?.skillType, "PIERCE");
  // The WALL at (3, 2) is penetrated and flipped to Team 1
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 1);

  const revealedEvent = events.find(
    (e) => e.type === "PIECE_REVEALED" && e.skillType === "PIERCE",
  );
  assert.notStrictEqual(revealedEvent, undefined);
}

function testCounterTrapReversesFlipBatch() {
  const board = createEmptyBoard(16);
  // Attacker Team 1 at (2, 2)
  // (3, 2) Team 2 NONE; (4, 2) Team 2 COUNTER (unrevealed); (5, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "NONE"));
  setCell(board, 2, 4, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 5, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  // The counter trap triggers and reverses the batch to Team 2!
  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[2]?.[4]?.isRevealed, true);

  const counterEvent = events.find((e) => e.type === "COUNTER_TRIGGERED");
  assert.notStrictEqual(counterEvent, undefined);
  assert.strictEqual(counterEvent?.defenderTeamId, 2);
  assert.ok(hasCoord(counterEvent?.reversedCoords ?? [], { x: 2, y: 2 }));
}

function testBombChainViaCounterReversal() {
  const board = createEmptyBoard(16);
  // Attacker Team 1 at (2, 2)
  // (3, 2) Team 2 COUNTER; (4, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));

  // Adjacent to the COUNTER at (3, 2), place an unexploded BOMB belonging to Team 1 at (3, 3)
  setCell(board, 3, 3, makePiece(1, 1, "BOMB", false));
  // Surrounding cell at (3, 4) Team 1 NONE
  setCell(board, 4, 3, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  // COUNTER triggered -> chained into BOMB at (3, 3)
  const bombEvent = events.find((e) => e.type === "BOMB_TRIGGERED");
  assert.notStrictEqual(bombEvent, undefined);
  assert.deepStrictEqual(bombEvent?.coord, { x: 3, y: 3 });

  // Bomb detonated -> reverted to NONE
  assert.strictEqual(nextState.board[3]?.[3]?.skillType, "NONE");
  assert.strictEqual(nextState.board[3]?.[3]?.isRevealed, true);
}

function testPurifyPulseSilentConversion() {
  const board = createEmptyBoard(16);
  // Placed piece at (5, 5) PURIFY (Team 1)
  // Flanks (5, 6) [Team 2] against (5, 7) [Team 1]
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));

  // Inside 3x3 of (5, 5), there is an enemy BOMB at (4, 4)
  setCell(board, 4, 4, makePiece(2, 2, "BOMB", false));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 5 },
    skillType: "PURIFY",
  });

  const purifyEvent = events.find((e) => e.type === "PURIFY_PULSE");
  assert.notStrictEqual(purifyEvent, undefined);

  // The enemy BOMB at (4, 4) was dissolved into Team 1 without triggering an explosion!
  assert.strictEqual(nextState.board[4]?.[4]?.teamId, 1);
  assert.strictEqual(nextState.board[4]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[4]?.[4]?.isRevealed, true);

  const bombEvent = events.find((e) => e.type === "BOMB_TRIGGERED");
  assert.strictEqual(bombEvent, undefined);
}

describe("pipeline", () => {
  it("initializes a standard center board", testInitializeStandardCenterBoard);
  it(
    "handles standard piece placement, flip batch, and turn change",
    testStandardPlacementFlipAndTurnChange,
  );
  it(
    "Requirement 1: Raycast Blocking by WALL piece",
    testRaycastBlockingByWall,
  );
  it(
    "Requirement 2: Pierce Penetration through a WALL",
    testPiercePenetrationThroughWall,
  );
  it(
    "Requirement 3: Counter Trap reverses flip batch to defender faction",
    testCounterTrapReversesFlipBatch,
  );
  it(
    "Requirement 4: Bomb Chain Reaction via Counter reversal hitting adjacent BOMB",
    testBombChainViaCounterReversal,
  );
  it(
    "Requirement 6: Purify Pulse aura converts 3x3 without triggering traps",
    testPurifyPulseSilentConversion,
  );
});
