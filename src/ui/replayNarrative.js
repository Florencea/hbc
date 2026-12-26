import { coordToAlgebraic } from "../engine/replayNotation.js";
import { el } from "./dom.js";

const SKILL_NAMES = Object.freeze({
  NONE: { name: "常規棋", cls: "" },
  WALL: { name: "翡翠城壁", cls: "text-emerald" },
  PIERCE: { name: "天空守望者", cls: "text-cyan" },
  BOMB: { name: "殺戮盛宴", cls: "text-rose" },
  PURIFY: { name: "救贖之光", cls: "text-amber" },
  COUNTER: { name: "深淵復仇者", cls: "text-purple" },
});

function formatSingleEvent(ev) {
  switch (ev.type) {
    case "PIONEER_PLACED":
      return "開拓落子（建立領域連通橋樑）";
    case "FLIP_BATCH":
      return `翻轉 ${ev.coords.length} 顆棋子`;
    case "RAYCAST_BLOCKED":
      return "翡翠城壁 格擋！";
    case "PIECE_REVEALED":
      return ev.reason === "PENETRATE" ? "天空守望者 貫穿！" : null;
    case "BOMB_TRIGGERED":
      return `殺戮盛宴 引爆！（波及 ${ev.blastCoords.length} 顆）`;
    case "COUNTER_TRIGGERED":
      return `深淵復仇者 反擊！（逆轉 ${ev.reversedCoords.length} 顆）`;
    case "PURIFY_PULSE":
      return `救贖之光 淨化！（感化 ${ev.affectedCoords.length} 顆）`;
    case "GAME_OVER":
      return "對局分出勝負（遊戲結束）";
    default:
      return null;
  }
}

export function formatEventSummary(step) {
  const summaries = [];
  for (const ev of step.events) {
    const label = formatSingleEvent(ev);
    if (label) {
      summaries.push(label);
    }
  }
  if (step.action.type === "PASS_TURN") {
    summaries.push("無合法落子點，跳過回合");
  }
  return summaries;
}

function buildStepHeader(currentStep) {
  const skillMeta = SKILL_NAMES[currentStep.action.skillType ?? "NONE"];
  const headerItems = [
    el(
      "span",
      {
        className: "piece-stat-pill",
        dataset: { team: currentStep.playerId === 1 ? "1" : "2" },
      },
      currentStep.playerId === 1 ? "第一隊（黑方）" : "第二隊（白方）",
    ),
  ];

  if (currentStep.action.type === "PLACE_PIECE") {
    headerItems.push(
      el("span", null, "落子於"),
      el(
        "strong",
        { className: "text-mono text-amber" },
        `${coordToAlgebraic(currentStep.action.coord)} (${currentStep.action.coord.x}, ${currentStep.action.coord.y})`,
      ),
      el("span", null, "部署棋子："),
      el("strong", { className: skillMeta.cls }, skillMeta.name),
    );
  } else if (currentStep.action.type === "PASS_TURN") {
    headerItems.push(
      el("strong", { className: "text-amber" }, "跳過回合 (PASS)"),
    );
  }
  return el("div", { className: "player-identity" }, ...headerItems);
}

export function renderReplayNarrative(narrativeEl, currentStep) {
  const summaries = formatEventSummary(currentStep);
  const narrativeChildren = [buildStepHeader(currentStep)];
  if (summaries.length > 0) {
    narrativeChildren.push(
      el(
        "div",
        { className: "replay-tags" },
        ...summaries.map((text) =>
          el("span", { className: "replay-tag" }, text),
        ),
      ),
    );
  }
  narrativeEl.hidden = false;
  narrativeEl.replaceChildren(...narrativeChildren);
}
