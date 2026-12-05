import { el, setBoolAttr } from "./dom.js";
import {
  buildAiControls,
  buildModeControls,
  buildUtilityControls,
} from "./gameHeaderControls.js";

function updateModeButtons(refs, vm) {
  refs.pvpBtn.className = `btn ${vm.gameMode === "PVP" ? "btn-primary" : "btn-subtle"}`;
  refs.pveBtn.className = `btn ${vm.gameMode === "PVE" ? "btn-primary" : "btn-subtle"}`;
  refs.aiVsAiBtn.className = `btn ${vm.gameMode === "AI_VS_AI" ? "btn-purple" : "btn-subtle"}`;

  refs.pvpBtn.setAttribute("aria-pressed", String(vm.gameMode === "PVP"));
  refs.pveBtn.setAttribute("aria-pressed", String(vm.gameMode === "PVE"));
  refs.aiVsAiBtn.setAttribute(
    "aria-pressed",
    String(vm.gameMode === "AI_VS_AI"),
  );

  setBoolAttr(refs.pvpBtn, "disabled", vm.isAnimating);
  setBoolAttr(refs.pveBtn, "disabled", vm.isAnimating);
  setBoolAttr(refs.aiVsAiBtn, "disabled", vm.isAnimating);
}

function updateAiControls(refs, vm) {
  refs.aiToolbar.hidden = vm.gameMode !== "AI_VS_AI";
  refs.aiPlayBtn.textContent = vm.isAiPlaying ? "⏸️ 暫停" : "▶️ 繼續";
  refs.aiPlayBtn.className = `btn ${vm.isAiPlaying ? "btn-amber" : "btn-emerald"}`;
  setBoolAttr(refs.aiPlayBtn, "disabled", vm.isGameOver);
  setBoolAttr(
    refs.aiStepBtn,
    "disabled",
    vm.isAnimating || vm.isGameOver || vm.isAiPlaying,
  );
  refs.aiSpeedBtn.textContent = vm.aiSpeed === "NORMAL" ? "1x 正常" : "2x 快速";
}

function updateUtilityButtons(refs, vm) {
  refs.muteBtn.textContent = vm.isMuted ? "🔇 靜音" : "🔊 音效開啟";
  refs.muteBtn.className = `btn ${vm.isMuted ? "btn-neutral" : "btn-sound-on"}`;
  refs.muteBtn.setAttribute("aria-pressed", String(vm.isMuted));

  const isGodVisible = vm.gameMode !== "PVE" && vm.isGodMode;
  setBoolAttr(
    refs.godModeBtn,
    "disabled",
    vm.isAnimating || vm.gameMode === "PVE",
  );
  refs.godModeBtn.className = `btn ${isGodVisible ? "btn-purple" : "btn-neutral"}`;
  refs.godModeBtn.textContent = isGodVisible
    ? "上帝視角（全揭示）"
    : "戰爭迷霧（玩家視角）";

  setBoolAttr(refs.resetBtn, "disabled", vm.isAnimating);

  const turnsSuffix = vm.recordedTurns > 0 ? ` (${vm.recordedTurns})` : "";
  refs.replayBtn.textContent = `🎬 ${vm.isReplayMode ? "結束回放" : "對局回放"}${turnsSuffix}`;
  refs.replayBtn.className = `btn ${vm.isReplayMode ? "btn-indigo" : "btn-neutral"}`;
  setBoolAttr(
    refs.replayBtn,
    "disabled",
    vm.isAnimating || vm.recordedTurns === 0,
  );
  setBoolAttr(
    refs.exportBtn,
    "disabled",
    vm.isAnimating || vm.recordedTurns === 0,
  );
  setBoolAttr(refs.importBtn, "disabled", vm.isAnimating);
}

export function createGameHeader(actions, signal) {
  const modeRefs = buildModeControls(actions, signal);
  const aiRefs = buildAiControls(actions, signal);
  const utilRefs = buildUtilityControls(actions, signal);
  const refs = { ...modeRefs, ...aiRefs, ...utilRefs };

  const element = el(
    "header",
    { className: "game-header app-container" },
    el(
      "div",
      null,
      el(
        "h1",
        { className: "game-title", id: "main-heading", tabindex: "-1" },
        el("span", { className: "accent" }, "HBC"),
        el("span", null, "多陣營黑白棋核心引擎"),
      ),
      el(
        "p",
        { className: "game-subtitle" },
        "五大技能棋、隱藏陷阱與連鎖反應（16x16 無頭引擎）",
      ),
    ),
    el(
      "div",
      { className: "header-toolbar" },
      refs.modeGroup,
      refs.aiToolbar,
      refs.muteBtn,
      refs.godModeBtn,
      refs.resetBtn,
      refs.replayBtn,
      refs.exportBtn,
      refs.importBtn,
    ),
  );

  function update(vm) {
    updateModeButtons(refs, vm);
    updateAiControls(refs, vm);
    updateUtilityButtons(refs, vm);
  }

  return { element, update };
}
