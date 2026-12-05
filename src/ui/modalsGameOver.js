import { closeDialogSmoothly, el, setData } from "./dom.js";
import { createDialogCloseButton, wireNativeDialog } from "./modalsCommon.js";

function buildScoreBox(teamId, label) {
  const countEl = el("div", { className: "score-number" }, "0");
  const winnerChip = el(
    "span",
    { className: "winner-chip", hidden: true },
    "👑 優勝",
  );
  const boxEl = el(
    "div",
    { className: "score-box", dataset: { team: teamId, winner: "false" } },
    el(
      "div",
      { className: "player-identity" },
      el("span", {
        className: "team-swatch",
        dataset: { team: teamId },
        "aria-hidden": "true",
      }),
      el("span", { className: "player-name" }, label),
    ),
    countEl,
    el("span", { className: "preset-desc" }, "枚棋子"),
    winnerChip,
  );
  return { boxEl, countEl, winnerChip };
}

function buildSummaryList() {
  const modeVal = el("dd");
  const turnVal = el("dd", { className: "text-mono" });
  const presetVal = el("dd");
  const neutralVal = el("dd", { className: "text-mono text-amber" });
  const summaryEl = el(
    "dl",
    { className: "gameover-summary telemetry-list" },
    el(
      "div",
      { className: "telemetry-row" },
      el("dt", null, "對戰模式"),
      modeVal,
    ),
    el(
      "div",
      { className: "telemetry-row" },
      el("dt", null, "總對局回合"),
      turnVal,
    ),
    el(
      "div",
      { className: "telemetry-row" },
      el("dt", null, "地圖預設"),
      presetVal,
    ),
    el(
      "div",
      { className: "telemetry-row" },
      el("dt", null, "中立錨點存留"),
      neutralVal,
    ),
  );
  return { summaryEl, modeVal, turnVal, presetVal, neutralVal };
}

function buildGameOverActions(getDialog, actions, signal) {
  const makeAction = (className, label, callback, extra = {}) =>
    el(
      "button",
      {
        type: "button",
        className,
        ...extra,
        signal,
        on: {
          click: () => {
            void closeDialogSmoothly(getDialog());
            callback();
          },
        },
      },
      label,
    );

  return el(
    "div",
    { className: "gameover-actions" },
    makeAction("btn btn-primary btn-grow", "🔄 再玩一局", actions.onReset, {
      autofocus: true,
    }),
    makeAction("btn btn-indigo btn-grow", "🎬 觀看重播", actions.onOpenReplay),
    makeAction("btn btn-neutral", "📥 匯出", actions.onOpenExport),
  );
}

function formatGameModeLabel(gameMode) {
  if (gameMode === "PVP") return "👥 同機雙人";
  if (gameMode === "PVE") return "🤖 人機對戰";
  return "⚔️ 雙 AI 演示";
}

function populateGameOverRefs(refs, vm) {
  refs.trophyEl.textContent =
    vm.winnerTeamId === 1 || vm.winnerTeamId === 2 ? "🏆" : "🤝";
  refs.headingEl.textContent =
    vm.winnerTeamId === 1
      ? "第一隊（黑方）獲勝！"
      : vm.winnerTeamId === 2
        ? "第二隊（白方）獲勝！"
        : "勢均力敵・平局結算！";
  refs.subEl.textContent =
    vm.winnerTeamId === null
      ? "雙方棋子數完全相同，平分秋色"
      : `恭喜 ${vm.winnerTeamId === 1 ? "黑方" : "白方"} 奪得本局對戰勝利！`;

  refs.t1.countEl.textContent = String(vm.team1Count);
  refs.t2.countEl.textContent = String(vm.team2Count);
  setData(refs.t1.boxEl, "winner", vm.winnerTeamId === 1 ? "true" : "false");
  setData(refs.t2.boxEl, "winner", vm.winnerTeamId === 2 ? "true" : "false");
  refs.t1.winnerChip.hidden = vm.winnerTeamId !== 1;
  refs.t2.winnerChip.hidden = vm.winnerTeamId !== 2;

  refs.summary.modeVal.textContent = formatGameModeLabel(vm.gameMode);
  refs.summary.turnVal.textContent = `${vm.currentTurn} 回合`;
  refs.summary.presetVal.textContent = vm.mapPreset;
  refs.summary.neutralVal.textContent = `${vm.neutralCount} 顆`;
}

function buildGameOverDialog(refs, actions, signal) {
  let dialog = null;
  const getDialog = () => dialog;
  dialog = el(
    "dialog",
    {
      className: "hbc-dialog",
      closedby: "any",
      "aria-labelledby": "gameover-title",
      dataset: { size: "compact" },
    },
    el(
      "div",
      { className: "dialog-header" },
      refs.headingEl,
      createDialogCloseButton(getDialog, signal),
    ),
    el("div", { className: "gameover-hero" }, refs.trophyEl, refs.subEl),
    el("div", { className: "gameover-scores" }, refs.t1.boxEl, refs.t2.boxEl),
    refs.summary.summaryEl,
    buildGameOverActions(getDialog, actions, signal),
  );
  return dialog;
}

export function createGameOverModal(actions, signal) {
  const refs = {
    trophyEl: el("div", {
      className: "gameover-trophy",
      "aria-hidden": "true",
    }),
    headingEl: el("h1", { id: "gameover-title", className: "dialog-title" }),
    subEl: el("p", { className: "game-subtitle" }),
    t1: buildScoreBox("1", "第一隊（黑方）"),
    t2: buildScoreBox("2", "第二隊（白方）"),
    summary: buildSummaryList(),
  };
  const dialog = buildGameOverDialog(refs, actions, signal);
  wireNativeDialog(dialog, actions.onClose, signal);

  function update(vm) {
    if (vm.isOpen) {
      populateGameOverRefs(refs, vm);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      void closeDialogSmoothly(dialog);
    }
  }

  return { element: dialog, update };
}
