function getReplayIntervalMs(speed) {
  if (speed === "0.5x") return 1200;
  if (speed === "1x") return 600;
  return 300;
}

function scheduleFxTimer(ctx, fn, ms) {
  const id = setTimeout(() => {
    ctx.fxTimers.delete(id);
    if (!ctx.isDestroyed()) fn();
  }, ms);
  ctx.fxTimers.add(id);
  return id;
}

function triggerToast(ctx, message, type = "error") {
  ctx.state.toastSeq += 1;
  ctx.state.toast = { key: ctx.state.toastSeq, message, type };
  if (ctx.toastTimer !== null) clearTimeout(ctx.toastTimer);
  ctx.toastTimer = setTimeout(() => {
    ctx.toastTimer = null;
    if (ctx.isDestroyed()) return;
    ctx.state.toast = null;
    ctx.render();
  }, 4000);
  ctx.render();
}

function clearToast(ctx) {
  if (ctx.toastTimer !== null) {
    clearTimeout(ctx.toastTimer);
    ctx.toastTimer = null;
  }
  ctx.state.toast = null;
  ctx.render();
}

function clearFxTimers(ctx) {
  for (const id of ctx.fxTimers) clearTimeout(id);
  ctx.fxTimers.clear();
}

function syncAiTimer(ctx, derived, runAiTurnNow) {
  const shouldScheduleAi =
    !ctx.isDestroyed() &&
    !ctx.state.isReplayMode &&
    !ctx.state.gameState.isGameOver &&
    !ctx.state.isAnimating &&
    derived.isCurrentPlayerAi &&
    (ctx.state.gameMode !== "AI_VS_AI" || ctx.state.isAiPlaying);

  const delayMs = ctx.state.aiSpeed === "FAST" ? 250 : 600;
  const nextKey = shouldScheduleAi
    ? `${ctx.state.gameState.currentTurn}:${ctx.state.gameState.activePlayerId}:${ctx.state.gameMode}:${delayMs}`
    : "";

  if (nextKey === ctx.aiScheduleKey) return;

  if (ctx.aiTimer !== null) {
    clearTimeout(ctx.aiTimer);
    ctx.aiTimer = null;
  }
  ctx.aiScheduleKey = nextKey;

  if (!shouldScheduleAi) return;

  ctx.aiTimer = setTimeout(() => {
    ctx.aiTimer = null;
    ctx.aiScheduleKey = "";
    if (!ctx.isDestroyed()) runAiTurnNow();
  }, delayMs);
}

function syncReplayTimer(ctx) {
  const shouldAutoPlay =
    !ctx.isDestroyed() &&
    ctx.state.isReplayMode &&
    ctx.state.isReplayAutoPlaying &&
    Boolean(ctx.state.replaySession);

  const intervalMs = getReplayIntervalMs(ctx.state.replaySpeed);
  const nextKey = shouldAutoPlay ? `${intervalMs}` : "";

  if (nextKey === ctx.replayScheduleKey) return;

  if (ctx.replayTimer !== null) {
    clearInterval(ctx.replayTimer);
    ctx.replayTimer = null;
  }
  ctx.replayScheduleKey = nextKey;

  if (!shouldAutoPlay) return;

  ctx.replayTimer = setInterval(() => {
    if (ctx.isDestroyed() || !ctx.state.replaySession) return;
    if (ctx.state.replaySession.canStepForward()) {
      ctx.state.replaySession.stepForward();
      ctx.state.replayIndex = ctx.state.replaySession.getCurrentIndex();
    } else {
      ctx.state.isReplayAutoPlaying = false;
    }
    ctx.render();
  }, intervalMs);
}

function clearAllTimers(ctx) {
  if (ctx.toastTimer !== null) {
    clearTimeout(ctx.toastTimer);
    ctx.toastTimer = null;
  }
  if (ctx.aiTimer !== null) {
    clearTimeout(ctx.aiTimer);
    ctx.aiTimer = null;
  }
  if (ctx.replayTimer !== null) {
    clearInterval(ctx.replayTimer);
    ctx.replayTimer = null;
  }
  ctx.aiScheduleKey = "";
  ctx.replayScheduleKey = "";
  clearFxTimers(ctx);
}

export function createTimerController({ state, isDestroyed, render }) {
  const ctx = {
    state,
    isDestroyed,
    render,
    toastTimer: null,
    aiTimer: null,
    aiScheduleKey: "",
    replayTimer: null,
    replayScheduleKey: "",
    fxTimers: new Set(),
  };

  return {
    scheduleFx: (fn, ms) => scheduleFxTimer(ctx, fn, ms),
    clearFxTimers: () => clearFxTimers(ctx),
    showToast: (message, type = "error") => triggerToast(ctx, message, type),
    dismissToast: () => clearToast(ctx),
    syncTimers: (derived, runAiTurnNow) => {
      syncAiTimer(ctx, derived, runAiTurnNow);
      syncReplayTimer(ctx);
    },
    clearAll: () => clearAllTimers(ctx),
  };
}
