import {
  buildAppShell,
  createArenaViews,
  updateArenaViews,
} from "./app/arenaViews.js";
import { createChoreographyRunner } from "./app/choreographyController.js";
import { createChromeViews, updateChromeViews } from "./app/chromeViews.js";
import { createDerivedSelector } from "./app/derivedState.js";
import { createMatchController } from "./app/matchController.js";
import { createInitialAppState } from "./app/state.js";
import { createTimerController } from "./app/timers.js";
import { createInitialGame, createMatchTracker } from "./engine/index.js";

function createAppControllers(runtime, isDestroyed, render) {
  const { state, matchTracker, computeDerived } = runtime;
  const timers = createTimerController({ state, isDestroyed, render });
  const executeEventChoreography = createChoreographyRunner({
    state,
    matchTracker,
    computeDerived,
    render,
    scheduleFx: timers.scheduleFx,
    isDestroyed,
  });
  const match = createMatchController({
    state,
    matchTracker,
    computeDerived,
    executeEventChoreography,
    clearFxTimers: timers.clearFxTimers,
    showToast: timers.showToast,
    render,
  });

  return { timers, match };
}

function createAppRuntime() {
  const initialGame = createInitialGame({
    mapPreset: "CROSSROADS",
    boardSize: 16,
  });
  const matchTracker = createMatchTracker(initialGame.state);
  const state = createInitialAppState(initialGame);
  const selectDerived = createDerivedSelector();

  return {
    matchTracker,
    state,
    computeDerived: () => selectDerived(state),
  };
}

function createAppViews({ state, match, timers, render, signal }) {
  const chromeViews = createChromeViews(
    {
      state,
      match,
      showToast: timers.showToast,
      dismissToast: timers.dismissToast,
      render,
    },
    signal,
  );
  const arenaViews = createArenaViews({ state, match, render }, signal);
  return { chromeViews, arenaViews };
}

export function mountApp(rootElement) {
  const controller = new AbortController();
  const runtime = createAppRuntime();
  let destroyed = false;

  const { timers, match } = createAppControllers(
    runtime,
    () => destroyed,
    render,
  );
  const { chromeViews, arenaViews } = createAppViews({
    state: runtime.state,
    match,
    timers,
    render,
    signal: controller.signal,
  });

  rootElement.replaceChildren(buildAppShell(chromeViews, arenaViews));

  function render() {
    if (destroyed) return;
    const derived = runtime.computeDerived();
    updateChromeViews(
      chromeViews,
      runtime.state,
      derived,
      runtime.matchTracker,
    );
    updateArenaViews(arenaViews, runtime.state, derived);
    timers.syncTimers(derived, match.runAiTurnNow);
  }

  render();

  return {
    destroy() {
      destroyed = true;
      controller.abort();
      timers.clearAll();
      rootElement.replaceChildren();
    },
  };
}
