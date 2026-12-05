import { el, svgEl } from "./dom.js";

export function toCellPercent(index, boardSize) {
  return ((index + 0.5) / boardSize) * 100;
}

export function createLinearGradient(id, stops) {
  return svgEl(
    "linearGradient",
    { id, x1: "0%", y1: "0%", x2: "100%", y2: "100%" },
    ...stops.map((stop) => svgEl("stop", stop)),
  );
}

function createGlowFilter(id, bounds, stdDeviation) {
  return svgEl(
    "filter",
    { id, ...bounds },
    svgEl("feGaussianBlur", { stdDeviation, result: "blur" }),
    svgEl(
      "feMerge",
      null,
      svgEl("feMergeNode", { in: "blur" }),
      svgEl("feMergeNode", { in: "SourceGraphic" }),
    ),
  );
}

export function buildBridgeNode(bridge, boardSize) {
  const x1 = toCellPercent(bridge.from.x, boardSize);
  const y1 = toCellPercent(bridge.from.y, boardSize);
  const x2 = toCellPercent(bridge.to.x, boardSize);
  const y2 = toCellPercent(bridge.to.y, boardSize);
  const gradId = `bridge-glow-${bridge.id}`;
  const filterId = `glow-filter-${bridge.id}`;

  const grad = createLinearGradient(gradId, [
    { offset: "0%", "stop-color": "#38bdf8", "stop-opacity": "0.9" },
    { offset: "50%", "stop-color": "#fbbf24", "stop-opacity": "1" },
    { offset: "100%", "stop-color": "#38bdf8", "stop-opacity": "0.9" },
  ]);
  const glow = createGlowFilter(
    filterId,
    { x: "-20%", y: "-20%", width: "140%", height: "140%" },
    "3",
  );

  return svgEl(
    "svg",
    { className: "board-overlay-svg", "aria-hidden": "true" },
    svgEl("defs", null, grad, glow),
    svgEl(
      "g",
      { className: "fx-bridge-pulse" },
      svgEl("line", {
        x1: `${x1}%`,
        y1: `${y1}%`,
        x2: `${x2}%`,
        y2: `${y2}%`,
        stroke: `url(#${gradId})`,
        "stroke-width": "3",
        "stroke-dasharray": "6 4",
        filter: `url(#${filterId})`,
      }),
    ),
  );
}

function buildAbyssRay(centerX, centerY, target, boardSize, filterId) {
  const x2 = toCellPercent(target.x, boardSize);
  const y2 = toCellPercent(target.y, boardSize);
  return svgEl(
    "g",
    null,
    svgEl("line", {
      x1: `${centerX}%`,
      y1: `${centerY}%`,
      x2: `${x2}%`,
      y2: `${y2}%`,
      stroke: "#a855f7",
      "stroke-width": "4",
      "stroke-dasharray": "14 6",
      className: "fx-abyss-lightning",
      filter: `url(#${filterId})`,
    }),
    svgEl("line", {
      x1: `${centerX}%`,
      y1: `${centerY}%`,
      x2: `${x2}%`,
      y2: `${y2}%`,
      stroke: "#ffffff",
      "stroke-width": "1.5",
      className: "fx-abyss-lightning",
    }),
  );
}

function buildAbyssRaysSvg(vortex, centerX, centerY, boardSize) {
  const filterId = `void-glow-${vortex.id}`;
  const filter = createGlowFilter(
    filterId,
    { x: "-30%", y: "-30%", width: "160%", height: "160%" },
    "4",
  );
  const rays = vortex.reversedCoords.map((rc) =>
    buildAbyssRay(centerX, centerY, rc, boardSize, filterId),
  );
  return svgEl(
    "svg",
    { className: "board-overlay-svg", "aria-hidden": "true" },
    svgEl("defs", null, filter),
    ...rays,
  );
}

export function buildAbyssNode(vortex, boardSize) {
  const centerX = toCellPercent(vortex.center.x, boardSize);
  const centerY = toCellPercent(vortex.center.y, boardSize);
  const sizePercent = (100 / boardSize) * 3.6;

  const children = [];
  if (vortex.reversedCoords.length > 0) {
    children.push(buildAbyssRaysSvg(vortex, centerX, centerY, boardSize));
  }
  children.push(
    el(
      "div",
      {
        className: "fx-anchor fx-abyss-singularity",
        cssVars: {
          "--fx-x": `${centerX}%`,
          "--fx-y": `${centerY}%`,
          "--fx-size": `${sizePercent}%`,
        },
      },
      el("div", { className: "fx-abyss-aura" }),
      el("div", { className: "fx-abyss-core" }),
    ),
  );
  return el("div", { className: "fx-abyss-wrap" }, ...children);
}

function buildShieldSvg(gradId) {
  const grad = createLinearGradient(gradId, [
    { offset: "0%", "stop-color": "#6ee7b7", "stop-opacity": "0.95" },
    { offset: "50%", "stop-color": "#10b981", "stop-opacity": "0.75" },
    { offset: "100%", "stop-color": "#047857", "stop-opacity": "0.85" },
  ]);
  return svgEl(
    "svg",
    {
      viewBox: "0 0 100 100",
      className: "fx-hex-shield",
      "aria-hidden": "true",
    },
    svgEl("defs", null, grad),
    svgEl("polygon", {
      points: "50,4 90,26 90,74 50,96 10,74 10,26",
      fill: `url(#${gradId})`,
      stroke: "#a7f3d0",
      "stroke-width": "3.5",
    }),
    svgEl("polygon", {
      points: "50,18 78,34 78,66 50,82 22,66 22,34",
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": "2",
      "stroke-dasharray": "4 2",
      opacity: "0.85",
    }),
    svgEl("line", {
      x1: "50",
      y1: "28",
      x2: "50",
      y2: "72",
      stroke: "#ffffff",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    }),
    svgEl("line", {
      x1: "28",
      y1: "50",
      x2: "72",
      y2: "50",
      stroke: "#ffffff",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
    }),
  );
}

export function buildShieldNode(ripple, boardSize) {
  const centerX = toCellPercent(ripple.coord.x, boardSize);
  const centerY = toCellPercent(ripple.coord.y, boardSize);
  const sizePercent = (100 / boardSize) * 2.5;
  const gradId = `hex-grad-${ripple.id}`;

  return el(
    "div",
    {
      className: "fx-anchor",
      cssVars: {
        "--fx-x": `${centerX}%`,
        "--fx-y": `${centerY}%`,
        "--fx-size": `${sizePercent}%`,
      },
    },
    buildShieldSvg(gradId),
    el("div", { className: "fx-shield-spark" }),
  );
}
