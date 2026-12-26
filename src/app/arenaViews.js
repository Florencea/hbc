import { el } from "../ui/dom.js";
import { createEventLogPanel } from "../ui/eventLogPanel.js";
import { createGameBoard } from "../ui/gameBoard.js";
import { createMatchTelemetryCard } from "../ui/matchTelemetryCard.js";
import { createPlayerCard } from "../ui/playerCard.js";

export function createArenaViews({ state, match, render }, signal) {
  const onSelectSkill = (skill) => {
    state.selectedSkill = skill;
    render();
  };

  const player1Card = createPlayerCard(1, { onSelectSkill }, signal);
  const player2Card = createPlayerCard(2, { onSelectSkill }, signal);

  const gameBoard = createGameBoard(
    {
      setHoveredCoord: (coord) => {
        const same =
          state.hoveredCoord?.x === coord?.x &&
          state.hoveredCoord?.y === coord?.y;
        if (same) return;
        state.hoveredCoord = coord;
        render();
      },
      onCellClick: match.handleCellClick,
    },
    signal,
  );

  const telemetryCard = createMatchTelemetryCard(
    {
      onPassTurn: match.handlePassTurn,
      setAiDifficulty: (diff) => {
        state.aiDifficulty = diff;
        render();
      },
    },
    signal,
  );

  const eventLogPanel = createEventLogPanel();

  return {
    player1Card,
    player2Card,
    gameBoard,
    telemetryCard,
    eventLogPanel,
  };
}

export function buildAppShell(chromeViews, arenaViews) {
  return el(
    "div",
    { className: "app-shell" },
    el(
      "a",
      { href: "#main-heading", className: "skip-link visually-hidden" },
      "跳至主內容",
    ),
    chromeViews.toastHost.element,
    chromeViews.screenFlashEl,
    chromeViews.gameOverModal.element,
    chromeViews.exportModal.element,
    chromeViews.importModal.element,
    chromeViews.gameHeader.element,
    el(
      "main",
      null,
      chromeViews.mapPresetBar.element,
      chromeViews.replayControls.element,
      chromeViews.statusBar.element,
      el(
        "div",
        { className: "arena-grid app-container" },
        el(
          "aside",
          { className: "arena-sidebar", "aria-label": "第一隊資訊" },
          arenaViews.player1Card.element,
        ),
        el("div", { className: "arena-center" }, arenaViews.gameBoard.element),
        el(
          "aside",
          { className: "arena-sidebar", "aria-label": "第二隊與對局資訊" },
          arenaViews.player2Card.element,
          arenaViews.telemetryCard.element,
          arenaViews.eventLogPanel.element,
        ),
      ),
    ),
  );
}

function updatePlayerCards(views, state, derived) {
  views.player1Card.update({
    player: derived.player1,
    isActive:
      derived.effectiveDisplayedState.activePlayerId ===
      (derived.player1?.id ?? 1),
    isAi: derived.isPlayer1Ai,
    isGodMode: state.isGodMode,
    specialsCount: derived.player1SpecialsCount,
    boardPieceCount: derived.team1Count,
    isAnimating: state.isAnimating,
    effectiveSkill: derived.effectiveSkill,
    gameMode: state.gameMode,
    aiDifficulty: state.aiDifficulty,
  });

  views.player2Card.update({
    player: derived.player2,
    isActive:
      derived.effectiveDisplayedState.activePlayerId ===
      (derived.player2?.id ?? 2),
    isAi: derived.isPlayer2Ai,
    isGodMode: state.isGodMode,
    specialsCount: derived.player2SpecialsCount,
    boardPieceCount: derived.team2Count,
    isAnimating: state.isAnimating,
    effectiveSkill: derived.effectiveSkill,
    gameMode: state.gameMode,
    aiDifficulty: state.aiDifficulty,
  });
}

function updateBoardView(views, state, derived) {
  views.gameBoard.update({
    gameState: state.gameState,
    currentBoard: derived.currentBoard,
    activePlayerTeamId: derived.activePlayer?.teamId ?? 1,
    viewerTeamId: derived.viewerTeamId,
    isAnimating: state.isAnimating,
    isScreenShaking: state.isScreenShaking,
    isCurrentPlayerAi: derived.isCurrentPlayerAi,
    gameMode: state.gameMode,
    standardMoveSet: derived.standardMoveSet,
    pioneerMoveSet: derived.pioneerMoveSet,
    previewCapturedSet: derived.previewCapturedSet,
    flippingCoords: state.flippingCoords,
    poppingCoord: state.poppingCoord,
    hoveredCoord: state.hoveredCoord,
    effectiveDropZone: derived.effectiveDropZone,
    blastWaves: state.blastWaves,
    auraPulses: state.auraPulses,
    shieldRipples: state.shieldRipples,
    pierceStrikes: state.pierceStrikes,
    abyssVortices: state.abyssVortices,
    pioneerBridges: state.pioneerBridges,
    floatingTexts: state.floatingTexts,
  });
}

export function updateArenaViews(views, state, derived) {
  updatePlayerCards(views, state, derived);
  updateBoardView(views, state, derived);

  const activePlayerName = derived.activePlayer
    ? derived.activePlayer.teamId === 1
      ? "第一隊（黑方）"
      : "第二隊（白方）"
    : undefined;

  views.telemetryCard.update({
    gameState: state.gameState,
    activePlayerName,
    activePlayerTeamId: derived.activePlayer?.teamId ?? 1,
    isAnimating: state.isAnimating,
    isCurrentPlayerAi: derived.isCurrentPlayerAi,
    gameMode: state.gameMode,
    aiDifficulty: state.aiDifficulty,
    dropZone: derived.effectiveDropZone,
    team1Count: derived.team1Count,
    team2Count: derived.team2Count,
    neutralCount: derived.neutralCount,
  });

  views.eventLogPanel.update(derived.visibleEventLogs);
}
