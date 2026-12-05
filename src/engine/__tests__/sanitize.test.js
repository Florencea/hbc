import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAvailableMoves } from "../raycast.js";
import { sanitizeForViewer } from "../sanitize.js";

import { createEmptyBoard, makePiece, setCell } from "./helpers.js";

function makePlayer(id, teamId, name, skillStock = 0) {
  return {
    id,
    teamId,
    name,
    hand: {
      NONE: Infinity,
      WALL: skillStock,
      PIERCE: skillStock,
      BOMB: skillStock,
      PURIFY: skillStock,
      COUNTER: skillStock,
    },
    charge: {
      NONE: 0,
      WALL: 0,
      PIERCE: 0,
      BOMB: 0,
      PURIFY: 0,
      COUNTER: 0,
    },
    isForcedSpecial: false,
  };
}

function makeFogState(board, players) {
  return {
    board,
    size: 16,
    currentTurn: 1,
    activePlayerId: 1,
    players,
    isGameOver: false,
    winnerTeamId: null,
    mapPreset: "CROSSROADS",
    isDropPhase: false,
    dropTurnsRemaining: 0,
  };
}

function buildSharedFogState() {
  const board = createEmptyBoard(16);
  // (2, 2) is Team 1 BOMB (unrevealed)
  setCell(board, 2, 2, makePiece(1, 1, "BOMB", false));
  // (3, 3) is Team 2 COUNTER (unrevealed)
  setCell(board, 3, 3, makePiece(2, 2, "COUNTER", false));
  // (4, 4) is Team 2 WALL (revealed)
  setCell(board, 4, 4, makePiece(2, 2, "WALL", true));

  return makeFogState(board, [
    makePlayer(1, 1, "Player 1"),
    makePlayer(2, 2, "Player 2"),
    makePlayer(3, 1, "Player 3 (Teammate of P1)"),
  ]);
}

function testHidesUnrevealedEnemySkills() {
  const state = buildSharedFogState();
  // Viewed by Player 1 (Team 1)
  const sanitized = sanitizeForViewer(state, 1);

  // Opponent piece at (3, 3) must be masked to NONE
  const enemyPiece = sanitized.board[3]?.[3];
  assert.strictEqual(enemyPiece?.skillType, "NONE");
  assert.strictEqual(enemyPiece?.teamId, 2);

  // Opponent revealed piece at (4, 4) remains WALL
  const revealedEnemyPiece = sanitized.board[4]?.[4];
  assert.strictEqual(revealedEnemyPiece?.skillType, "WALL");
}

function testRevealsSkillsToAllies() {
  const state = buildSharedFogState();
  // Viewed by Player 3 (Team 1, ally of P1)
  const sanitized = sanitizeForViewer(state, 3);

  // Friendly piece at (2, 2) shows true BOMB skill
  const allyPiece = sanitized.board[2]?.[2];
  assert.strictEqual(allyPiece?.skillType, "BOMB");
}

function testPreventsSonarProbe() {
  const freshBoard = createEmptyBoard(16);
  // Unrevealed enemy WALL at (5, 5), friendly piece at (5, 6)
  setCell(freshBoard, 5, 5, makePiece(2, 2, "WALL", false));
  setCell(freshBoard, 5, 6, makePiece(1, 1, "NONE"));

  const testState = makeFogState(freshBoard, [
    makePlayer(1, 1, "Player 1", 1),
    makePlayer(2, 2, "Player 2", 0),
  ]);

  const sanitized = sanitizeForViewer(testState, 1);

  const movesNone = getAvailableMoves(sanitized, 1, "NONE");
  const movesPierce = getAvailableMoves(sanitized, 1, "PIERCE");

  // Under sanitized state, (4, 5) captures through (5, 5) for BOTH NONE and PIERCE
  assert.deepStrictEqual(movesNone.standardMoves, movesPierce.standardMoves);
  assert.strictEqual(
    movesNone.standardMoves.some((c) => c.x === 4 && c.y === 5),
    true,
  );
}

describe("sanitizeForViewer (Fog of War)", () => {
  it(
    "hides unrevealed enemy skill types from opponent perspective",
    testHidesUnrevealedEnemySkills,
  );
  it(
    "reveals unrevealed skill types to allies/teammates",
    testRevealsSkillsToAllies,
  );
  it(
    "prevents sonar probe: getAvailableMoves on sanitized state yields identical moves for NONE and PIERCE against unrevealed pieces",
    testPreventsSonarProbe,
  );
});
