import {
  playBlockSound,
  playBombSound,
  playCounterSound,
  playFlipSound,
  playGameOverSound,
  playPierceSound,
  playPlaceSound,
  playPurifySound,
} from "./sound.js";

const defaultDelay = async (ms) => {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

async function handlePiecePlaced(event, handlers, delay) {
  handlers.onPiecePlaced?.(event.coord, event.piece);
  playPlaceSound();
  await delay(100);
}

async function handlePioneerPlaced(event, handlers, delay) {
  handlers.onPioneerPlaced?.(event.coord, event.piece);
  playPlaceSound();
  await delay(150);
}

async function handleRaycastBlocked(event, handlers, delay) {
  const wallCoord = event.wallPos ?? event.coord;
  handlers.onRaycastBlocked?.(wallCoord);
  handlers.onAddFloatingText?.("翡翠城壁 格擋！", wallCoord, "blocked");
  playBlockSound();
  await delay(500);
}

async function handlePieceRevealed(event, handlers, delay) {
  handlers.onPieceRevealed?.(event.coord, event.skillType, event.reason);
  if (event.skillType === "PIERCE") {
    handlers.onPierceTriggered?.(event.coord);
    handlers.onAddFloatingText?.("天空守望者 貫穿！", event.coord, "pierce");
    playPierceSound();
    await delay(450);
  }
}

async function handleFlipBatch(event, handlers, delay) {
  const playBatchFlipStep = async (index) => {
    if (index >= event.coords.length) return;
    const coord = event.coords[index];
    if (coord !== undefined) {
      handlers.onPieceFlip?.(coord, event.toTeamId);
      playFlipSound();
      await delay(70);
    }
    await playBatchFlipStep(index + 1);
  };
  await playBatchFlipStep(0);
}

async function handleCounterTriggered(event, handlers, delay) {
  handlers.onTriggerScreenFlash?.("purple", 350);
  // Hitstop
  await delay(180);

  handlers.onCounterTriggered?.(
    event.coord,
    event.reversedCoords,
    event.defenderTeamId,
  );
  handlers.onAddFloatingText?.("深淵復仇者 反擊！", event.coord, "counter");
  playCounterSound();
  await delay(520);
}

async function handleBombTriggered(event, handlers, delay) {
  handlers.onTriggerScreenShake?.(350);
  handlers.onBombTriggered?.(event.coord, event.blastCoords, event.teamId);
  handlers.onAddFloatingText?.("殺戮盛宴 引爆！", event.coord, "bomb");
  playBombSound();
  await delay(650);
}

async function handlePurifyPulse(event, handlers, delay) {
  handlers.onPurifyPulse?.(
    event.coord,
    event.affectedCoords,
    event.teamId,
    event.remainingDuration,
  );
  handlers.onAddFloatingText?.("救贖之光 淨化！", event.coord, "purify");
  playPurifySound();
  await delay(650);
}

async function handleGameOver(event, handlers, delay) {
  handlers.onGameOver?.(event.winnerTeamId);
  playGameOverSound();
  await delay(200);
}

const EVENT_HANDLERS = {
  PIECE_PLACED: handlePiecePlaced,
  PIONEER_PLACED: handlePioneerPlaced,
  RAYCAST_BLOCKED: handleRaycastBlocked,
  PIECE_REVEALED: handlePieceRevealed,
  FLIP_BATCH: handleFlipBatch,
  COUNTER_TRIGGERED: handleCounterTriggered,
  BOMB_TRIGGERED: handleBombTriggered,
  PURIFY_PULSE: handlePurifyPulse,
  GAME_OVER: handleGameOver,
};

async function playEventStep(event, handlers, delay) {
  if (Object.hasOwn(EVENT_HANDLERS, event.type)) {
    await EVENT_HANDLERS[event.type](event, handlers, delay);
  }
}

/**
 * Executes a sequence of game events with choreographed animation delays,
 * visual callbacks, and synchronized audio playback.
 */
export async function playEvents(events, handlers) {
  const delay = handlers.delayFn ?? defaultDelay;

  const playNext = async (index) => {
    if (index >= events.length) return;
    const event = events[index];
    if (event !== undefined) {
      await playEventStep(event, handlers, delay);
    }
    await playNext(index + 1);
  };

  await playNext(0);
}
