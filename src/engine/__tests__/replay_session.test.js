import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialGame, dispatch } from "../pipeline.js";
import {
  createMatchTracker,
  createReplaySession,
  parseHbcPgn,
  replayMatchActions,
  serializeToHbcPgn,
} from "../replay.js";

import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

function buildTestHistory() {
  const initial = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const tracker = createMatchTracker(initial.state);

  const action1 = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  };
  const res1 = dispatch(initial.state, action1);
  tracker.recordStep(action1, res1.nextState, res1.events);

  return tracker.getHistory();
}

function buildMaskedReplayHistory() {
  const board = createEmptyBoard(16);
  // Place hidden enemy WALL at (5, 5) belonging to Team 2
  setCell(board, 5, 5, makePiece(2, 2, "WALL", false));
  const testState = makeTestState(board, 1);

  return {
    metadata: {
      id: "m-test",
      date: new Date().toISOString(),
      mapPreset: "CROSSROADS",
      boardSize: 16,
      players: testState.players.map((p) => ({
        id: p.id,
        teamId: p.teamId,
        name: p.name,
      })),
      winnerTeamId: null,
      totalTurns: 1,
      isGameOver: false,
    },
    initialState: testState,
    steps: [
      {
        stepIndex: 0,
        turnNumber: 1,
        playerId: 1,
        action: {
          type: "PLACE_PIECE",
          playerId: 1,
          coord: { x: 5, y: 6 },
          skillType: "NONE",
        },
        events: [],
        notation: "1. P1:F7[NONE]",
        stateSnapshot: testState,
      },
    ],
  };
}

function testPgnSerializeAndParseRoundTrip() {
  const initial = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const tracker = createMatchTracker(initial.state, "crossroads-match");

  const action1 = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  };
  const res1 = dispatch(initial.state, action1);
  tracker.recordStep(action1, res1.nextState, res1.events);

  const action2 = {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 6, y: 6 },
    skillType: "WALL",
  };
  // For testing, mock state step
  tracker.recordStep(action2, res1.nextState, []);

  const pgn = serializeToHbcPgn(tracker.getHistory());
  assert.ok(pgn.includes('[MapPreset "CROSSROADS"]'));
  assert.ok(pgn.includes('[BoardSize "16"]'));
  assert.ok(pgn.includes("1. P1:I7[NONE]"));
  assert.ok(pgn.includes("2. P2:G7[WALL]"));

  const parsed = parseHbcPgn(pgn);
  assert.strictEqual(parsed.mapPreset, "CROSSROADS");
  assert.strictEqual(parsed.boardSize, 16);
  assert.strictEqual(parsed.actions.length, 2);
  assert.deepStrictEqual(parsed.actions[0], action1);
  assert.deepStrictEqual(parsed.actions[1], action2);
}

function testPgnParsesPasses() {
  const pgnText = `
[Event "Test"]
[MapPreset "CROSSROADS"]
[BoardSize "16"]

1. P1:PASS 2. P2:H8[NONE]
`;
  const parsed = parseHbcPgn(pgnText);
  assert.strictEqual(parsed.actions.length, 2);
  assert.deepStrictEqual(parsed.actions[0], {
    type: "PASS_TURN",
    playerId: 1,
  });
  assert.deepStrictEqual(parsed.actions[1], {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 7, y: 7 },
    skillType: "NONE",
  });
}

function testDeterministicReplayRebuild() {
  const initial = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });

  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  };

  const liveResult = dispatch(initial.state, action);
  const { history, finalState } = replayMatchActions("CROSSROADS", 16, [
    action,
  ]);

  assert.strictEqual(history.steps.length, 1);
  assert.strictEqual(finalState.currentTurn, liveResult.nextState.currentTurn);
  assert.strictEqual(finalState.board[6]?.[8]?.teamId, 1);
}

function testReplaySessionNavigation() {
  const history = buildTestHistory();
  const session = createReplaySession(history, -1);

  assert.strictEqual(session.getCurrentIndex(), -1);
  assert.strictEqual(session.getCurrentStep(), null);
  assert.strictEqual(session.canStepBackward(), false);
  assert.strictEqual(session.canStepForward(), true);

  const fwd = session.stepForward();
  assert.notStrictEqual(fwd, null);
  assert.strictEqual(session.getCurrentIndex(), 0);
  assert.notStrictEqual(session.getCurrentStep(), null);
  assert.strictEqual(session.canStepForward(), false);
  assert.strictEqual(session.canStepBackward(), true);

  const bwd = session.stepBackward();
  assert.notStrictEqual(bwd, null);
  assert.strictEqual(session.getCurrentIndex(), -1);
  assert.strictEqual(session.getCurrentStep(), null);

  session.jumpToEnd();
  assert.strictEqual(session.getCurrentIndex(), 0);

  session.jumpToStart();
  assert.strictEqual(session.getCurrentIndex(), -1);

  session.jumpToStep(0);
  assert.strictEqual(session.getCurrentIndex(), 0);
}

function testReplaySessionFogOfWarPerspectives() {
  const session = createReplaySession(buildMaskedReplayHistory(), 0);

  // Spectator view (null viewer): reveals true WALL
  const spectatorState = session.getCurrentMaskedState(null);
  assert.strictEqual(spectatorState.board[5]?.[5]?.skillType, "WALL");

  // Player 1 (Enemy) perspective: masks WALL to NONE
  const enemyPerspective = session.getCurrentMaskedState(1);
  assert.strictEqual(enemyPerspective.board[5]?.[5]?.skillType, "NONE");

  // Player 2 (Friendly) perspective: reveals WALL
  const allyPerspective = session.getCurrentMaskedState(2);
  assert.strictEqual(allyPerspective.board[5]?.[5]?.skillType, "WALL");
}

describe("Replay PGN & Session Navigation (src/engine/replay.ts)", () => {
  describe("HBC-PGN Serialization & Parsing", () => {
    it(
      "serializes match history to PGN and parses it back into valid actions",
      testPgnSerializeAndParseRoundTrip,
    );
    it("correctly parses passes in PGN streams", testPgnParsesPasses);
  });

  describe("Deterministic Replay Actions Rebuilder", () => {
    it(
      "reconstructs exact states and steps from an action sequence",
      testDeterministicReplayRebuild,
    );
  });

  describe("ReplaySession Step Navigation & Fog of War", () => {
    it(
      "navigates forward, backward, jumpToStart, and jumpToEnd",
      testReplaySessionNavigation,
    );
    it(
      "sanitizes board states for specific viewer perspectives during replay",
      testReplaySessionFogOfWarPerspectives,
    );
  });
});
