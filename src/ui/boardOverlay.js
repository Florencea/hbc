import {
  buildAuraNode,
  buildBlastNode,
  buildPierceNode,
} from "./boardOverlayEffects.js";
import {
  buildAbyssNode,
  buildBridgeNode,
  buildShieldNode,
} from "./boardOverlayVectors.js";
import { el } from "./dom.js";

function syncKeyedLayer(container, map, items, createNode) {
  const activeIds = new Set();
  for (const item of items) {
    activeIds.add(item.id);
    if (!map.has(item.id)) {
      const node = createNode(item);
      map.set(item.id, node);
      container.append(node);
    }
  }
  for (const [id, node] of map.entries()) {
    if (!activeIds.has(id)) {
      node.remove();
      map.delete(id);
    }
  }
}

export function createBoardOverlay() {
  const element = el("div", {
    className: "board-overlay",
    "aria-hidden": "true",
  });

  const maps = {
    bridges: new Map(),
    abyss: new Map(),
    shields: new Map(),
    pierce: new Map(),
    blasts: new Map(),
    auras: new Map(),
  };

  function update(vm) {
    const { boardSize } = vm;
    syncKeyedLayer(element, maps.bridges, vm.pioneerBridges, (b) =>
      buildBridgeNode(b, boardSize),
    );
    syncKeyedLayer(element, maps.abyss, vm.abyssVortices, (v) =>
      buildAbyssNode(v, boardSize),
    );
    syncKeyedLayer(element, maps.shields, vm.shieldRipples, (r) =>
      buildShieldNode(r, boardSize),
    );
    syncKeyedLayer(element, maps.pierce, vm.pierceStrikes, (p) =>
      buildPierceNode(p, boardSize),
    );
    syncKeyedLayer(element, maps.blasts, vm.blastWaves, (b) =>
      buildBlastNode(b, boardSize),
    );
    syncKeyedLayer(element, maps.auras, vm.auraPulses, (a) =>
      buildAuraNode(a, boardSize),
    );
  }

  return { element, update };
}
