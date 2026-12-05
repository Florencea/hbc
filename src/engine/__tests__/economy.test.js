import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dispatch } from "../pipeline.js";
import { SKILL_SPECS } from "../constants.js";
import { createEmptyBoard, makePiece, setCell } from "./helpers.js";

function createEconomyPlayer(id, teamId, name, overrides) {
  return {
    id,
    teamId,
    name,
    hand: {
      NONE: Infinity,
      WALL: 0,
      PIERCE: 0,
      BOMB: 0,
      PURIFY: 0,
      COUNTER: 0,
      ...overrides?.hand,
    },
    charge: {
      NONE: 0,
      WALL: 0,
      PIERCE: 0,
      BOMB: 0,
      PURIFY: 0,
      COUNTER: 0,
      ...overrides?.charge,
    },
    isForcedSpecial: overrides?.isForcedSpecial ?? false,
  };
}

function makeStandardCaptureState(player1Overrides) {
  const board = createEmptyBoard(16);
  // (2, 2) [Team 1] captures (2, 3) [Team 2] against (2, 4) [Team 1]
  setCell(board, 3, 2, makePiece(2, 2, "NONE"));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  return {
    board,
    size: 16,
    currentTurn: 1,
    activePlayerId: 1,
    players: [
      createEconomyPlayer(1, 1, "Player 1", player1Overrides),
      createEconomyPlayer(2, 2, "Player 2"),
    ],
    isGameOver: false,
    winnerTeamId: null,
    mapPreset: "CROSSROADS",
    isDropPhase: false,
    dropTurnsRemaining: 0,
  };
}

function testCannotPlaySkillWithoutHandStock() {
  const state = makeStandardCaptureState({ hand: { WALL: 0 } });

  assert.throws(
    () =>
      dispatch(state, {
        type: "PLACE_PIECE",
        playerId: 1,
        coord: { x: 2, y: 2 },
        skillType: "WALL",
      }),
    /Player does not have this skill in hand/u,
  );
}

function testPlayingSkillDecrementsHandStock() {
  const state = makeStandardCaptureState({ hand: { WALL: 2 } });

  const { nextState } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "WALL",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.hand.WALL, 1);

  // Ensure pure state transitions: original state remains untouched
  assert.strictEqual(state.players[0]?.hand.WALL, 2);
}

function testCooldownIncrementsAndGrantsSkill() {
  // PIERCE has CD = 3, maxHand = 2; set charge to cd - 1 so 1 move reaches CD
  const state = makeStandardCaptureState({
    charge: { PIERCE: SKILL_SPECS.PIERCE.cd - 1 },
  });

  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.hand.PIERCE, 1);
  assert.strictEqual(player1After?.charge.PIERCE, 0);

  const acquiredEvent = events.find(
    (e) => e.type === "SKILL_ACQUIRED" && e.skillType === "PIERCE",
  );
  assert.notStrictEqual(acquiredEvent, undefined);
  assert.strictEqual(acquiredEvent?.playerId, 1);
  assert.strictEqual(acquiredEvent?.skillType, "PIERCE");
  assert.strictEqual(acquiredEvent?.currentHandCount, 1);
}

function testForcedDischargeTriggersOnCapOverflow() {
  // All skills at maxHand except BOMB which is at maxHand - 1 with charge at cd - 1
  const state = makeStandardCaptureState({
    hand: {
      WALL: SKILL_SPECS.WALL.maxHand,
      PIERCE: SKILL_SPECS.PIERCE.maxHand,
      BOMB: SKILL_SPECS.BOMB.maxHand - 1,
      PURIFY: SKILL_SPECS.PURIFY.maxHand,
      COUNTER: SKILL_SPECS.COUNTER.maxHand,
    },
    charge: {
      BOMB: SKILL_SPECS.BOMB.cd - 1,
    },
  });

  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.hand.BOMB, SKILL_SPECS.BOMB.maxHand);
  assert.strictEqual(player1After?.charge.BOMB, 0);
  assert.strictEqual(player1After?.isForcedSpecial, true);

  const forcedEvent = events.find((e) => e.type === "FORCED_SPECIAL_TRIGGERED");
  assert.notStrictEqual(forcedEvent, undefined);
  assert.strictEqual(forcedEvent?.playerId, 1);
}

function testForcedDischargeRejectsNonePlacement() {
  const state = makeStandardCaptureState({
    hand: { BOMB: 1 },
    isForcedSpecial: true,
  });

  // Playing NONE explicitly
  assert.throws(
    () =>
      dispatch(state, {
        type: "PLACE_PIECE",
        playerId: 1,
        coord: { x: 2, y: 2 },
        skillType: "NONE",
      }),
    /Forced special move required: hand cap reached/u,
  );

  // Playing with omitted skillType (defaults to NONE)
  assert.throws(
    () =>
      dispatch(state, {
        type: "PLACE_PIECE",
        playerId: 1,
        coord: { x: 2, y: 2 },
      }),
    /Forced special move required: hand cap reached/u,
  );

  // Playing with special piece from hand succeeds and clears isForcedSpecial
  const { nextState } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "BOMB",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.isForcedSpecial, false);
  assert.strictEqual(player1After?.hand.BOMB, 0);
}

describe("Economy Engine Suite (economy.test.ts)", () => {
  it(
    "cannot_play_skill_without_hand_stock: Throws error when playing a skill with count 0",
    testCannotPlaySkillWithoutHandStock,
  );
  it(
    "playing_skill_decrements_hand_stock: Placing a skill reduces hand count by 1",
    testPlayingSkillDecrementsHandStock,
  );
  it(
    "cooldown_increments_and_grants_skill: Accumulating charges grants a skill and resets charge counter",
    testCooldownIncrementsAndGrantsSkill,
  );
  it(
    "forced_discharge_triggers_on_cap_overflow: Reaching cap and completing CD enforces isForcedSpecial: true",
    testForcedDischargeTriggersOnCapOverflow,
  );
  it(
    "forced_discharge_rejects_none_placement: When isForcedSpecial: true, playing NONE throws an error",
    testForcedDischargeRejectsNonePlacement,
  );
});
