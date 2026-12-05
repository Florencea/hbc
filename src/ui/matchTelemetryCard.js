import { el, setBoolAttr } from "./dom.js";
import { getTeamName } from "./gameUiConstants.js";

const DIFFICULTIES = Object.freeze([
  { id: "EASY", label: "簡單 (EASY)", activeClass: "btn-emerald" },
  { id: "MEDIUM", label: "普通 (MEDIUM)", activeClass: "btn-primary" },
  { id: "HARD", label: "困難 (HARD)", activeClass: "btn-purple" },
]);

function buildDifficultyRow(actions, signal) {
  const diffButtons = new Map();
  const diffRow = el(
    "div",
    { className: "telemetry-row" },
    el("dt", null, "AI 難度："),
    el(
      "dd",
      null,
      el(
        "div",
        {
          className: "segmented-group",
          role: "group",
          "aria-label": "AI 難度",
        },
        ...DIFFICULTIES.map(({ id, label }) => {
          const btn = el(
            "button",
            {
              type: "button",
              className: "btn btn-subtle",
              signal,
              on: {
                click: () => {
                  actions.setAiDifficulty(id);
                },
              },
            },
            label,
          );
          diffButtons.set(id, btn);
          return btn;
        }),
      ),
    ),
  );
  return { diffRow, diffButtons };
}

function makePieceOutput(team) {
  return el("output", { className: "piece-stat-pill", dataset: { team } });
}

function buildPieceOutputs() {
  return {
    team1Output: makePieceOutput("1"),
    team2Output: makePieceOutput("2"),
    neutralOutput: makePieceOutput("0"),
  };
}

function buildTelemetryRefs(actions, signal) {
  const turnOutput = el("output", {
    className: "mono-pill",
    dataset: { tone: "slate" },
  });
  const activeSwatch = el("span", {
    className: "team-swatch",
    "aria-hidden": "true",
  });
  const activeNameEl = el("span");
  const passBtn = el(
    "button",
    {
      type: "button",
      className: "btn btn-neutral",
      signal,
      on: { click: actions.onPassTurn },
    },
    "跳過回合",
  );
  const { diffRow, diffButtons } = buildDifficultyRow(actions, signal);
  const phaseValue = el("dd");
  const dropZoneValue = el("dd", { className: "text-mono" });
  const dropZoneRow = el(
    "div",
    { className: "telemetry-row", hidden: true },
    el("dt", null, "當前空降區："),
    dropZoneValue,
  );
  return {
    turnOutput,
    activeSwatch,
    activeNameEl,
    passBtn,
    diffRow,
    diffButtons,
    phaseValue,
    dropZoneValue,
    dropZoneRow,
    ...buildPieceOutputs(),
  };
}

function buildTelemetryElement(refs) {
  return el(
    "section",
    { className: "panel-card" },
    el(
      "div",
      { className: "telemetry-header" },
      el("h2", { className: "section-kicker" }, "對局遙測資訊"),
      refs.turnOutput,
    ),
    el(
      "dl",
      { className: "telemetry-list" },
      el(
        "div",
        { className: "telemetry-row" },
        el("dt", null, "當前回合："),
        el("dd", null, refs.activeSwatch, refs.activeNameEl, refs.passBtn),
      ),
      refs.diffRow,
      el(
        "div",
        { className: "telemetry-row" },
        el("dt", null, "遊戲階段："),
        refs.phaseValue,
      ),
      refs.dropZoneRow,
      el(
        "div",
        { className: "telemetry-row" },
        el("dt", null, "盤面棋數統計："),
        el(
          "dd",
          null,
          refs.team1Output,
          el("span", { className: "text-muted" }, "/"),
          refs.team2Output,
          el("span", { className: "text-muted" }, "/"),
          refs.neutralOutput,
        ),
      ),
    ),
  );
}

function updateDifficultyRow(refs, vm) {
  const showDiff = vm.gameMode === "PVE" || vm.gameMode === "AI_VS_AI";
  refs.diffRow.hidden = !showDiff;
  if (!showDiff) return;
  for (const { id, activeClass } of DIFFICULTIES) {
    const btn = refs.diffButtons.get(id);
    const isSelected = vm.aiDifficulty === id;
    btn.className = `btn ${isSelected ? activeClass : "btn-subtle"}`;
    btn.setAttribute("aria-pressed", String(isSelected));
    setBoolAttr(btn, "disabled", vm.isAnimating);
  }
}

function updateTelemetryView(refs, vm) {
  refs.turnOutput.textContent = `第 ${vm.gameState.currentTurn} 回合`;
  refs.activeSwatch.dataset.team = String(vm.activePlayerTeamId);
  refs.activeNameEl.textContent = `${vm.activePlayerName ?? "未知玩家"} (${getTeamName(vm.activePlayerTeamId)})`;
  setBoolAttr(
    refs.passBtn,
    "disabled",
    vm.isAnimating || vm.gameState.isGameOver || vm.isCurrentPlayerAi,
  );
  updateDifficultyRow(refs, vm);

  refs.phaseValue.replaceChildren(
    vm.gameState.isDropPhase
      ? el(
          "span",
          { className: "text-amber" },
          `初始空降階段（剩餘 ${vm.gameState.dropTurnsRemaining} 回合）`,
        )
      : el("span", { className: "text-emerald" }, "全域對局"),
  );

  const showDrop = Boolean(vm.dropZone && vm.gameState.isDropPhase);
  refs.dropZoneRow.hidden = !showDrop;
  if (showDrop && vm.dropZone) {
    refs.dropZoneValue.textContent = `中心 (${vm.dropZone.center.x}, ${vm.dropZone.center.y})，半徑=${vm.dropZone.radius}`;
  }

  refs.team1Output.textContent = `${vm.team1Count} 黑棋`;
  refs.team2Output.textContent = `${vm.team2Count} 白棋`;
  refs.neutralOutput.textContent = `${vm.neutralCount} 錨點`;
}

export function createMatchTelemetryCard(actions, signal) {
  const refs = buildTelemetryRefs(actions, signal);
  const element = buildTelemetryElement(refs);
  return {
    element,
    update(vm) {
      updateTelemetryView(refs, vm);
    },
  };
}
