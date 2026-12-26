import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyEventToBoard } from "../eventProjection.js";
import { createInitialGame, dispatch } from "../pipeline.js";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function projectEvents(board, events) {
  let current = board;
  for (const event of events) {
    current = applyEventToBoard(current, event);
  }
  return current;
}

function assertBoardParity(actualBoard, expectedBoard) {
  assert.strictEqual(actualBoard.length, expectedBoard.length);
  for (let y = 0; y < expectedBoard.length; y++) {
    for (let x = 0; x < expectedBoard[y].length; x++) {
      const actual = actualBoard[y]?.[x] ?? null;
      const expected = expectedBoard[y]?.[x] ?? null;
      if (expected === null) {
        assert.strictEqual(actual, null);
      } else {
        assert.notStrictEqual(actual, null);
        assert.strictEqual(actual?.teamId, expected.teamId);
        assert.strictEqual(actual?.skillType, expected.skillType);
        assert.strictEqual(actual?.isRevealed, expected.isRevealed);
      }
    }
  }
}

function testStandardPlacementParity() {
  const { state } = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  };

  const { nextState, events } = dispatch(state, action);
  const projected = projectEvents(state.board, events);

  assertBoardParity(projected, nextState.board);
}

function testBombChainAndPurifyParity() {
  const board = createEmptyBoard(16);
  // Team 1 flips Team 2 BOMB at (5, 5) via (5, 4) -> (5, 6)
  setCell(board, 5, 5, makePiece(2, 2, "BOMB", false));
  setCell(board, 6, 5, makePiece(1, 1, "NONE", true));
  // Adjacent Team 1 PIERCE immune to bomb
  setCell(board, 4, 6, makePiece(1, 1, "PIERCE", false));
  // Active Team 1 PURIFY at (10, 10) next to Team 2 COUNTER at (10, 11)
  const purify = makePiece(1, 1, "PURIFY", true);
  purify.duration = 1;
  setCell(board, 10, 10, purify);
  setCell(board, 10, 11, makePiece(2, 2, "COUNTER", false));

  const state = makeTestState(board, 1);
  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 4 },
    skillType: "NONE",
  };

  const { nextState, events } = dispatch(state, action);
  const projected = projectEvents(state.board, events);

  assertBoardParity(projected, nextState.board);
}

describe("Engine Event Board Projection (src/engine/eventProjection.js)", () => {
  it(
    "reproduces nextState.board accurately for standard placement and flips",
    testStandardPlacementParity,
  );
  it(
    "reproduces nextState.board accurately across bomb explosions, pierce immunity, and purify decay",
    testBombChainAndPurifyParity,
  );
});
