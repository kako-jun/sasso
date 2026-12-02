import { useState, useEffect, useCallback } from 'react';
import './App.css';
import { useGameController, useKeyboard, useUpdateBusy } from './hooks';
import {
  MenuBar,
  Window,
  Display,
  Keypad,
  ScoreArea,
  PredictionArea,
  CalculationHistory,
  GameOverOverlay,
  StartPrompt,
  MultiplicationHelper,
  BattleApp,
  InstallBanner,
} from './components';
import type { GameMode } from './types';

/**
 * Extract room ID from URL path /battle/{roomId}
 */
function getRoomIdFromUrl(): string | undefined {
  const path = window.location.pathname;
  const match = path.match(/^\/battle\/(.+)$/);
  return match ? match[1] : undefined;
}

/**
 * Main single-player app component
 */
function SinglePlayerApp({
  controller,
  onChangeMode,
}: {
  controller: ReturnType<typeof useGameController>;
  onChangeMode: (mode: GameMode) => void;
}) {
  useKeyboard(controller.handleKey);

  // プレイ中（ゲーム進行中）・計算機の入力途中は PWA 更新の reload を defer する
  const inGame =
    controller.gameMode !== 'calculator' && controller.gameStarted && !controller.isGameOver;
  const calculating = controller.gameMode === 'calculator' && controller.display !== '0';
  useUpdateBusy('single-player', inGame || calculating);

  const isPlaying = controller.gameMode !== 'calculator';
  const isPredictionMode =
    (controller.gameMode === 'endless' || controller.gameMode === 'sprint') &&
    controller.gameStarted &&
    !controller.isGameOver;

  return (
    <div className="desktop">
      {/* MultiplicationHelper below can occupy the bottom of short viewports
          during Endless/Sprint '*' predictions - suppress the banner for the
          whole prediction window (not just '*') so they never overlap.
          BattleApp has its own separate isPredictionMode/InstallBanner pair
          for the same reason in battle mode - see there for that copy. */}
      {!isPredictionMode && <InstallBanner />}
      <MenuBar
        gameMode={controller.gameMode}
        onChangeMode={onChangeMode}
        score={controller.score}
        sprintTimeRemaining={controller.sprintTimeRemaining}
        gameStarted={controller.gameStarted}
      />

      {isPredictionMode && controller.prediction && (
        <PredictionArea prediction={controller.prediction} countdown={controller.countdown} />
      )}

      {isPlaying && <ScoreArea lastScoreBreakdown={controller.lastScoreBreakdown} />}

      <Window title="Sasso" onClose={() => onChangeMode('calculator')}>
        {controller.isGameOver && (
          <GameOverOverlay
            reason={controller.gameOverReason}
            onRetry={controller.resetAll}
            gameMode={controller.gameMode}
            score={controller.score}
          />
        )}
        <Display value={controller.display} eliminatingIndices={controller.eliminatingIndices} />
        <Keypad onKey={controller.handleKey} />
      </Window>

      {isPlaying && <CalculationHistory text={controller.calculationHistory} />}

      {isPredictionMode && controller.prediction?.operator === '*' && (
        <MultiplicationHelper
          displayValue={controller.display}
          multiplier={controller.prediction.operand}
        />
      )}

      {isPlaying && !controller.gameStarted && <StartPrompt />}
    </div>
  );
}

function App() {
  const controller = useGameController();
  const [arenaRoomId, setBattleRoomId] = useState<string | undefined>(getRoomIdFromUrl);

  // Handle URL changes (browser back/forward)
  useEffect(() => {
    const handlePopState = () => {
      const roomId = getRoomIdFromUrl();
      setBattleRoomId(roomId);
      if (roomId) {
        controller.handleModeChange('battle');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [controller]);

  // Handle initial URL routing
  useEffect(() => {
    const roomId = getRoomIdFromUrl();
    if (roomId) {
      setBattleRoomId(roomId);
      controller.handleModeChange('battle');
    }
  }, []);

  // 訪問者カウントをインクリメント（非表示、1日1回制限あり）
  useEffect(() => {
    fetch('https://api.nostalgic.llll-ll.com/visit?action=increment&id=sasso-5d582992').catch(
      () => {}
    );
  }, []);

  // Handle mode changes with URL updates
  const handleModeChange = useCallback(
    (mode: GameMode) => {
      if (mode === 'battle') {
        // Don't update URL here - battle mode will handle it
      } else {
        // Clear battle URL when leaving battle mode
        if (window.location.pathname.startsWith('/battle')) {
          window.history.pushState(null, '', '/');
        }
        setBattleRoomId(undefined);
      }
      controller.handleModeChange(mode);
    },
    [controller]
  );

  // InstallBanner is rendered inside SinglePlayerApp / BattleApp (not here)
  // because each owns a different isPredictionMode source (useGameController
  // vs useBattleMode) and needs to suppress the banner using its own.
  return controller.gameMode === 'battle' ? (
    <BattleApp initialRoomId={arenaRoomId} onChangeMode={handleModeChange} />
  ) : (
    <SinglePlayerApp controller={controller} onChangeMode={handleModeChange} />
  );
}

export default App;
