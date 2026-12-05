import { createBoardOverlay } from "./boardOverlay.js";
import { el, setCssVar, setData } from "./dom.js";
import { createFloatingCombatText } from "./floatingCombatText.js";
import { createCellRef, updateBoardCell } from "./gameBoardCells.js";

function buildBoardGrid(gridEl, size, stateRef, actions, signal) {
  setCssVar(gridEl, "--board-size", size);
  const cellRefs = [];
  const frag = document.createDocumentFragment();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ref = createCellRef({ x, y }, stateRef, actions, signal);
      frag.append(ref.button);
      cellRefs.push(ref);
    }
  }

  gridEl.replaceChildren(frag);
  return cellRefs;
}

function buildBoardElements(overlay, combatText, actions, signal) {
  const gridEl = el("div", {
    className: "board-grid",
    role: "grid",
    "aria-label": "16x16 黑白棋盤面",
    signal,
    on: {
      mouseleave: () => {
        actions.setHoveredCoord(null);
      },
    },
  });
  const stageEl = el(
    "div",
    { className: "board-stage" },
    overlay.element,
    combatText.element,
    gridEl,
  );
  const frameEl = el("div", { className: "board-frame" }, stageEl);
  return { gridEl, frameEl };
}

export function createGameBoard(actions, signal) {
  const overlay = createBoardOverlay();
  const combatText = createFloatingCombatText();
  const { gridEl, frameEl } = buildBoardElements(
    overlay,
    combatText,
    actions,
    signal,
  );
  const stateRef = { latestVm: null };
  let builtSize = 0;
  let cellRefs = [];

  function update(vm) {
    stateRef.latestVm = vm;
    const size = vm.gameState.size;
    if (builtSize !== size) {
      builtSize = size;
      cellRefs = buildBoardGrid(gridEl, size, stateRef, actions, signal);
    }

    setData(frameEl, "shaking", vm.isScreenShaking ? "true" : "false");
    overlay.update({
      boardSize: size,
      blastWaves: vm.blastWaves,
      auraPulses: vm.auraPulses,
      shieldRipples: vm.shieldRipples,
      pierceStrikes: vm.pierceStrikes,
      abyssVortices: vm.abyssVortices,
      pioneerBridges: vm.pioneerBridges,
    });
    combatText.update(vm.floatingTexts, size);

    const dropTeam = vm.gameMode === "PVE" ? 1 : vm.activePlayerTeamId;
    for (const ref of cellRefs) {
      updateBoardCell(ref, vm, dropTeam);
    }
  }

  return { element: frameEl, update };
}
