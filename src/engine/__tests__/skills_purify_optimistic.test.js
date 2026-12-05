import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";
import { dispatch, resolveAction } from "../pipeline.js";

function testPurifySilentConversion() {
  const board = createEmptyBoard(16);
  // Placed piece at (5, 5) flanks (5, 6) [Team 2] against (5, 7) [Team 1]
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));
  // Inside 3x3 of (5, 5): Enemy BOMB at (4, 4), Enemy COUNTER at (4, 5)
  setCell(board, 4, 4, makePiece(2, 2, "BOMB", false));
  setCell(board, 5, 4, makePiece(2, 2, "COUNTER", false));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 5 },
    skillType: "PURIFY",
  });

  assert.notStrictEqual(
    events.find((e) => e.type === "PURIFY_PULSE"),
    undefined,
  );
  assert.strictEqual(
    events.find((e) => e.type === "BOMB_TRIGGERED"),
    undefined,
  );
  assert.strictEqual(
    events.find((e) => e.type === "COUNTER_TRIGGERED"),
    undefined,
  );

  assert.strictEqual(nextState.board[4]?.[4]?.teamId, 1);
  assert.strictEqual(nextState.board[4]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[4]?.[4]?.isRevealed, true);

  assert.strictEqual(nextState.board[5]?.[4]?.teamId, 1);
  assert.strictEqual(nextState.board[5]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[5]?.[4]?.isRevealed, true);
}

function testPurifyDissolvesAfterDuration() {
  const board = createEmptyBoard(16);
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);

  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 5 },
    skillType: "PURIFY",
  });
  assert.strictEqual(turn1.nextState.board[5]?.[5]?.skillType, "PURIFY");
  assert.strictEqual(turn1.nextState.board[5]?.[5]?.duration, 2);

  const turn2 = dispatch(turn1.nextState, { type: "PASS_TURN", playerId: 2 });
  assert.strictEqual(turn2.nextState.board[5]?.[5]?.skillType, "PURIFY");
  assert.strictEqual(turn2.nextState.board[5]?.[5]?.duration, 1);

  const turn3 = dispatch(turn2.nextState, { type: "PASS_TURN", playerId: 1 });
  assert.strictEqual(turn3.nextState.board[5]?.[5]?.skillType, "NONE");
}

function testPurifyPulseRetainsWallSkill() {
  const board = createEmptyBoard(16);
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));
  // Adjacent at (4, 5): Team 2 WALL
  setCell(board, 5, 4, makePiece(2, 2, "WALL", false));

  const state = makeTestState(board, 1);
  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 5 },
    skillType: "PURIFY",
  });

  assert.strictEqual(turn1.nextState.board[5]?.[4]?.teamId, 1);
  assert.strictEqual(turn1.nextState.board[5]?.[4]?.skillType, "WALL");
  assert.strictEqual(turn1.nextState.board[5]?.[4]?.isRevealed, true);

  // Turn 2: Player 2 plays at (3, 5); downward captures (3, 6), rightward blocked by WALL
  setCell(turn1.nextState.board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(turn1.nextState.board, 6, 3, makePiece(1, 1, "NONE"));
  setCell(turn1.nextState.board, 7, 3, makePiece(2, 2, "NONE"));

  const turn2 = dispatch(turn1.nextState, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 3, y: 5 },
    skillType: "NONE",
  });

  assert.strictEqual(turn2.nextState.board[6]?.[3]?.teamId, 2);
  const blockedEvent = turn2.events.find(
    (e) => e.type === "RAYCAST_BLOCKED" && e.coord.x === 4 && e.coord.y === 5,
  );
  assert.notStrictEqual(blockedEvent, undefined);
  assert.strictEqual(turn2.nextState.board[5]?.[5]?.teamId, 1);
}

function testPurifyPulseRetainsPurifySkill() {
  const board = createEmptyBoard(16);
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));
  setCell(board, 5, 4, { ...makePiece(2, 2, "PURIFY", true), duration: 2 });

  const state = makeTestState(board, 1);
  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 5 },
    skillType: "PURIFY",
  });

  assert.strictEqual(turn1.nextState.board[5]?.[4]?.teamId, 1);
  assert.strictEqual(turn1.nextState.board[5]?.[4]?.skillType, "PURIFY");
}

function testOptimisticBlindMoveBlockedByHiddenWall() {
  const board = createEmptyBoard(16);
  // Hidden enemy WALL at (2, 3), friendly piece at (2, 4)
  setCell(board, 2, 3, makePiece(2, 2, "WALL", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));
  // Independent standard move at (8, 8)
  setCell(board, 8, 9, makePiece(2, 2, "NONE"));
  setCell(board, 8, 10, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 1);
  assert.strictEqual(nextState.board[2]?.[2]?.skillType, "NONE");

  const wallPiece = nextState.board[2]?.[3];
  assert.strictEqual(wallPiece?.isRevealed, true);
  assert.strictEqual(wallPiece?.skillType, "WALL");
  assert.strictEqual(wallPiece?.teamId, 2);

  assert.strictEqual(
    events.some((e) => e.type === "PIECE_PLACED"),
    true,
  );
  const wallRevealed = events.find(
    (e) => e.type === "PIECE_REVEALED" && e.coord.x === 3 && e.coord.y === 2,
  );
  assert.notStrictEqual(wallRevealed, undefined);
  assert.strictEqual(wallRevealed?.skillType, "WALL");

  const rayBlocked = events.find(
    (e) => e.type === "RAYCAST_BLOCKED" && e.coord.x === 3 && e.coord.y === 2,
  );
  assert.notStrictEqual(rayBlocked, undefined);
  assert.strictEqual(
    events.some((e) => e.type === "FLIP_BATCH"),
    false,
  );
  assert.strictEqual(nextState.activePlayerId, 2);
}

function testTrulyIllegalMoveRejectedUnderOptimisticRules() {
  const board = createEmptyBoard(16);
  setCell(board, 8, 9, makePiece(2, 2, "NONE"));
  setCell(board, 8, 10, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);

  assert.throws(
    () =>
      resolveAction(state, {
        type: "PLACE_PIECE",
        playerId: 1,
        coord: { x: 0, y: 0 },
        skillType: "NONE",
      }),
    /Illegal move: must capture at least one piece/u,
  );
}

function testRevealedWallBlocksOptimisticMove() {
  const board = createEmptyBoard(16);
  setCell(board, 2, 3, makePiece(2, 2, "WALL", true));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));
  setCell(board, 8, 9, makePiece(2, 2, "NONE"));
  setCell(board, 8, 10, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);

  assert.throws(
    () =>
      resolveAction(state, {
        type: "PLACE_PIECE",
        playerId: 1,
        coord: { x: 2, y: 2 },
        skillType: "NONE",
      }),
    /Illegal move: must capture at least one piece/u,
  );

  const { nextState } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });
  assert.strictEqual(nextState.board[2]?.[2]?.skillType, "PIERCE");
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 1);
}

describe("Skill Purify & Optimistic Move Suite (skills.test.ts)", () => {
  it(
    "purify_silent_conversion: PURIFY pulses 3x3 containing a BOMB and a COUNTER -> both convert quietly without exploding or counter-attacking",
    testPurifySilentConversion,
  );
  it(
    "purify_dissolves_after_duration: PURIFY self-dissolves to normal piece after 3 turns",
    testPurifyDissolvesAfterDuration,
  );
  it(
    "purify_pulse_retains_wall_skill_on_conversion: PURIFY converts enemy WALL faction without clearing WALL skill",
    testPurifyPulseRetainsWallSkill,
  );
  it(
    "purify_pulse_retains_purify_skill_on_conversion: PURIFY assimilates enemy PURIFY without clearing PURIFY skill",
    testPurifyPulseRetainsPurifySkill,
  );
  it(
    "optimistic_blind_move_blocked_by_hidden_wall_succeeds_with_zero_flips: blind move into hidden WALL succeeds, reveals WALL, blocks raycast, flips 0 pieces, and advances turn",
    testOptimisticBlindMoveBlockedByHiddenWall,
  );
  it(
    "truly_illegal_move_still_rejected_under_optimistic_rules: move that has 0 captures even under sanitized perspective throws IllegalMoveError",
    testTrulyIllegalMoveRejectedUnderOptimisticRules,
  );
  it(
    "revealed_wall_blocks_optimistic_move_for_non_pierce: move into a known revealed wall is not optimistic and throws IllegalMoveError",
    testRevealedWallBlocksOptimisticMove,
  );
});
