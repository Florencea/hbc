import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";

import {
  createInitialGame,
  createInitialState,
  createNeutralPiece,
  dispatch,
  getDistance,
  getLegalMoves,
  getPiece,
  IllegalMoveError,
  isWithinDropZone,
} from "../index.js";

function hasCoord(list, expected) {
  return list.some((item) => item.x === expected.x && item.y === expected.y);
}

function countNeutrals(state, dropZone = null) {
  let count = 0;
  for (let y = 0; y < state.size; y++) {
    for (let x = 0; x < state.size; x++) {
      const isNeutral = state.board[y]?.[x]?.teamId === 0;
      const inZone = !dropZone || isWithinDropZone({ x, y }, dropZone);
      if (isNeutral && inZone) {
        count++;
      }
    }
  }
  return count;
}

function assertDropZonesAndOpeningCapture(state, label) {
  for (const player of state.players) {
    assert.notStrictEqual(player.dropZone, undefined);
    if (player.dropZone) {
      assert.ok(countNeutrals(state, player.dropZone) >= 1);
    }
  }

  const legalMoves = getLegalMoves(state, state.activePlayerId);
  assert.ok(legalMoves.length > 0);
  const firstMove = legalMoves[0];
  if (!firstMove) {
    throw new Error(`No ${label} legal moves found`);
  }

  const res = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: state.activePlayerId,
    coord: firstMove,
    skillType: "NONE",
  });
  const flip = res.events.find((e) => e.type === "FLIP_BATCH");
  assert.notStrictEqual(flip, undefined);
  assert.ok(flip?.fromTeamIds.includes(0));
}

function testNeutralPiecesCapturedByAnyTeam() {
  const board = createEmptyBoard(16);
  // Team 1 test: Friendly at (2, 2), Neutral at (3, 2) & (4, 2)
  setCell(board, 2, 2, makePiece(1, 1, "NONE"));
  setCell(board, 2, 3, createNeutralPiece());
  setCell(board, 2, 4, createNeutralPiece());

  // Team 2 test: Friendly at (8, 8), Neutral at (8, 9)
  setCell(board, 8, 8, makePiece(2, 2, "NONE"));
  setCell(board, 9, 8, createNeutralPiece());

  const state = makeTestState(board, 1);

  // Player 1 plays at (5, 2), sandwiching neutral pieces (3, 2) and (4, 2)
  const res1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 5, y: 2 },
    skillType: "NONE",
  });

  assert.strictEqual(res1.nextState.board[2]?.[3]?.teamId, 1);
  assert.strictEqual(res1.nextState.board[2]?.[3]?.playerId, 1);
  assert.strictEqual(res1.nextState.board[2]?.[4]?.teamId, 1);
  assert.strictEqual(res1.nextState.board[2]?.[4]?.playerId, 1);

  const flipEvent1 = res1.events.find((e) => e.type === "FLIP_BATCH");
  assert.notStrictEqual(flipEvent1, undefined);
  assert.strictEqual(flipEvent1?.toTeamId, 1);
  assert.ok(flipEvent1?.fromTeamIds.includes(0));
  assert.ok(
    hasCoord(flipEvent1?.coords ?? [], { x: 3, y: 2 }) &&
      hasCoord(flipEvent1?.coords ?? [], { x: 4, y: 2 }),
  );

  // Player 2 plays at (8, 10), sandwiching (8, 9) against (8, 8)
  const res2 = dispatch(res1.nextState, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 8, y: 10 },
    skillType: "NONE",
  });

  assert.strictEqual(res2.nextState.board[9]?.[8]?.teamId, 2);
  assert.strictEqual(res2.nextState.board[9]?.[8]?.playerId, 2);
}

function testDropPhaseRestrictsOutOfBoundMoves() {
  const board = createEmptyBoard(16);
  // Player 1 anchor at (7, 7)
  setCell(board, 7, 7, makePiece(1, 1, "NONE"));
  setCell(board, 7, 6, createNeutralPiece());
  // Far away pieces that would constitute a legal capture outside drop phase
  setCell(board, 1, 1, makePiece(1, 1, "NONE"));
  setCell(board, 1, 2, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  state.isDropPhase = true;
  state.dropTurnsRemaining = 4;
  const player1 = state.players[0];
  if (player1) {
    player1.dropZone = { center: { x: 7, y: 7 }, radius: 2 };
  }

  const p1DropZone = player1?.dropZone;
  assert.notStrictEqual(p1DropZone, undefined);
  assert.ok(
    getDistance({ x: 3, y: 1 }, p1DropZone?.center ?? { x: 0, y: 0 }) >
      (p1DropZone?.radius ?? 0),
  );

  const outOfBoundsAction = {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 3, y: 1 },
    skillType: "NONE",
  };
  assert.throws(() => dispatch(state, outOfBoundsAction), IllegalMoveError);
  assert.throws(
    () => dispatch(state, outOfBoundsAction),
    /Placement outside assigned drop zone during Drop Phase/u,
  );

  const legalMoves = getLegalMoves(state, 1);
  assert.ok(!hasCoord(legalMoves, { x: 3, y: 1 }));
  // Captures (6, 7) against (7, 7)
  assert.ok(hasCoord(legalMoves, { x: 5, y: 7 }));
}

function testDropPhaseAllowsInBoundMoves() {
  const state = createInitialState(16, undefined, "CROSSROADS");
  assert.strictEqual(state.isDropPhase, true);
  assert.strictEqual(state.dropTurnsRemaining, 4);

  const p1 = state.players[0];
  assert.notStrictEqual(p1, undefined);
  if (!p1?.dropZone) {
    throw new Error("Drop zone not defined");
  }

  // In CROSSROADS, (7, 5) flanks neutral (7, 6) against friendly anchor (7, 7)
  const coord = { x: 7, y: 5 };
  assert.strictEqual(isWithinDropZone(coord, p1.dropZone), true);

  const { nextState, events } = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: p1.id,
    coord,
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[5]?.[7]?.teamId, p1.teamId);
  assert.strictEqual(nextState.board[6]?.[7]?.teamId, p1.teamId);
  assert.strictEqual(nextState.dropTurnsRemaining, 3);
  assert.strictEqual(nextState.isDropPhase, true);

  const flip = events.find((e) => e.type === "FLIP_BATCH");
  assert.notStrictEqual(flip, undefined);
  assert.ok(hasCoord(flip?.coords ?? [], { x: 7, y: 6 }));
}

function testDropPhaseEndsAfterTurnsExhausted() {
  const state = createInitialState(16);
  assert.strictEqual(state.isDropPhase, true);
  assert.strictEqual(state.dropTurnsRemaining, 4);

  const turn1 = dispatch(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 8, y: 6 },
    skillType: "NONE",
  });
  assert.strictEqual(turn1.nextState.dropTurnsRemaining, 3);
  assert.strictEqual(turn1.nextState.isDropPhase, true);

  const turn2 = dispatch(turn1.nextState, { type: "PASS_TURN", playerId: 2 });
  assert.strictEqual(turn2.nextState.dropTurnsRemaining, 2);
  assert.strictEqual(turn2.nextState.isDropPhase, true);

  const turn3 = dispatch(turn2.nextState, { type: "PASS_TURN", playerId: 1 });
  assert.strictEqual(turn3.nextState.dropTurnsRemaining, 1);
  assert.strictEqual(turn3.nextState.isDropPhase, true);

  const turn4 = dispatch(turn3.nextState, { type: "PASS_TURN", playerId: 2 });
  assert.strictEqual(turn4.nextState.dropTurnsRemaining, 0);
  assert.strictEqual(turn4.nextState.isDropPhase, false);

  const dropEnded = turn4.events.find((e) => e.type === "DROP_PHASE_ENDED");
  assert.notStrictEqual(dropEnded, undefined);

  // Turn 5: Player 1 can now legally place outside their initial drop zone
  setCell(turn4.nextState.board, 1, 1, makePiece(1, 1, "NONE"));
  setCell(turn4.nextState.board, 1, 2, makePiece(2, 2, "NONE"));

  const turn5 = dispatch(turn4.nextState, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 3, y: 1 },
    skillType: "NONE",
  });

  assert.strictEqual(turn5.nextState.board[1]?.[3]?.teamId, 1);
  assert.strictEqual(turn5.nextState.board[1]?.[2]?.teamId, 1);
}

function testArchipelagoAndTrenchesPresets() {
  // 1. ARCHIPELAGO preset
  const archState = createInitialState({
    mapPreset: "ARCHIPELAGO",
    boardSize: 16,
  });
  assert.strictEqual(archState.mapPreset, "ARCHIPELAGO");
  // 4 islands of 2x2 = 16 neutral pieces
  assert.strictEqual(countNeutrals(archState), 16);
  assertDropZonesAndOpeningCapture(archState, "archipelago");

  // 2. TRENCHES preset
  const trenchState = createInitialState({
    mapPreset: "TRENCHES",
    boardSize: 16,
  });
  assert.strictEqual(trenchState.mapPreset, "TRENCHES");

  // Neutral pieces form intersecting paths along row 8 and col 8
  const mid = 8;
  assert.strictEqual(getPiece(trenchState.board, 4, mid)?.teamId, 0);
  assert.strictEqual(getPiece(trenchState.board, mid, 4)?.teamId, 0);
  assertDropZonesAndOpeningCapture(trenchState, "trenches");
}

function testCreateInitialGameDropPhaseEvent() {
  const { state, events } = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  assert.strictEqual(state.mapPreset, "CROSSROADS");
  assert.strictEqual(state.isDropPhase, true);

  const startEvent = events.find((e) => e.type === "DROP_PHASE_STARTED");
  assert.notStrictEqual(startEvent, undefined);
  assert.strictEqual(startEvent?.mapPreset, "CROSSROADS");
  assert.strictEqual(startEvent?.players.length, 2);
  assert.strictEqual(startEvent?.players[0]?.dropZone.radius, 3);
}

describe("Map Templates, Neutral Anchors & Drop Phase (map.test.ts)", () => {
  it(
    "neutral_pieces_captured_by_any_team: Team 1 and Team 2 can sandwich neutral pieces and convert them",
    testNeutralPiecesCapturedByAnyTeam,
  );
  it(
    "drop_phase_restricts_out_of_bound_moves: Placing outside assigned drop zone throws IllegalMoveError",
    testDropPhaseRestrictsOutOfBoundMoves,
  );
  it(
    "drop_phase_allows_in_bound_moves: Placing within drop zone succeeds and captures neutral anchors",
    testDropPhaseAllowsInBoundMoves,
  );
  it(
    "drop_phase_ends_after_turns_exhausted: isDropPhase switches to false and allows full-board placement",
    testDropPhaseEndsAfterTurnsExhausted,
  );
  it(
    "archipelago_and_trenches_presets: Verify correct board generation for ARCHIPELAGO and TRENCHES presets",
    testArchipelagoAndTrenchesPresets,
  );
  it(
    "createInitialGame: initializes game with DROP_PHASE_STARTED event and player drop zones",
    testCreateInitialGameDropPhaseEvent,
  );
});
