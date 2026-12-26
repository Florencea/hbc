import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialGame } from "../../engine/index.js";
import { createDerivedSelector } from "../derivedState.js";
import { createInitialAppState } from "../state.js";

function makeAppState() {
  const initialGame = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  return createInitialAppState(initialGame);
}

function testHoverReusesMovesCacheAndBoardLayer() {
  const state = makeAppState();
  state.gameMode = "PVP";
  const selectDerived = createDerivedSelector();

  const first = selectDerived(state);
  const firstMove = first.availableMoves.standardMoves[0];
  assert.notStrictEqual(firstMove, undefined);

  state.hoveredCoord = firstMove ?? null;
  const second = selectDerived(state);

  assert.strictEqual(second.availableMoves, first.availableMoves);
  assert.strictEqual(second.standardMoveSet, first.standardMoveSet);
  assert.strictEqual(second.currentBoard, first.currentBoard);
  assert.ok(second.previewCapturedSet.size > 0);
}

function testEventLogMasksEnemyHiddenSkillsInPve() {
  const state = makeAppState();
  state.gameMode = "PVE";
  state.isGodMode = true;
  state.eventLogs = [
    {
      type: "PIECE_PLACED",
      coord: { x: 5, y: 5 },
      piece: { teamId: 2, playerId: 2, skillType: "BOMB", isRevealed: false },
    },
    {
      type: "SKILL_ACQUIRED",
      playerId: 2,
      skillType: "COUNTER",
      currentHandCount: 1,
    },
    {
      type: "PIECE_PLACED",
      coord: { x: 6, y: 6 },
      piece: { teamId: 1, playerId: 1, skillType: "WALL", isRevealed: false },
    },
  ];

  const selectDerived = createDerivedSelector();
  const derived = selectDerived(state);

  assert.strictEqual(derived.visibleEventLogs.length, 2);
  assert.strictEqual(derived.visibleEventLogs[0]?.piece?.skillType, "NONE");
  assert.strictEqual(derived.visibleEventLogs[1]?.piece?.skillType, "WALL");
}

function testGodModeInPvpExposesFullEventLog() {
  const state = makeAppState();
  state.gameMode = "PVP";
  state.isGodMode = true;
  state.eventLogs = [
    {
      type: "PIECE_PLACED",
      coord: { x: 5, y: 5 },
      piece: { teamId: 2, playerId: 2, skillType: "BOMB", isRevealed: false },
    },
  ];

  const selectDerived = createDerivedSelector();
  const derived = selectDerived(state);

  assert.strictEqual(derived.visibleEventLogs, state.eventLogs);
  assert.strictEqual(derived.visibleEventLogs[0]?.piece?.skillType, "BOMB");
}

describe("App Derived State Selector (src/app/derivedState.js)", () => {
  it(
    "reuses cached board and legal move sets when only hoveredCoord changes",
    testHoverReusesMovesCacheAndBoardLayer,
  );
  it(
    "masks unrevealed opponent skills and hides opponent acquisitions in PVE event logs",
    testEventLogMasksEnemyHiddenSkillsInPve,
  );
  it(
    "preserves full unmasked event stream in PVP god mode",
    testGodModeInPvpExposesFullEventLog,
  );
});
