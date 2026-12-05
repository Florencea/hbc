import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectBestMove } from "../ai.js";
import { createInitialGame, dispatch } from "../pipeline.js";

import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function testAiDiversifiesSkillSelection() {
  const board = createEmptyBoard(16);
  // Place pieces so Player 1 can capture into corner (0, 0)
  setCell(board, 0, 2, makePiece(1, 1, "NONE"));
  setCell(board, 0, 1, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const player = state.players.find((p) => p.id === 1);
  assert.notStrictEqual(player, undefined);
  if (!player) return;

  player.hand = {
    NONE: Infinity,
    WALL: 1,
    PIERCE: 2,
    BOMB: 2,
    PURIFY: 1,
    COUNTER: 1,
  };

  const action = selectBestMove(state, 1, "MEDIUM");
  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction3 = action.type === "PLACE_PIECE" ? action : null;
  assert.deepStrictEqual(placeAction3?.coord, { x: 0, y: 0 });
  // On a corner, WALL creates an impregnable corner wall and should beat BOMB
  assert.strictEqual(placeAction3?.skillType, "WALL");
}

function testAiVoluntarilySelectsPierce() {
  const board = createEmptyBoard(16);
  // Attacker Team 1 at (2, 2); (3, 2) is Team 2 WALL; (4, 2) is Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "WALL", true));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const player = state.players.find((p) => p.id === 1);
  assert.notStrictEqual(player, undefined);
  if (!player) return;
  player.isForcedSpecial = false;
  player.hand = {
    NONE: Infinity,
    WALL: 0,
    PIERCE: 1,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 0,
  };

  const action = selectBestMove(state, 1, "MEDIUM");
  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction4 = action.type === "PLACE_PIECE" ? action : null;
  assert.deepStrictEqual(placeAction4?.coord, { x: 2, y: 2 });
  assert.strictEqual(placeAction4?.skillType, "PIERCE");
}

function testAiVoluntarilySelectsPurify() {
  const board = createEmptyBoard(16);
  // Placed piece at (5, 5) flanks (5, 6) [Team 2] against (5, 7) [Team 1]
  setCell(board, 5, 6, makePiece(2, 2, "NONE"));
  setCell(board, 5, 7, makePiece(1, 1, "NONE"));

  // Surrounding cluster in 3x3 of (5, 5)
  setCell(board, 4, 4, makePiece(2, 2, "NONE"));
  setCell(board, 4, 5, makePiece(2, 2, "NONE"));
  setCell(board, 5, 4, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const player = state.players.find((p) => p.id === 1);
  assert.notStrictEqual(player, undefined);
  if (!player) return;
  player.isForcedSpecial = false;
  player.hand = {
    NONE: Infinity,
    WALL: 0,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 1,
    COUNTER: 0,
  };

  const action = selectBestMove(state, 1, "MEDIUM");
  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction5 = action.type === "PLACE_PIECE" ? action : null;
  assert.deepStrictEqual(placeAction5?.coord, { x: 5, y: 5 });
  assert.strictEqual(placeAction5?.skillType, "PURIFY");
}

function testAiVoluntarilySelectsCounter() {
  const board = createEmptyBoard(16);
  // Placed piece at (1, 0) [C-square next to empty corner (0, 0)]
  setCell(board, 0, 2, makePiece(2, 2, "NONE"));
  setCell(board, 0, 3, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const player = state.players.find((p) => p.id === 1);
  assert.notStrictEqual(player, undefined);
  if (!player) return;
  player.isForcedSpecial = false;
  player.hand = {
    NONE: Infinity,
    WALL: 0,
    PIERCE: 0,
    BOMB: 0,
    PURIFY: 0,
    COUNTER: 1,
  };

  const action = selectBestMove(state, 1, "MEDIUM");
  assert.strictEqual(action.type, "PLACE_PIECE");
  const placeAction6 = action.type === "PLACE_PIECE" ? action : null;
  assert.deepStrictEqual(placeAction6?.coord, { x: 1, y: 0 });
  assert.strictEqual(placeAction6?.skillType, "COUNTER");
}

function findPlayerById(players, playerId) {
  return players.find((p) => p.id === playerId);
}

function stepAiSimulationTurn(currentState) {
  const action = selectBestMove(
    currentState,
    currentState.activePlayerId,
    "MEDIUM",
  );
  let nextState = currentState;
  assert.doesNotThrow(() => {
    const res = dispatch(currentState, action);
    nextState = res.nextState;
  });
  return nextState;
}

function testAiVsAiActivelyDeploysSpecialSkills() {
  const { state: initState } = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  let state = initState;
  let voluntarySpecialCount = 0;
  let totalMoves = 0;

  for (let turn = 0; turn < 40 && !state.isGameOver; turn++) {
    const activePlayer = findPlayerById(state.players, state.activePlayerId);
    const wasForced = activePlayer?.isForcedSpecial ?? false;
    const action = selectBestMove(state, state.activePlayerId, "MEDIUM");
    if (action.type === "PLACE_PIECE") {
      totalMoves++;
      if (action.skillType && action.skillType !== "NONE" && !wasForced) {
        voluntarySpecialCount++;
      }
    }
    const res = dispatch(state, action);
    state = res.nextState;
  }

  assert.ok(totalMoves > 20);
  assert.ok(voluntarySpecialCount > 5);
}

function testAiVsAiGameSimulation() {
  const presets = ["CROSSROADS", "ARCHIPELAGO", "TRENCHES"];
  for (const preset of presets) {
    let { state } = createInitialGame({ mapPreset: preset, boardSize: 16 });
    for (let turn = 0; turn < 40 && !state.isGameOver; turn++) {
      state = stepAiSimulationTurn(state);
    }
  }
}

describe("Heuristic AI Skill Selection & Simulation (src/engine/ai.ts)", () => {
  it(
    "ai_diversifies_skill_selection: does not spam BOMB and prioritizes WALL on high-value corners",
    testAiDiversifiesSkillSelection,
  );
  it(
    "ai_voluntarily_selects_pierce_to_penetrate_wall: chooses PIERCE over NONE when enemy wall is present",
    testAiVoluntarilySelectsPierce,
  );
  it(
    "ai_voluntarily_selects_purify_against_dense_clusters: chooses PURIFY over NONE when adjacent to multiple enemies",
    testAiVoluntarilySelectsPurify,
  );
  it(
    "ai_voluntarily_selects_counter_on_bait_square: chooses COUNTER on C-square to punish opponent recapture",
    testAiVoluntarilySelectsCounter,
  );
  it(
    "ai_vs_ai_actively_deploys_special_skills: voluntary special moves occur frequently throughout match",
    testAiVsAiActivelyDeploysSpecialSkills,
  );
  it(
    "ai_vs_ai_game_simulation: complete multi-turn match without any illegal move errors",
    testAiVsAiGameSimulation,
  );
});
