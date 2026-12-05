import { z } from "zod";

export {
  coordToAlgebraic,
  algebraicToCoord,
  formatActionNotation,
  serializeToHbcPgn,
  parseHbcPgn,
} from "./replayNotation.js";
export {
  replayMatchActions,
  createReplaySession,
  createMatchTracker,
} from "./replaySession.js";

const INFINITY_TOKEN = "__HBC_INFINITY__";

function jsonInfinityReplacer(_key, value) {
  if (value === Infinity) {
    return INFINITY_TOKEN;
  }
  return value;
}

function jsonInfinityReviver(key, value) {
  if (value === INFINITY_TOKEN) {
    return Infinity;
  }
  if (key === "NONE" && value === null) {
    return Infinity;
  }
  return value;
}

/**
 * Serializes match history to a structured JSON string with full state snapshots.
 */
export function serializeMatchHistoryToJson(history) {
  return JSON.stringify(history, jsonInfinityReplacer, 2);
}

const MatchMetadataSchema = z.object({
  id: z.string(),
  date: z.string(),
  mapPreset: z.enum(["CROSSROADS", "ARCHIPELAGO", "TRENCHES"]),
  boardSize: z.number(),
  players: z.array(
    z.object({
      id: z.number(),
      teamId: z.number(),
      name: z.string(),
    }),
  ),
  winnerTeamId: z.number().nullable(),
  totalTurns: z.number(),
  isGameOver: z.boolean(),
});

const MatchStepRecordSchema = z.object({
  stepIndex: z.number(),
  turnNumber: z.number(),
  playerId: z.number(),
  action: z.custom(
    (val) => typeof val === "object" && val !== null && "type" in val,
  ),
  events: z.array(
    z.custom((val) => typeof val === "object" && val !== null && "type" in val),
  ),
  notation: z.string(),
  stateSnapshot: z.custom(
    (val) => typeof val === "object" && val !== null && "board" in val,
  ),
});

const MatchHistorySchema = z.object({
  metadata: MatchMetadataSchema,
  initialState: z.custom(
    (val) => typeof val === "object" && val !== null && "board" in val,
  ),
  steps: z.array(MatchStepRecordSchema),
});

/**
 * Deserializes a JSON string back into a full MatchHistory object.
 */
export function deserializeMatchHistoryFromJson(jsonStr) {
  const parsed = JSON.parse(jsonStr, jsonInfinityReviver);
  const result = MatchHistorySchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("Invalid HBC match history JSON: missing required fields");
  }
  return result.data;
}
