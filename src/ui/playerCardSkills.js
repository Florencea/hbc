import { SKILL_SPECS } from "../engine/constants.js";
import { el, setBoolAttr, setData } from "./dom.js";
import { SKILL_CONFIG, SKILL_OPTIONS } from "./gameUiConstants.js";
import { createSkillDetailTooltip } from "./skillDetailTooltip.js";

function buildSkillButtonTop(opt, teamId, config, stockTag) {
  return el(
    "div",
    { className: "skill-btn-top" },
    el(
      "div",
      { className: "skill-btn-title" },
      el(
        "span",
        {
          className: "skill-token",
          dataset: { team: teamId },
          "aria-hidden": "true",
        },
        config.code
          ? el(
              "span",
              {
                className: "piece-skill-badge",
                dataset: { skill: opt.type },
              },
              config.code,
            )
          : null,
      ),
      el(
        "span",
        { className: "skill-name-text" },
        opt.label.split(" ")[0] ?? opt.label,
      ),
    ),
    stockTag,
  );
}

function buildSkillButton(opt, teamId, tooltipId, ctx) {
  const { config, tooltipEl, stockTag, bottomSlot, actions, signal } = ctx;
  return el(
    "button",
    {
      type: "button",
      className: "skill-btn",
      "aria-describedby": tooltipId,
      dataset: { team: teamId },
      signal,
      on: {
        click: () => {
          actions.onSelectSkill(opt.type);
        },
        keydown: (event) => {
          if (event.key === "Escape") {
            tooltipEl.dataset.dismissed = "true";
          }
        },
        blur: () => {
          tooltipEl.dataset.dismissed = "false";
        },
      },
    },
    buildSkillButtonTop(opt, teamId, config, stockTag),
    bottomSlot,
  );
}

function buildSkillSlot(opt, optIdx, teamId, actions, signal) {
  const config = SKILL_CONFIG[opt.type];
  const tooltipId = `skill-tip-t${teamId}-${opt.type.toLowerCase()}`;
  const tooltipEl = createSkillDetailTooltip(opt.type, optIdx, tooltipId);
  const stockTag = el("span", { className: "stock-tag" });
  const bottomSlot = el("div", { className: "skill-btn-bottom" });
  const btn = buildSkillButton(opt, teamId, tooltipId, {
    config,
    tooltipEl,
    stockTag,
    bottomSlot,
    actions,
    signal,
  });

  const slotEl = el(
    "div",
    {
      className: "skill-slot",
      signal,
      on: {
        mouseleave: () => {
          tooltipEl.dataset.dismissed = "false";
        },
      },
    },
    btn,
    tooltipEl,
  );

  return {
    slotEl,
    ref: { opt, config, btn, stockTag, bottomSlot, lastBottomSig: "" },
  };
}

export function buildSkillGrid(teamId, actions, signal) {
  const skillRefs = new Map();
  const slots = SKILL_OPTIONS.map((opt, optIdx) => {
    const { slotEl, ref } = buildSkillSlot(
      opt,
      optIdx,
      teamId,
      actions,
      signal,
    );
    skillRefs.set(opt.type, ref);
    return slotEl;
  });
  const skillGrid = el("div", { className: "skill-grid" }, ...slots);
  return { skillGrid, skillRefs };
}

function getStockLevel(isNone, count, maxHand) {
  if (isNone) return "none";
  if (count >= maxHand) return "max";
  return count > 0 ? "available" : "empty";
}

function getChargeTone(count, charge, cd) {
  const nearReady = charge >= cd - 1;
  if (count === 0) {
    return nearReady ? "amber-bright" : "amber";
  }
  return nearReady ? "zinc-bright" : "zinc";
}

function renderSkillBottom(bottomSlot, state) {
  const { isForbidden, isNone, count, maxHand, charge, cd, config } = state;
  if (isForbidden) {
    bottomSlot.replaceChildren(
      el("span", { className: "text-rose" }, "🚫 禁落常規棋"),
    );
    return;
  }
  if (isNone) {
    bottomSlot.replaceChildren(
      el("span", { className: "text-muted" }, "無限庫存"),
    );
    return;
  }
  if (count >= maxHand) {
    bottomSlot.replaceChildren(
      el(
        "div",
        { className: "charge-row" },
        el("strong", { className: "text-amber" }, "就緒 MAX"),
        el("span", { className: "text-mono text-amber" }, "可部署"),
      ),
    );
    return;
  }
  const tone = getChargeTone(count, charge, cd);
  bottomSlot.replaceChildren(
    el(
      "div",
      { className: "charge-row" },
      el(
        "span",
        { className: count === 0 ? "text-amber" : "text-muted" },
        count === 0 ? "充能中" : "充能",
      ),
      el("span", { className: "text-mono" }, `${charge}/${cd}`),
    ),
    el("progress", {
      className: "charge-meter",
      value: Math.min(cd, charge),
      max: cd,
      "aria-label": `${config.label} 充能進度 ${charge} / ${cd}`,
      dataset: { tone },
    }),
  );
}

export function updateSkillSlot(ref, vm) {
  const { opt, config, btn, stockTag, bottomSlot } = ref;
  const isNone = opt.type === "NONE";
  const spec = isNone ? null : SKILL_SPECS[opt.type];
  const count = isNone ? Infinity : (vm.player?.hand[opt.type] ?? 0);
  const maxHand = spec?.maxHand ?? Infinity;
  const charge = isNone ? 0 : (vm.player?.charge[opt.type] ?? 0);
  const cd = spec?.cd ?? 0;

  const isOutOfStock = !isNone && count <= 0;
  const isForbidden = isNone && (vm.player?.isForcedSpecial ?? false);
  const isDisabled =
    vm.isAnimating || !vm.isActive || isOutOfStock || isForbidden || vm.isAi;
  const isSelected = vm.isActive && vm.effectiveSkill === opt.type;

  setBoolAttr(btn, "disabled", isDisabled);
  setData(btn, "selected", isSelected ? "true" : "false");
  setData(
    btn,
    "ready",
    !isNone && count > 0 ? (count >= maxHand ? "max" : "stock") : "",
  );
  btn.setAttribute("aria-pressed", String(isSelected));
  btn.setAttribute(
    "aria-label",
    `${config.label}，庫存 ${isNone ? "無限" : `${count} 枚`}`,
  );

  stockTag.textContent = isNone ? "∞" : `${count}/${maxHand}`;
  setData(stockTag, "level", getStockLevel(isNone, count, maxHand));

  const bottomSig = `${isForbidden}|${isNone}|${count}|${maxHand}|${charge}|${cd}`;
  if (ref.lastBottomSig !== bottomSig) {
    ref.lastBottomSig = bottomSig;
    renderSkillBottom(bottomSlot, {
      isForbidden,
      isNone,
      count,
      maxHand,
      charge,
      cd,
      config,
    });
  }
}
