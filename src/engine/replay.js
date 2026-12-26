import * as z from "zod/mini";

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

const MapPresetSchema = z.enum(["CROSSROADS", "ARCHIPELAGO", "TRENCHES"]);
const SkillTypeSchema = z.enum([
  "NONE",
  "WALL",
  "PIERCE",
  "BOMB",
  "PURIFY",
  "COUNTER",
]);

const NonNegativeIntSchema = z.int().check(z.refine((n) => n >= 0));
const InfinityOrNonNegativeIntSchema = z.custom(
  (val) =>
    val === Infinity ||
    (typeof val === "number" && Number.isInteger(val) && val >= 0),
);

const CoordSchema = z.object({
  x: NonNegativeIntSchema,
  y: NonNegativeIntSchema,
});

const PieceSchema = z.object({
  teamId: NonNegativeIntSchema,
  playerId: NonNegativeIntSchema,
  skillType: SkillTypeSchema,
  isRevealed: z.boolean(),
  duration: z.optional(NonNegativeIntSchema),
});

const DropZoneSchema = z.object({
  center: CoordSchema,
  radius: NonNegativeIntSchema,
});

const HandRecordSchema = z.object({
  NONE: InfinityOrNonNegativeIntSchema,
  WALL: NonNegativeIntSchema,
  PIERCE: NonNegativeIntSchema,
  BOMB: NonNegativeIntSchema,
  PURIFY: NonNegativeIntSchema,
  COUNTER: NonNegativeIntSchema,
});

const ChargeRecordSchema = z.object({
  NONE: NonNegativeIntSchema,
  WALL: NonNegativeIntSchema,
  PIERCE: NonNegativeIntSchema,
  BOMB: NonNegativeIntSchema,
  PURIFY: NonNegativeIntSchema,
  COUNTER: NonNegativeIntSchema,
});

const PlayerSchema = z.object({
  id: z.int(),
  teamId: NonNegativeIntSchema,
  name: z.string(),
  hand: HandRecordSchema,
  charge: ChargeRecordSchema,
  isForcedSpecial: z.boolean(),
  dropZone: z.optional(DropZoneSchema),
});

function hasValidBoardDimensions(state) {
  return (
    state.size > 0 &&
    state.board.length === state.size &&
    state.board.every((row) => row.length === state.size)
  );
}

const GameStateSchema = z
  .object({
    board: z.array(z.array(z.nullable(PieceSchema))),
    size: NonNegativeIntSchema,
    currentTurn: z.int(),
    activePlayerId: z.int(),
    players: z.array(PlayerSchema),
    isGameOver: z.boolean(),
    winnerTeamId: z.nullable(z.int()),
    mapPreset: MapPresetSchema,
    isDropPhase: z.boolean(),
    dropTurnsRemaining: NonNegativeIntSchema,
    consecutivePasses: z.optional(NonNegativeIntSchema),
  })
  .check(z.refine(hasValidBoardDimensions));

const ActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PLACE_PIECE"),
    playerId: z.int(),
    coord: CoordSchema,
    skillType: z.optional(SkillTypeSchema),
  }),
  z.object({
    type: z.literal("PASS_TURN"),
    playerId: z.int(),
  }),
]);

const EventSchema = z.looseObject({
  type: z.string(),
});

const MatchMetadataSchema = z.object({
  id: z.string(),
  date: z.string(),
  mapPreset: MapPresetSchema,
  boardSize: NonNegativeIntSchema,
  players: z.array(
    z.object({
      id: z.int(),
      teamId: NonNegativeIntSchema,
      name: z.string(),
    }),
  ),
  winnerTeamId: z.nullable(z.int()),
  totalTurns: NonNegativeIntSchema,
  isGameOver: z.boolean(),
});

const MatchStepRecordSchema = z.object({
  stepIndex: NonNegativeIntSchema,
  turnNumber: z.int(),
  playerId: z.int(),
  action: ActionSchema,
  events: z.array(EventSchema),
  notation: z.string(),
  stateSnapshot: GameStateSchema,
});

const MatchHistorySchema = z.object({
  metadata: MatchMetadataSchema,
  initialState: GameStateSchema,
  steps: z.array(MatchStepRecordSchema),
});

/**
 * Deserializes a JSON string back into a validated MatchHistory object.
 */
export function deserializeMatchHistoryFromJson(jsonStr) {
  const parsed = JSON.parse(jsonStr, jsonInfinityReviver);
  const result = MatchHistorySchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("Invalid HBC match history JSON: missing required fields");
  }
  return result.data;
}
