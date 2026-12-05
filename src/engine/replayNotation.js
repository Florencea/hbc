/**
 * Converts a 0-indexed coordinate into an algebraic string (e.g. {x: 0, y: 0} -> "A1", {x: 7, y: 7} -> "H8").
 * Board columns are mapped A-P for 16x16, rows are 1-indexed (1-16).
 */
export function coordToAlgebraic(coord) {
  const colChar = String.fromCodePoint(65 + coord.x);
  const rowNum = coord.y + 1;
  return `${colChar}${rowNum.toString()}`;
}

/**
 * Parses an algebraic coordinate string (e.g. "H8", "a1", "P16") into a 0-indexed Coord.
 */
export function algebraicToCoord(algebraic) {
  const trimmed = algebraic.trim().toUpperCase();
  const match = /^([A-P])([1-9]|1[0-6])$/u.exec(trimmed);
  if (
    match?.[1] === undefined ||
    match[1] === "" ||
    match[2] === undefined ||
    match[2] === ""
  ) {
    throw new Error(`Invalid algebraic coordinate: "${algebraic}"`);
  }
  const col = (match[1].codePointAt(0) ?? 65) - 65;
  const row = Math.trunc(Number(match[2])) - 1;
  return { x: col, y: row };
}

function summarizeActionEvents(events) {
  const summary = {
    totalFlips: 0,
    wallBlocks: 0,
    penetrations: 0,
    bombDetonations: 0,
    bombAffected: 0,
    counterTriggers: 0,
    counterReversed: 0,
    purifyPulses: 0,
    purifyAffected: 0,
    isPioneer: false,
  };

  for (const ev of events) {
    switch (ev.type) {
      case "FLIP_BATCH":
        summary.totalFlips += ev.coords.length;
        break;
      case "RAYCAST_BLOCKED":
        summary.wallBlocks += 1;
        break;
      case "PIECE_REVEALED":
        if (ev.reason === "PENETRATE") summary.penetrations += 1;
        break;
      case "BOMB_TRIGGERED":
        summary.bombDetonations += 1;
        summary.bombAffected += ev.blastCoords.length;
        break;
      case "COUNTER_TRIGGERED":
        summary.counterTriggers += 1;
        summary.counterReversed += ev.reversedCoords.length;
        break;
      case "PURIFY_PULSE":
        summary.purifyPulses += 1;
        summary.purifyAffected += ev.affectedCoords.length;
        break;
      case "PIONEER_PLACED":
        summary.isPioneer = true;
        break;
      default:
        break;
    }
  }

  return summary;
}

function buildEventAnnotations(summary) {
  const annotations = [];
  if (summary.isPioneer) annotations.push("pioneer:1");
  if (summary.totalFlips > 0) {
    annotations.push(`flips:${summary.totalFlips.toString()}`);
  }
  if (summary.wallBlocks > 0) {
    annotations.push(`block:${summary.wallBlocks.toString()}`);
  }
  if (summary.penetrations > 0) {
    annotations.push(`penetrate:${summary.penetrations.toString()}`);
  }
  if (summary.bombDetonations > 0) {
    annotations.push(
      `bomb:${summary.bombDetonations.toString()}(${summary.bombAffected.toString()})`,
    );
  }
  if (summary.counterTriggers > 0) {
    annotations.push(
      `counter:${summary.counterTriggers.toString()}(${summary.counterReversed.toString()})`,
    );
  }
  if (summary.purifyPulses > 0) {
    annotations.push(
      `purify:${summary.purifyPulses.toString()}(${summary.purifyAffected.toString()})`,
    );
  }
  return annotations;
}

/**
 * Formats a game action and resulting events into an HBC-PGN notation string.
 * Example: "1. P1:H8[NONE] {flips:2}" or "2. P2:PASS"
 */
export function formatActionNotation(action, events, moveNumber) {
  const prefix = moveNumber === undefined ? "" : `${moveNumber.toString()}. `;

  if (action.type === "PASS_TURN") {
    return `${prefix}P${action.playerId.toString()}:PASS`;
  }

  const coordStr = coordToAlgebraic(action.coord);
  const skill = action.skillType ?? "NONE";
  const baseNotation = `${prefix}P${action.playerId.toString()}:${coordStr}[${skill}]`;
  const annotations = buildEventAnnotations(summarizeActionEvents(events));

  if (annotations.length > 0) {
    return `${baseNotation} {${annotations.join(",")}}`;
  }
  return baseNotation;
}

function formatResult(metadata) {
  if (!metadata.isGameOver) {
    return "*";
  }
  if (metadata.winnerTeamId === 1) {
    return "1-0";
  }
  if (metadata.winnerTeamId === 2) {
    return "0-1";
  }
  return "1/2-1/2";
}

/**
 * Serializes match history into standard HBC-PGN format.
 */
export function serializeToHbcPgn(history) {
  const meta = history.metadata;
  const p1Name = meta.players.find((p) => p.teamId === 1)?.name ?? "Black";
  const p2Name = meta.players.find((p) => p.teamId === 2)?.name ?? "White";

  const headers = [
    `[Event "HBC Strategic Match"]`,
    `[Site "HBC Headless Engine"]`,
    `[Date "${meta.date.split("T")[0] ?? meta.date}"]`,
    `[Round "1"]`,
    `[MapPreset "${meta.mapPreset}"]`,
    `[BoardSize "${meta.boardSize.toString()}"]`,
    `[Team1 "${p1Name}"]`,
    `[Team2 "${p2Name}"]`,
    `[Result "${formatResult(meta)}"]`,
    `[TotalTurns "${meta.totalTurns.toString()}"]`,
  ];

  const moveTexts = history.steps.map((step) => step.notation);

  return `${headers.join("\n")}\n\n${moveTexts.join(" ")}\n`;
}

function splitPgnSections(pgnString) {
  const headers = {};
  const lines = pgnString.split(/\r?\n/u);
  const bodyLines = [];
  let inHeaders = true;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inHeaders) {
      bodyLines.push(line);
      continue;
    }

    if (trimmed.startsWith("[")) {
      const headerMatch = /^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]\s*$/u.exec(
        trimmed,
      );
      if (
        headerMatch?.[1] !== undefined &&
        headerMatch[1] !== "" &&
        headerMatch[2] !== undefined
      ) {
        headers[headerMatch[1]] = headerMatch[2];
      }
    } else if (trimmed === "") {
      inHeaders = false;
    } else {
      inHeaders = false;
      bodyLines.push(line);
    }
  }

  return { headers, moveBody: bodyLines.join("\n") };
}

function normalizePgnSkill(skillRaw) {
  if (
    skillRaw === "WALL" ||
    skillRaw === "PIERCE" ||
    skillRaw === "BOMB" ||
    skillRaw === "PURIFY" ||
    skillRaw === "COUNTER"
  ) {
    return skillRaw;
  }
  return "NONE";
}

function parsePgnActions(moveBody) {
  const tokenRegex =
    /(?:(\d+)\.\s*)?P(\d+):([A-Za-z](?:1[0-6]|[1-9])|PASS)(?:\[([A-Z]+)\])?(?:\s*\{[^}]*\})?/giu;
  const actions = [];

  for (const tokenMatch of moveBody.matchAll(tokenRegex)) {
    const playerId = Math.trunc(Number(tokenMatch[2] ?? "1"));
    const target = tokenMatch[3]?.toUpperCase();
    const skillRaw = tokenMatch[4]?.toUpperCase();

    if (target === "PASS") {
      actions.push({ type: "PASS_TURN", playerId });
    } else if (target !== undefined && target !== "") {
      actions.push({
        type: "PLACE_PIECE",
        playerId,
        coord: algebraicToCoord(target),
        skillType: normalizePgnSkill(skillRaw),
      });
    }
  }

  return actions;
}

/**
 * Parses an HBC-PGN string into tag headers and an ordered list of actions.
 */
export function parseHbcPgn(pgnString) {
  const { headers, moveBody } = splitPgnSections(pgnString);

  const mapPresetRaw = headers.MapPreset;
  const mapPreset =
    mapPresetRaw === "CROSSROADS" ||
    mapPresetRaw === "ARCHIPELAGO" ||
    mapPresetRaw === "TRENCHES"
      ? mapPresetRaw
      : "CROSSROADS";

  const boardSizeRaw = headers.BoardSize;
  const boardSize =
    boardSizeRaw === undefined || boardSizeRaw === ""
      ? 16
      : Math.trunc(Number(boardSizeRaw));

  return {
    headers,
    mapPreset,
    boardSize,
    actions: parsePgnActions(moveBody),
  };
}
