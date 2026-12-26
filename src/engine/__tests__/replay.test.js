import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialGame, dispatch } from "../pipeline.js";
import {
  algebraicToCoord,
  coordToAlgebraic,
  createMatchTracker,
  deserializeMatchHistoryFromJson,
  formatActionNotation,
  serializeMatchHistoryToJson,
} from "../replay.js";
import { makePiece } from "./helpers.js";

function testCoordToAlgebraic() {
  assert.strictEqual(coordToAlgebraic({ x: 0, y: 0 }), "A1");
  assert.strictEqual(coordToAlgebraic({ x: 7, y: 7 }), "H8");
  assert.strictEqual(coordToAlgebraic({ x: 15, y: 15 }), "P16");
  assert.strictEqual(coordToAlgebraic({ x: 2, y: 5 }), "C6");
}

function testAlgebraicToCoord() {
  assert.deepStrictEqual(algebraicToCoord("A1"), { x: 0, y: 0 });
  assert.deepStrictEqual(algebraicToCoord("h8"), { x: 7, y: 7 });
  assert.deepStrictEqual(algebraicToCoord("P16"), { x: 15, y: 15 });
  assert.deepStrictEqual(algebraicToCoord("C6"), { x: 2, y: 5 });
}

function testInvalidAlgebraicThrows() {
  assert.throws(
    () => algebraicToCoord("Z1"),
    /Invalid algebraic coordinate: "Z1"/u,
  );
  assert.throws(
    () => algebraicToCoord("A0"),
    /Invalid algebraic coordinate: "A0"/u,
  );
  assert.throws(
    () => algebraicToCoord("A17"),
    /Invalid algebraic coordinate: "A17"/u,
  );
  assert.throws(
    () => algebraicToCoord(""),
    /Invalid algebraic coordinate: ""/u,
  );
}

function testFormatStandardPlacement() {
  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 7, y: 7 },
    skillType: "NONE",
  };
  const events = [
    {
      type: "FLIP_BATCH",
      coords: [
        { x: 7, y: 8 },
        { x: 7, y: 9 },
      ],
      fromTeamIds: [2],
      toTeamId: 1,
    },
  ];

  const notation = formatActionNotation(action, events, 1);
  assert.strictEqual(notation, "1. P1:H8[NONE] {flips:2}");
}

function testFormatPassAction() {
  const action = {
    type: "PASS_TURN",
    playerId: 2,
  };
  const notation = formatActionNotation(action, [], 4);
  assert.strictEqual(notation, "4. P2:PASS");
}

function createComplexCombatEvents() {
  return [
    {
      type: "PIONEER_PLACED",
      coord: { x: 3, y: 4 },
      playerId: 1,
      piece: makePiece(1, 1, "PIERCE"),
    },
    {
      type: "RAYCAST_BLOCKED",
      coord: { x: 3, y: 5 },
      blockerPiece: makePiece(2, 2, "WALL"),
      direction: { x: 0, y: 1 },
    },
    {
      type: "PIECE_REVEALED",
      coord: { x: 3, y: 4 },
      skillType: "PIERCE",
      reason: "PENETRATE",
    },
    {
      type: "BOMB_TRIGGERED",
      coord: { x: 3, y: 6 },
      teamId: 1,
      blastCoords: [
        { x: 2, y: 6 },
        { x: 3, y: 6 },
        { x: 4, y: 6 },
      ],
    },
    {
      type: "COUNTER_TRIGGERED",
      coord: { x: 3, y: 7 },
      defenderTeamId: 2,
      reversedCoords: [{ x: 3, y: 4 }],
    },
    {
      type: "PURIFY_PULSE",
      coord: { x: 8, y: 8 },
      teamId: 1,
      affectedCoords: [{ x: 8, y: 9 }],
      remainingDuration: 2,
    },
  ];
}

function testFormatComplexCombatEvents() {
  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 3, y: 4 },
    skillType: "PIERCE",
  };
  const notation = formatActionNotation(
    action,
    createComplexCombatEvents(),
    10,
  );
  assert.ok(notation.includes("10. P1:D5[PIERCE]"));
  assert.ok(notation.includes("pioneer:1"));
  assert.ok(notation.includes("block:1"));
  assert.ok(notation.includes("penetrate:1"));
  assert.ok(notation.includes("bomb:1(3)"));
  assert.ok(notation.includes("counter:1(1)"));
  assert.ok(notation.includes("purify:1(1)"));
}

function testJsonSerializationPreservesInfinity() {
  const initial = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const tracker = createMatchTracker(initial.state, "test-match-1");

  const action = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  };

  const { nextState, events } = dispatch(initial.state, action);
  tracker.recordStep(action, nextState, events);

  const history = tracker.getHistory();
  const jsonStr = serializeMatchHistoryToJson(history);
  assert.ok(jsonStr.includes("__HBC_INFINITY__"));

  const restored = deserializeMatchHistoryFromJson(jsonStr);
  assert.strictEqual(restored.metadata.id, "test-match-1");
  assert.strictEqual(restored.steps.length, 1);

  const p1 = restored.initialState.players.find((p) => p.id === 1);
  assert.strictEqual(p1?.hand.NONE, Infinity);

  const restoredStep = restored.steps[0];
  assert.deepStrictEqual(restoredStep?.action, action);
  assert.strictEqual(
    restoredStep?.stateSnapshot.currentTurn,
    nextState.currentTurn,
  );
}

function testInvalidJsonPayloadThrows() {
  assert.throws(
    () => deserializeMatchHistoryFromJson("{}"),
    /Invalid HBC match history JSON: missing required fields/u,
  );
}

function testMalformedNestedStateThrows() {
  const malformedPayload = JSON.stringify({
    metadata: {
      id: "bad-1",
      date: "2026-01-01T00:00:00.000Z",
      mapPreset: "CROSSROADS",
      boardSize: 16,
      players: [],
      winnerTeamId: null,
      totalTurns: 0,
      isGameOver: false,
    },
    initialState: {
      board: "corrupted",
      size: 16,
    },
    steps: [],
  });

  assert.throws(
    () => deserializeMatchHistoryFromJson(malformedPayload),
    /Invalid HBC match history JSON: missing required fields/u,
  );
}

describe("Phase 8: Match History & Visual Replay System (src/engine/replay.ts)", () => {
  describe("Algebraic Coordinate Conversion", () => {
    it(
      "converts 0-indexed coordinates to standard algebraic notation",
      testCoordToAlgebraic,
    );
    it(
      "parses valid algebraic coordinates into 0-indexed coords",
      testAlgebraicToCoord,
    );
    it(
      "throws descriptive error on invalid algebraic coordinates",
      testInvalidAlgebraicThrows,
    );
  });

  describe("HBC-PGN Notation Formatting", () => {
    it(
      "formats standard piece placements with flip count annotations",
      testFormatStandardPlacement,
    );
    it(
      "formats pass actions without coordinate or skills",
      testFormatPassAction,
    );
    it(
      "formats special skills and complex combat events (block, penetrate, bomb, counter, purify, pioneer)",
      testFormatComplexCombatEvents,
    );
  });

  describe("JSON Serialization & Deserialization", () => {
    it(
      "serializes and deserializes MatchHistory preserving Infinity in player hand",
      testJsonSerializationPreservesInfinity,
    );
    it(
      "throws descriptive error when deserializing invalid JSON payload",
      testInvalidJsonPayloadThrows,
    );
    it(
      "rejects malformed nested board/state structures during JSON deserialization",
      testMalformedNestedStateThrows,
    );
  });
});
