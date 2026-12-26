import { el, setData } from "./dom.js";
import { SKILL_CONFIG } from "./gameUiConstants.js";
import { buildSkillGrid, updateSkillSlot } from "./playerCardSkills.js";

function buildCardHeader(teamId) {
  const nameEl = el("h2", { className: "player-name" });
  const turnBadge = el("span", { className: "turn-badge" });
  const forcedPill = el(
    "span",
    { className: "forced-pill", hidden: true },
    "⚡ 強制特技",
  );
  const specialsPill = el("span", { className: "specials-pill" });
  const countPill = el("span", { className: "count-pill" });
  const header = el(
    "div",
    { className: "player-card-header" },
    el(
      "div",
      { className: "player-identity" },
      el("span", {
        className: "team-swatch",
        dataset: { team: teamId },
        "aria-hidden": "true",
      }),
      nameEl,
      turnBadge,
    ),
    el(
      "div",
      { className: "player-badges" },
      forcedPill,
      specialsPill,
      countPill,
    ),
  );
  return { header, nameEl, turnBadge, forcedPill, specialsPill, countPill };
}

function buildAiFogBox(isTeam1) {
  const aiFogStatus = el("span", { className: "turn-badge" });
  const aiFogDesc = el("p", { className: "ai-fog-desc" });
  const aiFogDifficulty = el("span", { className: "text-mono" }, "MEDIUM");
  const aiFogBox = el(
    "div",
    { className: "ai-fog-box", hidden: true },
    el(
      "div",
      { className: "ai-fog-row" },
      el(
        "div",
        { className: "player-identity" },
        el("span", { "aria-hidden": "true" }, "🤖"),
        el("strong", null, `AI 電腦決策核心（${isTeam1 ? "黑方" : "白方"}）`),
      ),
      aiFogStatus,
    ),
    aiFogDesc,
    el(
      "div",
      { className: "ai-fog-footer" },
      el("span", null, "戰術策略：全域啟發式權重評估"),
      aiFogDifficulty,
    ),
  );
  return { aiFogBox, aiFogStatus, aiFogDesc, aiFogDifficulty };
}

function updateCardHeader(refs, isTeam1, vm) {
  setData(refs.element, "active", vm.isActive ? "true" : "false");
  refs.nameEl.textContent = `${isTeam1 ? "第一隊（黑方）" : "第二隊（白方）"}${vm.isAi ? " (AI 電腦)" : ""}`;
  refs.turnBadge.textContent = vm.isActive
    ? vm.isAi
      ? "思考中"
      : "行動中"
    : "等待中";
  setData(refs.turnBadge, "active", vm.isActive ? "true" : "false");

  refs.forcedPill.hidden = !(!vm.isAi && vm.player?.isForcedSpecial === true);
  refs.specialsPill.textContent = `特技: ${vm.isAi && !vm.isGodMode ? "迷霧隱藏" : `${vm.specialsCount} 枚`}`;
  refs.countPill.textContent = `盤面: ${vm.boardPieceCount} 顆`;
}

function updateAiFogView(refs, isTeam1, vm) {
  refs.aiFogStatus.textContent = vm.isActive ? "即時運算中" : "待命狀態";
  setData(refs.aiFogStatus, "active", vm.isActive ? "true" : "false");
  refs.aiFogDifficulty.textContent = vm.aiDifficulty ?? "MEDIUM";
  refs.aiFogDesc.textContent =
    vm.gameMode === "PVE" && !isTeam1
      ? "單人對戰模式：電腦戰略佈局與特技手牌均受戰爭迷霧嚴格保護，不公開顯示。"
      : `演示模式：${isTeam1 ? "黑方" : "白方"}戰略佈局與特技手牌受戰爭迷霧保護（切換為上帝視角可查看完整手牌）。`;
}

export function createPlayerCard(teamId, actions, signal) {
  const isTeam1 = teamId === 1;
  const headerRefs = buildCardHeader(teamId);
  const fogRefs = buildAiFogBox(isTeam1);
  const forcedBannerText = el("span");
  const forcedBanner = el(
    "div",
    { className: "forced-banner", hidden: true },
    el("strong", null, "⚡ 強制特技"),
    forcedBannerText,
  );
  const { skillGrid, skillRefs } = buildSkillGrid(teamId, actions, signal);
  const handContainer = el("div", null, forcedBanner, skillGrid);
  const element = el(
    "section",
    { className: "player-card", dataset: { team: teamId, active: "false" } },
    headerRefs.header,
    fogRefs.aiFogBox,
    handContainer,
  );
  const refs = { ...headerRefs, ...fogRefs, element };

  function update(vm) {
    updateCardHeader(refs, isTeam1, vm);
    const showFog = vm.isAi && !vm.isGodMode;
    fogRefs.aiFogBox.hidden = !showFog;
    handContainer.hidden = showFog;
    if (showFog) {
      updateAiFogView(refs, isTeam1, vm);
      return;
    }

    const showForcedBanner = vm.player?.isForcedSpecial === true && vm.isActive;
    forcedBanner.hidden = !showForcedBanner;
    if (showForcedBanner) {
      const effName = SKILL_CONFIG[vm.effectiveSkill].label.split(" ")[0] ?? "";
      forcedBannerText.textContent = vm.isAi
        ? `AI 已選【${effName}】`
        : "庫存已滿・限落特殊棋";
    }
    for (const ref of skillRefs.values()) {
      updateSkillSlot(ref, vm);
    }
  }

  return { element, update };
}
