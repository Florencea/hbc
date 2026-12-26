import { createBoardOverlay } from "./boardOverlay.js";
import { el, setCssVar, setData } from "./dom.js";
import { createFloatingCombatText } from "./floatingCombatText.js";
import { createCellRef, updateBoardCell } from "./gameBoardCells.js";

function readCellCoordFromEvent(event, gridEl) {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const cellBtn = target.closest(".board-cell");
  if (!cellBtn || !gridEl.contains(cellBtn)) return null;
  const x = Number(cellBtn.dataset.x);
  const y = Number(cellBtn.dataset.y);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  return { x, y, key: `${x},${y}` };
}

function buildBoardGrid(gridEl, size) {
  setCssVar(gridEl, "--board-size", size);
  const cellRefs = [];
  const frag = document.createDocumentFragment();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ref = createCellRef({ x, y });
      frag.append(ref.button);
      cellRefs.push(ref);
    }
  }

  gridEl.replaceChildren(frag);
  return cellRefs;
}

function buildBoardElements(overlay, combatText, stateRef, actions, signal) {
  const gridEl = el("div", {
    className: "board-grid",
    role: "grid",
    "aria-label": "16x16 黑白棋盤面",
    signal,
    on: {
      pointerover: (event) => {
        const vm = stateRef.latestVm;
        if (!vm || vm.isAnimating || vm.isCurrentPlayerAi) return;
        const cell = readCellCoordFromEvent(event, gridEl);
        if (cell && vm.standardMoveSet.has(cell.key)) {
          actions.setHoveredCoord({ x: cell.x, y: cell.y });
        } else if (vm.hoveredCoord !== null) {
          actions.setHoveredCoord(null);
        }
      },
      mouseleave: () => {
        actions.setHoveredCoord(null);
      },
      click: (event) => {
        const cell = readCellCoordFromEvent(event, gridEl);
        if (!cell) return;
        actions.setHoveredCoord(null);
        actions.onCellClick({ x: cell.x, y: cell.y });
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
  const stateRef = { latestVm: null };
  const { gridEl, frameEl } = buildBoardElements(
    overlay,
    combatText,
    stateRef,
    actions,
    signal,
  );
  let builtSize = 0;
  let cellRefs = [];

  function update(vm) {
    stateRef.latestVm = vm;
    const size = vm.gameState.size;
    if (builtSize !== size) {
      builtSize = size;
      cellRefs = buildBoardGrid(gridEl, size);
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
