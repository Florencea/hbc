import { parseHbcPgn } from "../engine/replayNotation.js";
import { replayMatchActions } from "../engine/replaySession.js";
import { closeDialogSmoothly, el } from "./dom.js";
import { createDialogCloseButton, wireNativeDialog } from "./modalsCommon.js";

let replayModulePromise = null;

function loadReplayModule() {
  replayModulePromise ??= import("../engine/replay.js");
  return replayModulePromise;
}

async function handleFileUpload(event, textarea, errorBox) {
  const file = event.currentTarget.files?.[0];
  if (!file) return;
  try {
    textarea.value = await file.text();
    errorBox.hidden = true;
  } catch {
    errorBox.textContent = "⚠️ 讀取檔案失敗";
    errorBox.hidden = false;
  }
}

async function processImportText(textarea, errorBox, dialog, actions) {
  errorBox.hidden = true;
  const trimmed = textarea.value.trim();
  if (!trimmed) {
    errorBox.textContent = "⚠️ 請輸入或貼上棋譜內容";
    errorBox.hidden = false;
    return;
  }

  try {
    if (trimmed.startsWith("{")) {
      const { deserializeMatchHistoryFromJson } = await loadReplayModule();
      const history = deserializeMatchHistoryFromJson(trimmed);
      actions.onImportSuccess(history);
      actions.onShowToast("已成功載入 JSON 棋譜！", "success");
      void closeDialogSmoothly(dialog);
      return;
    }

    const parsed = parseHbcPgn(trimmed);
    if (parsed.actions.length === 0) {
      errorBox.textContent = "⚠️ 未能從 PGN 格式中解析出任何合法落子手數";
      errorBox.hidden = false;
      return;
    }

    const { history } = replayMatchActions(
      parsed.mapPreset,
      parsed.boardSize,
      parsed.actions,
    );
    actions.onImportSuccess(history);
    actions.onShowToast(
      `已成功重建並載入 PGN 棋譜 (${history.steps.length} 手)！`,
      "success",
    );
    void closeDialogSmoothly(dialog);
  } catch (err) {
    errorBox.textContent =
      err instanceof Error
        ? `⚠️ 解析失敗：${err.message}`
        : "⚠️ 解析棋譜時發生未知錯誤";
    errorBox.hidden = false;
  }
}

function buildImportInputs(signal) {
  const errorBox = el("div", {
    className: "dialog-error",
    role: "alert",
    hidden: true,
  });
  const textarea = el("textarea", {
    id: "import-notation-input",
    className: "dialog-textarea",
    placeholder: "在此貼上 HBC-PGN 文字或 JSON 棋譜內容...",
    rows: "10",
    signal,
    on: {
      input: () => {
        errorBox.hidden = true;
      },
    },
  });
  const fileInput = el("input", {
    id: "import-file-input",
    type: "file",
    accept: ".pgn,.json,.txt",
    className: "visually-hidden",
    signal,
    on: {
      change: (event) => {
        void handleFileUpload(event, textarea, errorBox);
      },
    },
  });
  return { errorBox, textarea, fileInput };
}

function buildImportFooter(getDialog, onSubmit, signal) {
  return el(
    "div",
    { className: "dialog-footer" },
    el("span"),
    el(
      "div",
      { className: "header-toolbar" },
      el(
        "button",
        {
          type: "button",
          className: "btn btn-neutral",
          signal,
          on: {
            click: () => {
              void closeDialogSmoothly(getDialog());
            },
          },
        },
        "取消",
      ),
      el(
        "button",
        {
          type: "button",
          className: "btn btn-primary",
          signal,
          on: { click: onSubmit },
        },
        "🚀 載入並重播",
      ),
    ),
  );
}

function buildImportBody(inputs) {
  return [
    el(
      "p",
      { className: "game-subtitle" },
      "支援貼上 HBC-PGN 棋譜文字或匯出的 JSON 狀態檔，亦可直接選取本地檔案：",
    ),
    el(
      "div",
      { className: "dialog-section" },
      el(
        "label",
        { for: "import-file-input", className: "btn btn-neutral" },
        "📁 選取本地檔案 (.pgn / .json)",
      ),
      inputs.fileInput,
    ),
    el(
      "div",
      { className: "dialog-section" },
      el(
        "label",
        { for: "import-notation-input", className: "visually-hidden" },
        "HBC-PGN 或 JSON 棋譜內容",
      ),
      inputs.textarea,
    ),
    inputs.errorBox,
  ];
}

function syncImportModalOpen(dialog, errorBox, isOpen) {
  if (isOpen) {
    if (!dialog.open) {
      errorBox.hidden = true;
      dialog.showModal();
    }
  } else if (dialog.open) {
    void closeDialogSmoothly(dialog);
  }
}

export function createImportModal(actions, signal) {
  const inputs = buildImportInputs(signal);
  let dialog = null;
  const getDialog = () => dialog;

  dialog = el(
    "dialog",
    {
      className: "hbc-dialog",
      closedby: "any",
      "aria-labelledby": "import-title",
      dataset: { size: "medium" },
    },
    el(
      "div",
      { className: "dialog-header" },
      el(
        "h1",
        { id: "import-title", className: "dialog-title" },
        el("span", { "aria-hidden": "true" }, "📤"),
        el("span", null, "載入外部棋譜 (Import Match Record)"),
      ),
      createDialogCloseButton(getDialog, signal),
    ),
    ...buildImportBody(inputs),
    buildImportFooter(
      getDialog,
      () => {
        void processImportText(
          inputs.textarea,
          inputs.errorBox,
          dialog,
          actions,
        );
      },
      signal,
    ),
  );

  wireNativeDialog(dialog, actions.onClose, signal);

  return {
    element: dialog,
    update(vm) {
      syncImportModalOpen(dialog, inputs.errorBox, vm.isOpen);
    },
  };
}
