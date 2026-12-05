import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dispatch } from "../pipeline.js";
import { sanitizeForViewer } from "../sanitize.js";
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

function makeEconomyState(board, players, activePlayerId = 1) {
  return {
    board,
    size: 16,
    currentTurn: 1,
    activePlayerId,
    players,
    isGameOver: false,
    winnerTeamId: null,
    mapPreset: "CROSSROADS",
    isDropPhase: false,
    dropTurnsRemaining: 0,
  };
}

function makeMaxPierceCaptureState() {
  const board = createEmptyBoard(16);
  setCell(board, 3, 2, makePiece(2, 2, "NONE"));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));

  return makeEconomyState(board, [
    createEconomyPlayer(1, 1, "Player 1", {
      hand: { PIERCE: SKILL_SPECS.PIERCE.maxHand },
    }),
    createEconomyPlayer(2, 2, "Player 2"),
  ]);
}

function buildSanitizeEconomyPlayers() {
  return [
    createEconomyPlayer(1, 1, "Player 1 (Viewer)", {
      hand: { WALL: 1, PIERCE: 2 },
      charge: { WALL: 1, BOMB: 1, PURIFY: 2, COUNTER: 3 },
      isForcedSpecial: false,
    }),
    createEconomyPlayer(2, 2, "Player 2 (Opponent)", {
      hand: { WALL: 2, PIERCE: 1, BOMB: 3, PURIFY: 1, COUNTER: 1 },
      charge: { WALL: 2, PIERCE: 1, BOMB: 2, PURIFY: 3, COUNTER: 4 },
      isForcedSpecial: true,
    }),
    createEconomyPlayer(3, 1, "Player 3 (Teammate of P1)", {
      hand: { PIERCE: 3, BOMB: 1, PURIFY: 2 },
      charge: { WALL: 2, PIERCE: 1, PURIFY: 1, COUNTER: 2 },
      isForcedSpecial: true,
    }),
  ];
}

function testSanitizeMasksOpponentEconomy() {
  const state = makeEconomyState(
    createEmptyBoard(16),
    buildSanitizeEconomyPlayers(),
  );
  const sanitized = sanitizeForViewer(state, 1);

  const viewerSelf = sanitized.players.find((p) => p.id === 1);
  assert.strictEqual(viewerSelf?.hand.WALL, 1);
  assert.strictEqual(viewerSelf?.charge.PURIFY, 2);

  // Opponent (Player 2, Team 2) must have hand, charges, and isForcedSpecial masked
  const opponent = sanitized.players.find((p) => p.id === 2);
  assert.strictEqual(opponent?.isForcedSpecial, false);
  for (const key of ["NONE", "WALL", "PIERCE", "BOMB", "PURIFY", "COUNTER"]) {
    assert.strictEqual(opponent?.hand[key], 0);
    assert.strictEqual(opponent?.charge[key], 0);
  }

  // Teammate (Player 3, Team 1) must be completely visible to Player 1
  const teammate = sanitized.players.find((p) => p.id === 3);
  assert.strictEqual(teammate?.isForcedSpecial, true);
  assert.strictEqual(teammate?.hand.PIERCE, 3);
  assert.strictEqual(teammate?.hand.BOMB, 1);
  assert.strictEqual(teammate?.charge.WALL, 2);
}

function testChargeFreezesWhenHandAtCap() {
  const state = makeMaxPierceCaptureState();

  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.hand.PIERCE, SKILL_SPECS.PIERCE.maxHand);
  assert.strictEqual(player1After?.charge.PIERCE, 0);
  assert.strictEqual(player1After?.charge.BOMB, 1);

  const pierceAcquired = events.find(
    (e) => e.type === "SKILL_ACQUIRED" && e.skillType === "PIERCE",
  );
  assert.strictEqual(pierceAcquired, undefined);
  assert.strictEqual(player1After?.isForcedSpecial, false);
}

function testChargeResumesAfterSkillConsumed() {
  const state = makeMaxPierceCaptureState();

  const { nextState } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  const player1After = nextState.players.find((p) => p.id === 1);
  assert.strictEqual(player1After?.hand.PIERCE, SKILL_SPECS.PIERCE.maxHand - 1);
  assert.strictEqual(player1After?.charge.PIERCE, 1);
  assert.strictEqual(player1After?.isForcedSpecial, false);
}

function testRebalancedSpecsAdhereToMatrix() {
  assert.deepStrictEqual(SKILL_SPECS.PIERCE, { cd: 3, maxHand: 2 });
  assert.deepStrictEqual(SKILL_SPECS.BOMB, { cd: 4, maxHand: 2 });
  assert.deepStrictEqual(SKILL_SPECS.WALL, { cd: 4, maxHand: 1 });
  assert.deepStrictEqual(SKILL_SPECS.PURIFY, { cd: 5, maxHand: 1 });
  assert.deepStrictEqual(SKILL_SPECS.COUNTER, { cd: 7, maxHand: 1 });
}

describe("Economy Charge & Sanitization Suite (economy.test.ts)", () => {
  it(
    "sanitize_masks_opponent_economy: Opponent hand, charges, and forced flag are completely hidden from opponent view, but visible to allies",
    testSanitizeMasksOpponentEconomy,
  );
  it(
    "charge_freezes_when_hand_is_at_cap: A player holding max hand capacity for a skill does not accumulate charge points for that skill",
    testChargeFreezesWhenHandAtCap,
  );
  it(
    "charge_resumes_after_skill_consumed: After placing a skill from max hand, the skill count decrements and charge resumes from 0 on the next turn",
    testChargeResumesAfterSkillConsumed,
  );
  it(
    "rebalanced_specs_adhere_to_matrix: Verify all skills conform to the new (3, 4, 4, 5, 7) cooldown values",
    testRebalancedSpecsAdhereToMatrix,
  );
});
