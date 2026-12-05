import { toggleAudioMuted } from "../fx/sound.js";
import { el } from "./dom.js";

function createButton(className, label, onClick, signal) {
  return el(
    "button",
    {
      type: "button",
      className,
      signal,
      on: { click: onClick },
    },
    label,
  );
}

export function buildModeControls(actions, signal) {
  const pvpBtn = createButton(
    "btn",
    "👥 同機雙人",
    () => {
      actions.setGameMode("PVP");
      actions.setSelectedSkill("NONE");
    },
    signal,
  );
  const pveBtn = createButton(
    "btn",
    "🤖 人機對戰",
    () => {
      actions.setGameMode("PVE");
      actions.setSelectedSkill("NONE");
    },
    signal,
  );
  const aiVsAiBtn = createButton(
    "btn",
    "⚔️ 雙 AI 演示",
    () => {
      actions.setGameMode("AI_VS_AI");
      actions.setSelectedSkill("NONE");
      actions.setIsGodMode(true);
      actions.setIsAiPlaying(true);
    },
    signal,
  );
  const modeGroup = el(
    "div",
    { className: "segmented-group", role: "group", "aria-label": "對戰模式" },
    pvpBtn,
    pveBtn,
    aiVsAiBtn,
  );
  return { pvpBtn, pveBtn, aiVsAiBtn, modeGroup };
}

export function buildAiControls(actions, signal) {
  const aiPlayBtn = createButton(
    "btn",
    "⏸️ 暫停",
    () => {
      actions.toggleAiPlaying();
    },
    signal,
  );
  const aiStepBtn = createButton(
    "btn btn-neutral",
    "⏭️ 單步",
    () => {
      actions.onAiStep();
    },
    signal,
  );
  const aiSpeedBtn = createButton(
    "btn btn-neutral text-mono text-purple",
    "1x 正常",
    () => {
      actions.toggleAiSpeed();
    },
    signal,
  );
  const aiToolbar = el(
    "div",
    {
      className: "ai-toolbar",
      role: "group",
      "aria-label": "雙 AI 演示控制",
      hidden: true,
    },
    aiPlayBtn,
    aiStepBtn,
    aiSpeedBtn,
  );
  return { aiPlayBtn, aiStepBtn, aiSpeedBtn, aiToolbar };
}

export function buildUtilityControls(actions, signal) {
  const btn = (cls, label, fn) => createButton(cls, label, fn, signal);
  return {
    muteBtn: btn("btn", "🔊 音效開啟", () => {
      actions.setIsMuted(toggleAudioMuted());
    }),
    godModeBtn: btn("btn", "戰爭迷霧（玩家視角）", () =>
      actions.toggleGodMode(),
    ),
    resetBtn: btn("btn btn-neutral", "重設對局", () => actions.onReset()),
    replayBtn: btn("btn btn-neutral", "🎬 對局回放", () =>
      actions.onToggleReplay(),
    ),
    exportBtn: btn("btn btn-neutral", "📥 匯出", () => actions.onOpenExport()),
    importBtn: btn("btn btn-neutral", "📤 載入", () => actions.onOpenImport()),
  };
}
