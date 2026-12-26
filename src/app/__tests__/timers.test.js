import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialGame } from "../../engine/index.js";
import { createInitialAppState } from "../state.js";
import { createTimerController } from "../timers.js";

function makeBaseState() {
  const initialGame = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  return createInitialAppState(initialGame);
}

async function wait(ms) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function testHoverDoesNotStarveAiTimer() {
  const state = makeBaseState();
  state.gameMode = "AI_VS_AI";
  state.aiSpeed = "FAST";
  state.isAiPlaying = true;

  let aiRuns = 0;
  const timers = createTimerController({
    state,
    isDestroyed: () => false,
    render: () => {},
  });

  const derived = { isCurrentPlayerAi: true };
  const runAi = () => {
    aiRuns += 1;
  };

  timers.syncTimers(derived, runAi);

  // Simulate repeated renders (e.g. mouse hover) during the 250ms window
  await wait(100);
  state.hoveredCoord = { x: 7, y: 7 };
  timers.syncTimers(derived, runAi);
  await wait(100);
  state.hoveredCoord = { x: 8, y: 7 };
  timers.syncTimers(derived, runAi);

  // Total elapsed will exceed 250ms; timer must fire without being reset
  await wait(120);
  timers.clearAll();
  assert.strictEqual(aiRuns, 1);
}

async function testReplayModeFreezesBackgroundAi() {
  const state = makeBaseState();
  state.gameMode = "AI_VS_AI";
  state.aiSpeed = "FAST";
  state.isAiPlaying = true;
  state.isReplayMode = true;

  let aiRuns = 0;
  const timers = createTimerController({
    state,
    isDestroyed: () => false,
    render: () => {},
  });

  timers.syncTimers({ isCurrentPlayerAi: true }, () => {
    aiRuns += 1;
  });

  await wait(320);
  timers.clearAll();
  assert.strictEqual(aiRuns, 0);
}

async function testClearFxTimersCancelsPendingCallbacks() {
  const state = makeBaseState();
  let fxFired = false;
  const timers = createTimerController({
    state,
    isDestroyed: () => false,
    render: () => {},
  });

  timers.scheduleFx(() => {
    fxFired = true;
  }, 50);
  timers.clearFxTimers();

  await wait(90);
  timers.clearAll();
  assert.strictEqual(fxFired, false);
}

describe("App Timer Controller (src/app/timers.js)", () => {
  it(
    "preserves scheduled AI timeout across unrelated renders such as board hover",
    testHoverDoesNotStarveAiTimer,
  );
  it(
    "suspends background AI scheduling while in replay mode",
    testReplayModeFreezesBackgroundAi,
  );
  it(
    "cancels pending transient FX timers on clearFxTimers",
    testClearFxTimersCancelsPendingCallbacks,
  );
});
