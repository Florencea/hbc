import { createLinearGradient, toCellPercent } from "./boardOverlayVectors.js";
import { el, svgEl } from "./dom.js";

const EMBER_DIRECTIONS = [
  { dx: 0, dy: -42 },
  { dx: 30, dy: -30 },
  { dx: 42, dy: 0 },
  { dx: 30, dy: 30 },
  { dx: 0, dy: 42 },
  { dx: -30, dy: 30 },
  { dx: -42, dy: 0 },
  { dx: -30, dy: -30 },
];

const STARDUST_OFFSETS = [
  { x: -28, y: -10, delay: "0ms" },
  { x: 26, y: -15, delay: "80ms" },
  { x: -14, y: 22, delay: "160ms" },
  { x: 18, y: 20, delay: "120ms" },
  { x: 0, y: -30, delay: "40ms" },
  { x: -32, y: 12, delay: "200ms" },
];

export function buildPierceNode(pierce, boardSize) {
  const centerX = toCellPercent(pierce.coord.x, boardSize);
  const centerY = toCellPercent(pierce.coord.y, boardSize);
  const sizePercent = (100 / boardSize) * 2.8;
  const gradId = `lance-grad-${pierce.id}`;
  const grad = createLinearGradient(gradId, [
    { offset: "0%", "stop-color": "#ffffff" },
    { offset: "50%", "stop-color": "#38bdf8" },
    { offset: "100%", "stop-color": "#0284c7" },
  ]);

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
    el("div", { className: "fx-pierce-ring" }),
    svgEl(
      "svg",
      {
        viewBox: "0 0 100 100",
        className: "fx-pierce-lance",
        "aria-hidden": "true",
      },
      svgEl("defs", null, grad),
      svgEl("polygon", {
        points: "50,2 62,38 98,50 62,62 50,98 38,62 2,50 38,38",
        fill: `url(#${gradId})`,
        stroke: "#e0f2fe",
        "stroke-width": "2",
      }),
      svgEl("circle", { cx: "50", cy: "50", r: "7", fill: "#ffffff" }),
    ),
  );
}

export function buildBlastNode(blast, boardSize) {
  const centerX = toCellPercent(blast.center.x, boardSize);
  const centerY = toCellPercent(blast.center.y, boardSize);
  const sizePercent = (100 / boardSize) * 3.4;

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
    el("div", { className: "fx-bomb-shock" }),
    svgEl(
      "svg",
      {
        viewBox: "0 0 120 120",
        className: "fx-blast-ring",
        "aria-hidden": "true",
      },
      svgEl("circle", {
        cx: "60",
        cy: "60",
        r: "52",
        fill: "none",
        stroke: "#f97316",
        "stroke-width": "3",
        "stroke-dasharray": "8 6",
        opacity: "0.85",
      }),
    ),
    el("div", { className: "fx-bomb-core" }),
    ...EMBER_DIRECTIONS.map((dir) =>
      el("div", {
        className: "fx-ember",
        cssVars: { "--dx": `${dir.dx}px`, "--dy": `${dir.dy}px` },
      }),
    ),
  );
}

function buildAuraMandalaSvg(gradId) {
  const grad = createLinearGradient(gradId, [
    { offset: "0%", "stop-color": "#fef08a", "stop-opacity": "0.9" },
    { offset: "50%", "stop-color": "#fbbf24", "stop-opacity": "0.75" },
    { offset: "100%", "stop-color": "#d97706", "stop-opacity": "0.6" },
  ]);
  const squareAttrs = {
    x: "32",
    y: "32",
    width: "36",
    height: "36",
    fill: "none",
    stroke: "#fef08a",
    "stroke-width": "2",
  };

  return svgEl(
    "svg",
    {
      viewBox: "0 0 100 100",
      className: "fx-purify-mandala",
      "aria-hidden": "true",
    },
    svgEl("defs", null, grad),
    svgEl("circle", {
      cx: "50",
      cy: "50",
      r: "44",
      fill: "none",
      stroke: `url(#${gradId})`,
      "stroke-width": "2.5",
      "stroke-dasharray": "6 3",
    }),
    svgEl("circle", {
      cx: "50",
      cy: "50",
      r: "30",
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": "1.5",
      opacity: "0.8",
    }),
    svgEl("rect", squareAttrs),
    svgEl("rect", { ...squareAttrs, transform: "rotate(45 50 50)" }),
    svgEl("circle", { cx: "50", cy: "50", r: "10", fill: "#ffffff" }),
  );
}

export function buildAuraNode(aura, boardSize) {
  const centerX = toCellPercent(aura.center.x, boardSize);
  const centerY = toCellPercent(aura.center.y, boardSize);
  const sizePercent = (100 / boardSize) * 3.4;
  const gradId = `purify-grad-${aura.id}`;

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
    el("div", { className: "fx-aura-pulse" }),
    buildAuraMandalaSvg(gradId),
    ...STARDUST_OFFSETS.map((pt) =>
      el("div", {
        className: "fx-stardust",
        cssVars: {
          "--dx": `${pt.x}px`,
          "--dy": `${pt.y}px`,
          "--fx-delay": pt.delay,
        },
      }),
    ),
  );
}
