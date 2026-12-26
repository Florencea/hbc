import { isAudioMuted } from "../fx/sound.js";

export const FORCED_SPECIAL_PRIORITY = [
  "COUNTER",
  "PURIFY",
  "BOMB",
  "WALL",
  "PIERCE",
];

export function createId() {
  return typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

export function getNextSelectedSkill(
  nextState,
  currentSkill,
  isHumanTurn = true,
) {
  if (!isHumanTurn) {
    return "NONE";
  }
  const incomingPlayer = nextState.players.find(
    (p) => p.id === nextState.activePlayerId,
  );
  if (!incomingPlayer) return "NONE";

  if (incomingPlayer.isForcedSpecial) {
    return (
      FORCED_SPECIAL_PRIORITY.find((sk) => incomingPlayer.hand[sk] > 0) ??
      "NONE"
    );
  }
  if (currentSkill !== "NONE" && incomingPlayer.hand[currentSkill] <= 0) {
    return "NONE";
  }
  return currentSkill;
}

export function clearTransientFxState(state) {
  state.flippingCoords = new Set();
  state.poppingCoord = null;
  state.isScreenShaking = false;
  state.screenFlash = null;
  state.floatingTexts = [];
  state.blastWaves = [];
  state.auraPulses = [];
  state.shieldRipples = [];
  state.pierceStrikes = [];
  state.abyssVortices = [];
  state.pioneerBridges = [];
}

export function createInitialAppState(initialGame) {
  return {
    selectedPreset: "CROSSROADS",
    gameState: initialGame.state,
    selectedSkill: "NONE",
    isGodMode: true,
    gameMode: "PVE",
    isAiPlaying: true,
    aiSpeed: "NORMAL",
    aiDifficulty: "MEDIUM",
    showGameOverModal: false,
    isMuted: isAudioMuted(),
    eventLogs: initialGame.events,
    toast: null,
    toastSeq: 0,
    hoveredCoord: null,
    recordedTurns: 0,
    isReplayMode: false,
    replaySession: null,
    replayIndex: -1,
    isReplayAutoPlaying: false,
    replaySpeed: "1x",
    replayViewerId: null,
    isExportModalOpen: false,
    isImportModalOpen: false,
    isAnimating: false,
    intermediateBoard: null,
    flippingCoords: new Set(),
    poppingCoord: null,
    isScreenShaking: false,
    screenFlash: null,
    floatingTexts: [],
    blastWaves: [],
    auraPulses: [],
    shieldRipples: [],
    pierceStrikes: [],
    abyssVortices: [],
    pioneerBridges: [],
  };
}
