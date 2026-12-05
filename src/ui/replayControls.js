import { el, setBoolAttr } from "./dom.js";
import { renderReplayNarrative } from "./replayNarrative.js";

function createReplayBtn(className, label, onClick, signal) {
  return el(
    "button",
    { type: "button", className, signal, on: { click: onClick } },
    label,
  );
}

function buildHeaderButtons(actions, signal) {
  const btn = (cls, label, fn) => createReplayBtn(cls, label, fn, signal);
  return {
    viewGodBtn: btn("btn", "上帝視角", () => actions.onViewerChange(null)),
    viewBlackBtn: btn("btn", "黑方視角", () => actions.onViewerChange(1)),
    viewWhiteBtn: btn("btn", "白方視角", () => actions.onViewerChange(2)),
    exportBtn: btn("btn btn-neutral", "📥 匯出棋譜", actions.onOpenExport),
    exitBtn: btn("btn btn-danger", "✕ 結束回放", actions.onExitReplay),
  };
}

function buildHeaderSection(actions, signal) {
  const subtitleEl = el("p", { className: "preset-desc text-indigo" });
  const { viewGodBtn, viewBlackBtn, viewWhiteBtn, exportBtn, exitBtn } =
    buildHeaderButtons(actions, signal);

  const headerEl = el(
    "div",
    { className: "replay-header" },
    el(
      "div",
      { className: "replay-title-wrap" },
      el("span", { className: "replay-icon-box", "aria-hidden": "true" }, "🎬"),
      el(
        "div",
        null,
        el("h2", { className: "player-name" }, "對局重播模式 (Visual Replay)"),
        subtitleEl,
      ),
    ),
    el(
      "div",
      { className: "header-toolbar" },
      el(
        "div",
        {
          className: "segmented-group",
          role: "group",
          "aria-label": "重播視角",
        },
        el("span", { className: "preset-desc" }, "視角："),
        viewGodBtn,
        viewBlackBtn,
        viewWhiteBtn,
      ),
      exportBtn,
      exitBtn,
    ),
  );
  return { headerEl, subtitleEl, viewGodBtn, viewBlackBtn, viewWhiteBtn };
}

function buildScrubberSection(actions, signal) {
  const stepOutput = el("output", { className: "text-mono text-indigo" });
  const endLabelEl = el("span");
  const rangeInput = el("input", {
    id: "replay-scrubber",
    type: "range",
    min: "-1",
    max: "0",
    value: "-1",
    signal,
    on: {
      input: (event) => {
        actions.onStepChange(Math.trunc(Number(event.currentTarget.value)));
      },
    },
  });
  const scrubberEl = el(
    "div",
    { className: "replay-scrubber" },
    el(
      "label",
      { for: "replay-scrubber", className: "replay-scrubber-labels" },
      el("span", null, "開局初始 (0)"),
      stepOutput,
      endLabelEl,
    ),
    rangeInput,
  );
  return { scrubberEl, stepOutput, endLabelEl, rangeInput };
}

function buildTransportSection(actions, signal) {
  const btn = (cls, label, fn) => createReplayBtn(cls, label, fn, signal);
  const firstBtn = btn("btn btn-neutral", "⏮ 首步", () =>
    actions.onStepChange(-1),
  );
  const prevBtn = btn("btn btn-neutral", "◀ 上一手", actions.onStepPrev);
  const playBtn = btn("btn btn-indigo", "▶ 自動播放", actions.onTogglePlay);
  const nextBtn = btn("btn btn-neutral", "下一手 ▶", actions.onStepNext);
  const lastBtn = btn("btn btn-neutral", "末步 ⏭", actions.onStepLast);
  const speedBtn = btn(
    "btn btn-neutral text-mono text-indigo",
    "1x",
    actions.onCycleSpeed,
  );
  const notationBox = el("span", {
    className: "mono-pill",
    dataset: { tone: "slate" },
    hidden: true,
  });
  const transportEl = el(
    "div",
    { className: "replay-transport" },
    el(
      "div",
      { className: "header-toolbar" },
      firstBtn,
      prevBtn,
      playBtn,
      nextBtn,
      lastBtn,
      speedBtn,
    ),
    notationBox,
  );
  return {
    transportEl,
    firstBtn,
    prevBtn,
    playBtn,
    nextBtn,
    lastBtn,
    speedBtn,
    notationBox,
  };
}

function updateReplayState(refs, vm) {
  const totalSteps = vm.session.getTotalSteps();
  const currentStep = vm.session.getCurrentStep();
  const canPrev = vm.session.canStepBackward();
  const canNext = vm.session.canStepForward();

  refs.subtitleEl.textContent =
    vm.replayIndex === -1
      ? "開局初始佈局（Turn 0）"
      : `第 ${vm.replayIndex + 1} / ${totalSteps} 手 · 回合 ${currentStep?.turnNumber ?? ""}`;

  refs.viewGodBtn.className = `btn ${vm.viewerId === null ? "btn-purple" : "btn-subtle"}`;
  refs.viewBlackBtn.className = `btn ${vm.viewerId === 1 ? "btn-neutral" : "btn-subtle"}`;
  refs.viewWhiteBtn.className = `btn ${vm.viewerId === 2 ? "btn-primary" : "btn-subtle"}`;

  refs.stepOutput.textContent =
    vm.replayIndex === -1 ? "初始盤面" : `落子第 ${vm.replayIndex + 1} 手`;
  refs.endLabelEl.textContent = `終局 (第 ${totalSteps} 手)`;
  refs.rangeInput.max = String(Math.max(-1, totalSteps - 1));
  refs.rangeInput.value = String(vm.replayIndex);

  setBoolAttr(refs.firstBtn, "disabled", !canPrev);
  setBoolAttr(refs.prevBtn, "disabled", !canPrev);
  setBoolAttr(refs.playBtn, "disabled", totalSteps === 0);
  setBoolAttr(refs.nextBtn, "disabled", !canNext);
  setBoolAttr(refs.lastBtn, "disabled", !canNext);

  refs.playBtn.textContent = vm.isPlaying ? "⏸ 暫停" : "▶ 自動播放";
  refs.playBtn.className = `btn ${vm.isPlaying ? "btn-amber" : "btn-indigo"}`;
  refs.speedBtn.textContent = vm.speed;

  if (!currentStep) {
    refs.notationBox.hidden = true;
    refs.narrativeEl.hidden = true;
    return;
  }
  refs.notationBox.hidden = false;
  refs.notationBox.textContent = currentStep.notation;
  renderReplayNarrative(refs.narrativeEl, currentStep);
}

export function createReplayControls(actions, signal) {
  const headerRefs = buildHeaderSection(actions, signal);
  const scrubberRefs = buildScrubberSection(actions, signal);
  const transportRefs = buildTransportSection(actions, signal);
  const narrativeEl = el("div", {
    className: "replay-narrative",
    hidden: true,
  });

  const element = el(
    "section",
    { className: "replay-panel app-container", hidden: true },
    headerRefs.headerEl,
    scrubberRefs.scrubberEl,
    transportRefs.transportEl,
    narrativeEl,
  );
  const refs = {
    ...headerRefs,
    ...scrubberRefs,
    ...transportRefs,
    narrativeEl,
  };

  function update(vm) {
    if (!vm.isReplayMode || !vm.session) {
      element.hidden = true;
      return;
    }
    element.hidden = false;
    updateReplayState(refs, vm);
  }

  return { element, update };
}
