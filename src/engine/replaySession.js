import { createInitialGame, dispatch } from "./pipeline.js";
import { sanitizeForViewer } from "./sanitize.js";
import { formatActionNotation } from "./replayNotation.js";

/**
 * Deep clones a GameState object while correctly preserving `Infinity` hand values.
 */
function cloneGameState(state) {
  return structuredClone(state);
}

function createInitialHistory(initialState, matchId, idPrefix = "match") {
  return {
    metadata: {
      id: matchId ?? `${idPrefix}-${Date.now().toString()}`,
      date: new Date().toISOString(),
      mapPreset: initialState.mapPreset,
      boardSize: initialState.size,
      players: initialState.players.map((p) => ({
        id: p.id,
        teamId: p.teamId,
        name: p.name,
      })),
      winnerTeamId: initialState.winnerTeamId,
      totalTurns: 0,
      isGameOver: initialState.isGameOver,
    },
    initialState: cloneGameState(initialState),
    steps: [],
  };
}

function createStepRecord(stepIndex, action, nextState, events) {
  return {
    stepIndex,
    turnNumber: nextState.currentTurn,
    playerId: action.playerId,
    action,
    events,
    notation: formatActionNotation(action, events, stepIndex + 1),
    stateSnapshot: cloneGameState(nextState),
  };
}

/**
 * Deterministically replays a sequence of actions from the initial game state,
 * constructing a complete MatchHistory with state snapshots and generated events.
 */
export function replayMatchActions(mapPreset, boardSize, actions) {
  const initial = createInitialGame({ mapPreset, boardSize });
  let currentState = initial.state;
  const history = createInitialHistory(initial.state, undefined, "replay");

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    if (!action) continue;

    const { nextState, events } = dispatch(currentState, action);
    history.steps.push(createStepRecord(i, action, nextState, events));
    currentState = nextState;
  }

  history.metadata.totalTurns = history.steps.length;
  history.metadata.isGameOver = currentState.isGameOver;
  history.metadata.winnerTeamId = currentState.winnerTeamId;

  return { history, finalState: currentState };
}

function resolveStepAt(history, index) {
  if (index < 0 || index >= history.steps.length) {
    return null;
  }
  return history.steps[index] ?? null;
}

function resolveStateAt(history, index) {
  if (index < 0 || history.steps.length === 0) {
    return history.initialState;
  }
  const step = history.steps[index];
  return step ? step.stateSnapshot : history.initialState;
}

function resolveStepResult(history, index) {
  if (index === -1) {
    return { state: history.initialState, step: null };
  }
  const step = history.steps[index];
  return {
    state: step ? step.stateSnapshot : history.initialState,
    step: step ?? null,
  };
}

function resolveStepSnapshot(history, index) {
  if (index === -1) {
    return { state: history.initialState, step: null };
  }
  const step = history.steps[index];
  return step ? { state: step.stateSnapshot, step } : null;
}

function resolveMaskedState(state, viewerPlayerId) {
  if (viewerPlayerId === undefined || viewerPlayerId === null) {
    return state;
  }
  return sanitizeForViewer(state, viewerPlayerId);
}

/**
 * Creates a ReplaySession controller for stepping through recorded matches.
 */
export function createReplaySession(history, initialIndex) {
  const totalSteps = history.steps.length;
  let currentIndex =
    initialIndex === undefined
      ? totalSteps - 1
      : Math.max(-1, Math.min(totalSteps - 1, initialIndex));

  return {
    getHistory: () => history,
    getCurrentIndex: () => currentIndex,
    getTotalSteps: () => totalSteps,
    getCurrentStep: () => resolveStepAt(history, currentIndex),
    getCurrentState: () => resolveStateAt(history, currentIndex),
    getCurrentMaskedState(viewerPlayerId) {
      return resolveMaskedState(this.getCurrentState(), viewerPlayerId);
    },
    canStepForward: () => currentIndex < totalSteps - 1,
    canStepBackward: () => currentIndex > -1,
    stepForward() {
      if (currentIndex >= totalSteps - 1) return null;
      currentIndex += 1;
      return resolveStepSnapshot(history, currentIndex);
    },
    stepBackward() {
      if (currentIndex <= -1) return null;
      currentIndex -= 1;
      return resolveStepSnapshot(history, currentIndex);
    },
    jumpToStep(index) {
      currentIndex = Math.max(-1, Math.min(totalSteps - 1, index));
      return resolveStepResult(history, currentIndex);
    },
    jumpToStart() {
      currentIndex = -1;
      return history.initialState;
    },
    jumpToEnd() {
      currentIndex = totalSteps - 1;
      return this.getCurrentState();
    },
  };
}

/**
 * Creates a MatchTracker instance for recording live moves as they occur.
 */
export function createMatchTracker(initialState, matchId) {
  let history = createInitialHistory(initialState, matchId);

  return {
    recordStep(action, nextState, events) {
      const stepRecord = createStepRecord(
        history.steps.length,
        action,
        nextState,
        events,
      );
      history.steps.push(stepRecord);
      history.metadata.totalTurns = history.steps.length;
      history.metadata.isGameOver = nextState.isGameOver;
      history.metadata.winnerTeamId = nextState.winnerTeamId;
      return stepRecord;
    },
    getHistory: () => history,
    reset(newInitialState, newMatchId) {
      history = createInitialHistory(newInitialState, newMatchId);
    },
  };
}
