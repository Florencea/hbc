import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";
import { dispatch, resolveAction } from "../pipeline.js";

function testUserScenarioTeam1BombTriggersForTeam1() {
  const board = createEmptyBoard(16);
  // (8, 7) Team 1 NONE, (9, 7) Team 1 BOMB (unrevealed)
  setCell(board, 7, 8, makePiece(1, 1, "NONE"));
  setCell(board, 7, 9, makePiece(1, 1, "BOMB", false));
  // (9, 8) Team 2 NONE, (8, 8) Team 2 NONE
  setCell(board, 8, 9, makePiece(2, 2, "NONE"));
  setCell(board, 8, 8, makePiece(2, 2, "NONE"));

  // Player 2 plays at (9, 6), flanking (9, 7) [Team 1 BOMB] against (9, 8) [Team 2]
  const state = makeTestState(board, 2);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 9, y: 6 },
    skillType: "NONE",
  });

  const bombEvent = events.find((e) => e.type === "BOMB_TRIGGERED");
  assert.notStrictEqual(bombEvent, undefined);
  assert.deepStrictEqual(bombEvent?.coord, { x: 9, y: 7 });
  assert.strictEqual(bombEvent?.teamId, 1);
  assert.strictEqual(bombEvent?.factionId, 1);

  assert.strictEqual(nextState.board[6]?.[9]?.teamId, 1);
  assert.strictEqual(nextState.board[7]?.[9]?.teamId, 1);
  assert.strictEqual(nextState.board[7]?.[9]?.skillType, "NONE");
  assert.strictEqual(nextState.board[7]?.[8]?.teamId, 1);
  assert.strictEqual(nextState.board[8]?.[9]?.teamId, 1);
  assert.strictEqual(nextState.board[8]?.[8]?.teamId, 1);
}

function testWallPenetratedByPierceRevertsToNone() {
  const board = createEmptyBoard(16);
  setCell(board, 1, 2, makePiece(2, 2, "NONE"));
  setCell(board, 3, 2, makePiece(2, 2, "WALL", false));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  assert.strictEqual(turn1.nextState.board[3]?.[2]?.teamId, 1);
  assert.strictEqual(turn1.nextState.board[3]?.[2]?.skillType, "NONE");

  // Turn 2: Player 2 plays at (2, 5); upward raycast is NOT blocked
  const turn2 = dispatch(turn1.nextState, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 2, y: 5 },
    skillType: "NONE",
  });

  assert.strictEqual(turn2.nextState.board[4]?.[2]?.teamId, 2);
  assert.strictEqual(turn2.nextState.board[3]?.[2]?.teamId, 2);
  assert.strictEqual(turn2.nextState.board[2]?.[2]?.teamId, 2);
  assert.strictEqual(
    turn2.events.find((e) => e.type === "RAYCAST_BLOCKED"),
    undefined,
  );
}

function testCounterBypassedByPierceRevertsToNone() {
  const board = createEmptyBoard(16);
  setCell(board, 1, 2, makePiece(2, 2, "NONE"));
  setCell(board, 3, 2, makePiece(2, 2, "COUNTER", false));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  assert.strictEqual(turn1.nextState.board[3]?.[2]?.teamId, 1);
  assert.strictEqual(turn1.nextState.board[3]?.[2]?.skillType, "NONE");

  const turn2 = dispatch(turn1.nextState, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 2, y: 5 },
    skillType: "NONE",
  });

  assert.strictEqual(
    turn2.events.find((e) => e.type === "COUNTER_TRIGGERED"),
    undefined,
  );
  assert.strictEqual(turn2.nextState.board[3]?.[2]?.teamId, 2);
}

function testPurifyClearsDurationWhenFlipped() {
  const board = createEmptyBoard(16);
  setCell(board, 3, 2, { ...makePiece(2, 2, "PURIFY", true), duration: 3 });
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[3]?.[2]?.teamId, 1);
  assert.strictEqual(nextState.board[3]?.[2]?.skillType, "NONE");
  assert.strictEqual(nextState.board[3]?.[2]?.duration, undefined);

  const purifyPulse = events.find(
    (e) => e.type === "PURIFY_PULSE" && e.coord.x === 2 && e.coord.y === 3,
  );
  assert.strictEqual(purifyPulse, undefined);
}

function testPierceRevertsToNoneWhenFlipped() {
  const board = createEmptyBoard(16);
  setCell(board, 3, 2, makePiece(2, 2, "PIERCE", true));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[3]?.[2]?.teamId, 1);
  assert.strictEqual(nextState.board[3]?.[2]?.skillType, "NONE");
}

function testCounterBacklashPierceImmunity() {
  const board = createEmptyBoard(16);
  // Line: (3, 2) Team 2 PIERCE; (4, 2) Team 2 COUNTER; (5, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "PIERCE", false));
  setCell(board, 2, 4, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 5, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.notStrictEqual(
    events.find((e) => e.type === "COUNTER_TRIGGERED"),
    undefined,
  );
  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[3]?.skillType, "PIERCE");
  assert.strictEqual(nextState.board[2]?.[3]?.isRevealed, true);
  assert.strictEqual(nextState.board[2]?.[4]?.skillType, "NONE");
}

describe("Skill Reversion & Immunity Suite (skills.test.ts)", () => {
  it(
    "user_scenario_team1_bomb_triggers_for_team1_when_flipped_by_team2: When Team 2 flips Team 1's BOMB at (9, 7), it explodes for Team 1",
    testUserScenarioTeam1BombTriggersForTeam1,
  );
  it(
    "wall_penetrated_by_pierce_reverts_to_none_and_does_not_block_later: WALL penetrated by PIERCE becomes NONE and no longer blocks raycasts",
    testWallPenetratedByPierceRevertsToNone,
  );
  it(
    "counter_bypassed_by_pierce_reverts_to_none_and_does_not_counter_later: COUNTER bypassed by PIERCE becomes NONE and does not trigger on next flip",
    testCounterBypassedByPierceRevertsToNone,
  );
  it(
    "purify_clears_duration_and_reverts_to_none_when_flipped: PURIFY flipped by sandwiching clears duration and stops pulsing",
    testPurifyClearsDurationWhenFlipped,
  );
  it(
    "pierce_reverts_to_none_when_flipped_by_normal_piece: PIERCE flipped by raycast reverts to standard piece",
    testPierceRevertsToNoneWhenFlipped,
  );
  it(
    "counter_backlash_pierce_immunity: PIERCE piece is immune to COUNTER backlash reversal stream",
    testCounterBacklashPierceImmunity,
  );
});
