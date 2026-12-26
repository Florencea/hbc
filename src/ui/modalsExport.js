import { serializeToHbcPgn } from "../engine/replayNotation.js";
import { closeDialogSmoothly, el } from "./dom.js";
import { createDialogCloseButton, wireNativeDialog } from "./modalsCommon.js";

let replayModulePromise = null;

function loadReplayModule() {
  replayModulePromise ??= import("../engine/replay.js");
  return replayModulePromise;
}

function downloadExportFile(state, actions) {
  if (!state.currentHistory || !state.activeContent) return;
  const ext = state.tab === "PGN" ? "pgn" : "json";
  const mime = state.tab === "PGN" ? "text/plain" : "application/json";
  const filename = `hbc-match-${state.currentHistory.metadata.id}.${ext}`;
  const blob = new Blob([state.activeContent], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  actions.onShowToast(`已下載棋譜檔案：${filename}`, "success");
}

async function copyExportContent(state, actions) {
  try {
    await navigator.clipboard.writeText(state.activeContent);
    actions.onShowToast("棋譜已成功複製至剪貼簿！", "success");
  } catch {
    actions.onShowToast("複製失敗，請手動選取文字複製", "error");
  }
}

function createExportBtn(className, label, onClick, signal) {
  return el(
    "button",
    { type: "button", className, signal, on: { click: onClick } },
    label,
  );
}

function buildExportControls(state, onTabChange, actions, signal) {
  const btn = (cls, label, fn) => createExportBtn(cls, label, fn, signal);
  return {
    pgnTabBtn: btn("btn btn-primary", "HBC-PGN 棋譜格式", () =>
      onTabChange("PGN"),
    ),
    jsonTabBtn: btn("btn btn-neutral", "JSON 完整狀態檔", () =>
      onTabChange("JSON"),
    ),
    downloadBtn: btn("btn btn-primary", "💾 下載檔案 (.pgn)", () =>
      downloadExportFile(state, actions),
    ),
    copyBtn: btn("btn btn-neutral", "📋 複製內容", () => {
      void copyExportContent(state, actions);
    }),
  };
}

function buildExportDialog(refs, signal) {
  let dialog = null;
  dialog = el(
    "dialog",
    {
      className: "hbc-dialog",
      closedby: "any",
      "aria-labelledby": "export-title",
      dataset: { size: "wide" },
    },
    el(
      "div",
      { className: "dialog-header" },
      el(
        "h1",
        { id: "export-title", className: "dialog-title" },
        el("span", { "aria-hidden": "true" }, "📥"),
        el("span", null, "匯出對局棋譜 (Export Match Notation)"),
      ),
      createDialogCloseButton(() => dialog, signal),
    ),
    el(
      "div",
      { className: "header-toolbar dialog-section" },
      refs.pgnTabBtn,
      refs.jsonTabBtn,
    ),
    refs.preEl,
    el(
      "div",
      { className: "dialog-footer" },
      refs.metaEl,
      el(
        "div",
        { className: "header-toolbar" },
        refs.copyBtn,
        refs.downloadBtn,
      ),
    ),
  );
  return dialog;
}

async function renderJsonContent(state, renderKey, codeEl) {
  codeEl.textContent = "載入 JSON 序列化模組中...";
  try {
    const { serializeMatchHistoryToJson } = await loadReplayModule();
    if (state.lastRenderKey !== renderKey || !state.currentHistory) return;
    state.activeContent = serializeMatchHistoryToJson(state.currentHistory);
    codeEl.textContent = state.activeContent;
  } catch {
    if (state.lastRenderKey !== renderKey) return;
    state.activeContent = "";
    codeEl.textContent = "JSON 序列化失敗，請重試。";
  }
}

function renderExportView(state, controls, codeEl, metaEl) {
  if (!state.currentHistory) return;
  const renderKey = `${state.currentHistory.metadata.id}:${state.currentHistory.steps.length}:${state.tab}`;
  if (state.lastRenderKey === renderKey) return;
  state.lastRenderKey = renderKey;

  controls.pgnTabBtn.className = `btn ${state.tab === "PGN" ? "btn-primary" : "btn-neutral"}`;
  controls.jsonTabBtn.className = `btn ${state.tab === "JSON" ? "btn-primary" : "btn-neutral"}`;
  metaEl.textContent = `總手數：${state.currentHistory.metadata.totalTurns} 手 · 地圖：${state.currentHistory.metadata.mapPreset}`;
  controls.downloadBtn.textContent = `💾 下載檔案 (.${state.tab === "PGN" ? "pgn" : "json"})`;

  if (state.tab === "PGN") {
    state.activeContent = serializeToHbcPgn(state.currentHistory);
    codeEl.textContent = state.activeContent;
    return;
  }

  state.activeContent = "";
  void renderJsonContent(state, renderKey, codeEl);
}

export function createExportModal(actions, signal) {
  const state = {
    tab: "PGN",
    currentHistory: null,
    activeContent: "",
    lastRenderKey: "",
  };
  const codeEl = el("code");
  const preEl = el(
    "pre",
    {
      className: "dialog-body-scroll",
      role: "region",
      "aria-labelledby": "export-title",
      tabindex: "0",
    },
    codeEl,
  );
  const metaEl = el("span", { className: "preset-desc" });
  const controls = buildExportControls(
    state,
    (nextTab) => {
      state.tab = nextTab;
      renderExportView(state, controls, codeEl, metaEl);
    },
    actions,
    signal,
  );
  const dialog = buildExportDialog({ ...controls, preEl, metaEl }, signal);
  wireNativeDialog(dialog, actions.onClose, signal);

  function update(vm) {
    if (vm.isOpen) {
      state.currentHistory = vm.history;
      renderExportView(state, controls, codeEl, metaEl);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      state.lastRenderKey = "";
      if (dialog.open) {
        void closeDialogSmoothly(dialog);
      }
    }
  }

  return { element: dialog, update };
}
