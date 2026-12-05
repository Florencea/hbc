import { playEvents } from "../fx/choreography.js";
import { createId, getNextSelectedSkill } from "./state.js";

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function placePieceOnBoard(board, pos, piece) {
  return board.map((row, rY) =>
    row.map((cell, rX) => (rX === pos.x && rY === pos.y ? { ...piece } : cell)),
  );
}

function revealPieceOnBoard(board, pos, skillType) {
  return board.map((row, rY) =>
    row.map((cell, rX) =>
      rX === pos.x && rY === pos.y && cell
        ? { ...cell, skillType, isRevealed: true }
        : cell,
    ),
  );
}

function flipPieceOnBoard(board, pos, toTeamId) {
  return board.map((row, rY) =>
    row.map((cell, rX) =>
      rX === pos.x && rY === pos.y && cell
        ? {
            ...cell,
            teamId: toTeamId,
            skillType: cell.skillType === "BOMB" ? cell.skillType : "NONE",
            duration: undefined,
            isRevealed: true,
          }
        : cell,
    ),
  );
}

function applyAreaCapture(board, coordSet, teamId) {
  return board.map((row, rY) =>
    row.map((cell, rX) => {
      if (!coordSet.has(`${rX},${rY}`) || !cell) {
        return cell;
      }
      if (cell.skillType === "PIERCE") {
        return { ...cell, isRevealed: true };
      }
      return {
        ...cell,
        teamId,
        skillType: cell.skillType === "BOMB" ? cell.skillType : "NONE",
        duration: undefined,
        isRevealed: true,
      };
    }),
  );
}

function applyPurifyOnBoard(board, affectedSet, teamId) {
  return board.map((row, rY) =>
    row.map((cell, rX) => {
      if (!affectedSet.has(`${rX},${rY}`) || !cell) {
        return cell;
      }
      const nextSkill =
        cell.skillType === "BOMB" || cell.skillType === "COUNTER"
          ? "NONE"
          : cell.skillType;
      return { ...cell, teamId, skillType: nextSkill, isRevealed: true };
    }),
  );
}

function findClosestAlly(board, pos, teamId) {
  let closest = null;
  let minDistance = Infinity;
  for (let y = 0; y < board.length; y++) {
    const row = board[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x++) {
      if (x === pos.x && y === pos.y) continue;
      const p = row[x];
      if (p?.teamId === teamId) {
        const d = Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y));
        if (d < minDistance) {
          minDistance = d;
          closest = { x, y };
        }
      }
    }
  }
  return closest;
}

function pushTimedFx(ctx, key, entry, durationMs) {
  const id = createId();
  ctx.state[key] = [...ctx.state[key], { id, ...entry }];
  ctx.render();
  ctx.scheduleFx(() => {
    ctx.state[key] = ctx.state[key].filter((item) => item.id !== id);
    ctx.render();
  }, durationMs);
}

function createPlacementHandlers(ctx) {
  const triggerPop = (pos) => {
    ctx.state.poppingCoord = pos;
    ctx.render();
    ctx.scheduleFx(() => {
      ctx.state.poppingCoord = null;
      ctx.render();
    }, 180);
  };

  return {
    onPiecePlaced: (pos, piece) => {
      ctx.updateBoard((board) => placePieceOnBoard(board, pos, piece));
      triggerPop(pos);
    },
    onPioneerPlaced: (pos, piece) => {
      const next = ctx.updateBoard((board) =>
        placePieceOnBoard(board, pos, piece),
      );
      triggerPop(pos);
      const closest = findClosestAlly(next, pos, piece.teamId);
      if (closest) {
        pushTimedFx(ctx, "pioneerBridges", { from: pos, to: closest }, 800);
      }
    },
    onPieceRevealed: (pos, skillType) => {
      ctx.updateBoard((board) => revealPieceOnBoard(board, pos, skillType));
    },
    onPieceFlip: (pos, toTeamId) => {
      ctx.updateBoard((board) => flipPieceOnBoard(board, pos, toTeamId));
      const key = `${pos.x},${pos.y}`;
      ctx.state.flippingCoords = new Set([...ctx.state.flippingCoords, key]);
      ctx.render();
      ctx.scheduleFx(() => {
        const nextSet = new Set(ctx.state.flippingCoords);
        nextSet.delete(key);
        ctx.state.flippingCoords = nextSet;
        ctx.render();
      }, 350);
    },
  };
}

function createCombatHandlers(ctx) {
  return {
    onRaycastBlocked: (wallCoord) => {
      pushTimedFx(ctx, "shieldRipples", { coord: wallCoord }, 600);
    },
    onPierceTriggered: (pos) => {
      pushTimedFx(ctx, "pierceStrikes", { coord: pos }, 600);
    },
    onCounterTriggered: (center, reversedCoords, defenderTeamId) => {
      const reversedSet = new Set([
        ...reversedCoords.map((c) => `${c.x},${c.y}`),
        `${center.x},${center.y}`,
      ]);
      ctx.updateBoard((board) =>
        applyAreaCapture(board, reversedSet, defenderTeamId),
      );
      pushTimedFx(ctx, "abyssVortices", { center, reversedCoords }, 750);
    },
    onBombTriggered: (center, blastCoords, teamId) => {
      const blastSet = new Set(blastCoords.map((c) => `${c.x},${c.y}`));
      ctx.updateBoard((board) => applyAreaCapture(board, blastSet, teamId));
      pushTimedFx(ctx, "blastWaves", { center }, 700);
    },
    onPurifyPulse: (center, affectedCoords, teamId) => {
      const affectedSet = new Set(affectedCoords.map((c) => `${c.x},${c.y}`));
      ctx.updateBoard((board) =>
        applyPurifyOnBoard(board, affectedSet, teamId),
      );
      pushTimedFx(ctx, "auraPulses", { center }, 750);
    },
  };
}

function createOverlayHandlers(ctx) {
  return {
    onAddFloatingText: (text, pos, variant) => {
      pushTimedFx(ctx, "floatingTexts", { text, coord: pos, variant }, 1250);
    },
    onTriggerScreenShake: (durationMs = 350) => {
      ctx.state.isScreenShaking = true;
      ctx.render();
      ctx.scheduleFx(() => {
        ctx.state.isScreenShaking = false;
        ctx.render();
      }, durationMs);
    },
    onTriggerScreenFlash: (color, durationMs = 350) => {
      ctx.state.screenFlash = color;
      ctx.render();
      ctx.scheduleFx(() => {
        ctx.state.screenFlash = null;
        ctx.render();
      }, durationMs);
    },
    onGameOver: () => {
      ctx.state.showGameOverModal = true;
      ctx.render();
    },
  };
}

function finalizeTurnState(state, nextState, events) {
  state.gameState = nextState;
  state.eventLogs = [...events, ...state.eventLogs];
  const nextIsHuman =
    state.gameMode === "PVP" ||
    (state.gameMode === "PVE" && nextState.activePlayerId === 1);
  state.selectedSkill = getNextSelectedSkill(
    nextState,
    state.selectedSkill,
    nextIsHuman,
  );
  if (nextState.isGameOver) {
    state.showGameOverModal = true;
  }
}

async function runEventChoreography(ctx, nextState, events, action) {
  const { state, matchTracker, computeDerived, render, isDestroyed } = ctx;
  matchTracker.recordStep(action, nextState, events);
  state.recordedTurns = matchTracker.getHistory().steps.length;

  const { isHumanTurn } = computeDerived();
  if (events.length === 0) {
    state.gameState = nextState;
    state.selectedSkill = getNextSelectedSkill(
      nextState,
      state.selectedSkill,
      isHumanTurn,
    );
    if (nextState.isGameOver) {
      state.showGameOverModal = true;
    }
    render();
    return;
  }

  state.isAnimating = true;
  state.intermediateBoard = cloneBoard(state.gameState.board);
  render();

  try {
    await playEvents(events, {
      ...createPlacementHandlers(ctx),
      ...createCombatHandlers(ctx),
      ...createOverlayHandlers(ctx),
    });

    if (isDestroyed()) return;
    finalizeTurnState(state, nextState, events);
  } finally {
    state.isAnimating = false;
    state.intermediateBoard = null;
    if (!isDestroyed()) render();
  }
}

export function createChoreographyRunner(deps) {
  const updateBoard = (updater) => {
    const base = deps.state.intermediateBoard ?? deps.state.gameState.board;
    const next = updater(base);
    deps.state.intermediateBoard = next;
    deps.render();
    return next;
  };

  const ctx = { ...deps, updateBoard };

  return (nextState, events, action) =>
    runEventChoreography(ctx, nextState, events, action);
}
