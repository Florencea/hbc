import { isWithinDropZone } from "../engine/map.js";
import { el, setBoolAttr, setData } from "./dom.js";
import { getPieceVisualState, SKILL_CONFIG } from "./gameUiConstants.js";

function buildPieceChildren(piece, isPreviewFlipped) {
  if (isPreviewFlipped) return [];
  const children = [];
  if (piece.teamId === 0) {
    children.push(
      el("span", { className: "piece-anchor", "aria-hidden": "true" }, "⚓"),
    );
  } else {
    const code = SKILL_CONFIG[piece.skillType].code;
    if (code) {
      children.push(
        el(
          "span",
          {
            className: "piece-skill-badge",
            dataset: { skill: piece.skillType },
          },
          code,
        ),
      );
    }
  }
  if (piece.skillType === "PURIFY" && piece.duration !== undefined) {
    children.push(
      el(
        "span",
        {
          className: "purify-duration-badge",
          "aria-label": `救贖之光剩餘 ${piece.duration} 回合`,
        },
        String(piece.duration),
      ),
    );
  }
  return children;
}

function updatePieceContent(ref, piece, vm, flags) {
  const { isPreviewFlipped, isFlipping, isPopping } = flags;
  const visual = getPieceVisualState(piece, {
    isPreviewFlipped,
    activePlayerTeamId: vm.activePlayerTeamId,
    viewerTeamId: vm.viewerTeamId,
  });
  const dur =
    !isPreviewFlipped &&
    piece.skillType === "PURIFY" &&
    piece.duration !== undefined
      ? piece.duration
      : "";
  const contentSig = `P:${visual.displayTeamId}:${visual.rimState}:${visual.isOwnHidden ? 1 : 0}:${visual.glowSkill}:${isPreviewFlipped ? "" : piece.skillType}:${piece.teamId}:${dur}:${isFlipping ? 1 : 0}:${isPopping ? 1 : 0}`;
  if (ref.lastSignature === contentSig) return;

  ref.lastSignature = contentSig;
  const pieceChildren = buildPieceChildren(piece, isPreviewFlipped);
  ref.button.replaceChildren(
    el(
      "div",
      {
        className: "board-piece",
        dataset: {
          team: visual.displayTeamId,
          rim: visual.rimState,
          ownHidden: visual.isOwnHidden ? "true" : "false",
          glowSkill: visual.glowSkill || undefined,
          flipping: isFlipping ? "true" : "false",
          popping: isPopping ? "true" : "false",
        },
      },
      ...pieceChildren,
    ),
  );
}

function updateEmptyCellContent(ref, vm, flags) {
  const { isPreviewPlacement, isStandardLegal, isPioneerLegal } = flags;
  if (isPreviewPlacement) {
    const contentSig = `G:${vm.activePlayerTeamId}`;
    if (ref.lastSignature === contentSig) return;
    ref.lastSignature = contentSig;
    ref.button.replaceChildren(
      el(
        "div",
        {
          className: "ghost-piece",
          dataset: { team: vm.activePlayerTeamId },
          "aria-hidden": "true",
        },
        "+",
      ),
    );
    return;
  }

  if (!vm.isAnimating && (isStandardLegal || isPioneerLegal)) {
    const isPioneer = !isStandardLegal && isPioneerLegal;
    const contentSig = `M:${vm.activePlayerTeamId}:${isPioneer ? 1 : 0}`;
    if (ref.lastSignature === contentSig) return;
    ref.lastSignature = contentSig;
    ref.button.replaceChildren(
      el("span", {
        className: "legal-marker",
        dataset: {
          team: vm.activePlayerTeamId,
          pioneer: isPioneer ? "true" : "false",
        },
        "aria-hidden": "true",
      }),
    );
    return;
  }

  if (ref.lastSignature !== "E") {
    ref.lastSignature = "E";
    ref.button.replaceChildren();
  }
}

export function createCellRef(coord, stateRef, actions, signal) {
  const { x, y } = coord;
  const colChar = String.fromCodePoint(65 + x);
  const cellLabel = `${colChar}${y + 1}`;
  const key = `${x},${y}`;

  const button = el("button", {
    type: "button",
    className: "board-cell",
    "aria-label": `棋格 ${cellLabel}`,
    dataset: {
      checker: (x + y) % 2 === 0 ? "even" : "odd",
    },
    signal,
    on: {
      mouseenter: () => {
        const vm = stateRef.latestVm;
        if (
          vm &&
          !vm.isAnimating &&
          !vm.isCurrentPlayerAi &&
          vm.standardMoveSet.has(key)
        ) {
          actions.setHoveredCoord(coord);
        }
      },
      mouseleave: () => {
        const vm = stateRef.latestVm;
        if (vm?.hoveredCoord?.x === x && vm.hoveredCoord.y === y) {
          actions.setHoveredCoord(null);
        }
      },
      click: () => {
        actions.setHoveredCoord(null);
        actions.onCellClick(coord);
      },
    },
  });

  return { x, y, key, button, lastSignature: "" };
}

export function updateBoardCell(ref, vm, dropTeam) {
  const { x, y, key, button } = ref;
  const piece = vm.currentBoard[y]?.[x] ?? null;
  const isStandardLegal = vm.standardMoveSet.has(key);
  const isPioneerLegal = vm.pioneerMoveSet.has(key);
  const isLegal = isStandardLegal || isPioneerLegal;
  const inDropZone =
    vm.gameState.isDropPhase &&
    vm.effectiveDropZone !== undefined &&
    isWithinDropZone({ x, y }, vm.effectiveDropZone);
  const disabled =
    vm.isAnimating ||
    vm.gameState.isGameOver ||
    (vm.gameMode === "PVE" && vm.gameState.activePlayerId === 2) ||
    (piece !== null && !isLegal);
  const dropZoneState = vm.gameState.isDropPhase
    ? inDropZone
      ? "in"
      : "out"
    : "";

  setData(button, "dropZone", dropZoneState);
  setData(button, "dropTeam", dropZoneState === "in" ? dropTeam : "");
  setData(button, "animating", vm.isAnimating ? "true" : "false");
  setData(button, "legal", isLegal ? "true" : "false");
  setData(button, "activeTeam", vm.activePlayerTeamId);
  setBoolAttr(button, "disabled", disabled);

  if (piece !== null) {
    updatePieceContent(ref, piece, vm, {
      isPreviewFlipped: !vm.isAnimating && vm.previewCapturedSet.has(key),
      isFlipping: vm.flippingCoords.has(key),
      isPopping: vm.poppingCoord?.x === x && vm.poppingCoord.y === y,
    });
    return;
  }

  const isHovered = vm.hoveredCoord?.x === x && vm.hoveredCoord.y === y;
  updateEmptyCellContent(ref, vm, {
    isPreviewPlacement: !vm.isAnimating && isHovered && isStandardLegal,
    isStandardLegal,
    isPioneerLegal,
  });
}
