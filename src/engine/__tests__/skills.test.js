import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEmptyBoard,
  makePiece,
  makeTestState,
  setCell,
} from "./helpers.js";
import { resolveAction } from "../pipeline.js";

function testWallBlocksRaycastAndReveals() {
  const board = createEmptyBoard(16);
  // Downward ray: valid capture (2, 3) [Team 2] against (2, 4) [Team 1]
  setCell(board, 3, 2, makePiece(2, 2, "NONE"));
  setCell(board, 4, 2, makePiece(1, 1, "NONE"));
  // Rightward ray: hidden enemy WALL at (4, 2), Team 2 piece at (3, 2)
  setCell(board, 2, 4, makePiece(2, 2, "WALL", false));
  setCell(board, 2, 3, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  const wallPiece = nextState.board[2]?.[4];
  assert.strictEqual(wallPiece?.isRevealed, true);
  assert.strictEqual(wallPiece?.skillType, "WALL");
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 2);
  assert.strictEqual(nextState.board[3]?.[2]?.teamId, 1);

  assert.notStrictEqual(
    events.find((e) => e.type === "RAYCAST_BLOCKED"),
    undefined,
  );
  assert.notStrictEqual(
    events.find((e) => e.type === "PIECE_REVEALED" && e.skillType === "WALL"),
    undefined,
  );
}

function testPierceIgnoresWall() {
  const board = createEmptyBoard(16);
  // (3, 2) is Team 2 WALL (hidden); (4, 2) is Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "WALL", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  assert.strictEqual(nextState.board[2]?.[2]?.isRevealed, true);
  assert.strictEqual(nextState.board[2]?.[2]?.skillType, "PIERCE");
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 1);
  assert.strictEqual(nextState.board[2]?.[3]?.skillType, "NONE");

  const revealedEvent = events.find(
    (e) => e.type === "PIECE_REVEALED" && e.skillType === "PIERCE",
  );
  assert.notStrictEqual(revealedEvent, undefined);
}

function testPierceImmuneToCounter() {
  const board = createEmptyBoard(16);
  // (3, 2) is Team 2 COUNTER (hidden); (4, 2) is Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "PIERCE",
  });

  assert.strictEqual(
    events.find((e) => e.type === "COUNTER_TRIGGERED"),
    undefined,
  );
  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 1);
  assert.strictEqual(nextState.board[2]?.[2]?.skillType, "PIERCE");
  assert.strictEqual(nextState.board[2]?.[2]?.isRevealed, true);
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 1);
  assert.strictEqual(nextState.board[2]?.[3]?.skillType, "NONE");
}

function testCounterHijacksFlipLine() {
  const board = createEmptyBoard(16);
  // (3, 2) Team 2 NONE; (4, 2) Team 2 COUNTER (hidden); (5, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "NONE"));
  setCell(board, 2, 4, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 5, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[4]?.teamId, 2);
  assert.strictEqual(nextState.board[2]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[2]?.[4]?.isRevealed, true);

  const counterEvent = events.find((e) => e.type === "COUNTER_TRIGGERED");
  assert.notStrictEqual(counterEvent, undefined);
  assert.strictEqual(counterEvent?.defenderTeamId, 2);
}

function testCounterTriggersBombChain() {
  const board = createEmptyBoard(16);
  // (3, 2) Team 2 COUNTER (hidden); (4, 2) Team 1 NONE
  setCell(board, 2, 3, makePiece(2, 2, "COUNTER", false));
  setCell(board, 2, 4, makePiece(1, 1, "NONE"));
  // Adjacent unexploded BOMB belonging to Team 1 at (3, 3) and surrounding (3, 4)
  setCell(board, 3, 3, makePiece(1, 1, "BOMB", false));
  setCell(board, 4, 3, makePiece(1, 1, "NONE"));

  const state = makeTestState(board, 1);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 1,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  assert.notStrictEqual(
    events.find((e) => e.type === "COUNTER_TRIGGERED"),
    undefined,
  );
  assert.notStrictEqual(
    events.find((e) => e.type === "BOMB_TRIGGERED"),
    undefined,
  );

  assert.strictEqual(nextState.board[3]?.[3]?.skillType, "NONE");
  assert.strictEqual(nextState.board[3]?.[3]?.isRevealed, true);
  assert.strictEqual(nextState.board[3]?.[3]?.teamId, 2);
  assert.strictEqual(nextState.board[4]?.[3]?.teamId, 2);
}

function testBombChainsBomb() {
  const board = createEmptyBoard(16);
  // (3, 2) is Team 1 BOMB (hidden); (4, 2) is Team 2 NONE
  setCell(board, 2, 3, makePiece(1, 1, "BOMB", false));
  setCell(board, 2, 4, makePiece(2, 2, "NONE"));
  // BOMB 2 at (4, 3) [Team 1 BOMB] and target at (5, 4) [Team 2 NONE]
  setCell(board, 3, 4, makePiece(1, 1, "BOMB", false));
  setCell(board, 4, 5, makePiece(2, 2, "NONE"));

  const state = makeTestState(board, 2);
  const { nextState, events } = resolveAction(state, {
    type: "PLACE_PIECE",
    playerId: 2,
    coord: { x: 2, y: 2 },
    skillType: "NONE",
  });

  const bombEvents = events.filter((e) => e.type === "BOMB_TRIGGERED");
  assert.strictEqual(bombEvents.length, 2);
  assert.deepStrictEqual(bombEvents[0]?.coord, { x: 3, y: 2 });
  assert.strictEqual(bombEvents[0]?.teamId, 1);
  assert.deepStrictEqual(bombEvents[1]?.coord, { x: 4, y: 3 });
  assert.strictEqual(bombEvents[1]?.teamId, 1);

  assert.strictEqual(nextState.board[2]?.[3]?.skillType, "NONE");
  assert.strictEqual(nextState.board[2]?.[3]?.teamId, 1);
  assert.strictEqual(nextState.board[3]?.[4]?.skillType, "NONE");
  assert.strictEqual(nextState.board[3]?.[4]?.teamId, 1);
  assert.strictEqual(nextState.board[2]?.[2]?.teamId, 1);
  assert.strictEqual(nextState.board[4]?.[5]?.teamId, 1);
}

describe("Skill Engine Specification Suite (skills.test.ts)", () => {
  it(
    "wall_blocks_raycast_and_reveals: A hidden WALL stops non-pierce flip line; wall becomes isRevealed = true",
    testWallBlocksRaycastAndReveals,
  );
  it(
    "pierce_ignores_wall: PIERCE piece flips through a WALL, flips the wall, and PIERCE becomes revealed",
    testPierceIgnoresWall,
  );
  it(
    "pierce_immune_to_counter: PIERCE flips a hidden COUNTER without triggering backlash",
    testPierceImmuneToCounter,
  );
  it(
    "counter_hijacks_flip_line: Normal piece flipping a COUNTER causes the entire line to turn into the defender's faction",
    testCounterHijacksFlipLine,
  );
  it(
    "counter_triggers_bomb_chain: COUNTER backlash engulfs an adjacent BOMB -> triggers 3x3 explosion",
    testCounterTriggersBombChain,
  );
  it(
    "bomb_chains_bomb: BOMB 3x3 blast hits second BOMB -> triggers second 3x3 blast sequentially",
    testBombChainsBomb,
  );
});
