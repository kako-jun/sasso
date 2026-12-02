import { useState, useEffect } from 'react';
import {
  useBattleMode,
  useKeyboard,
  useIsDesktop,
  useConnectionError,
  useUpdateBusy,
} from '../../hooks';
import {
  MenuBar,
  Window,
  Display,
  Keypad,
  ScoreArea,
  PredictionArea,
  CalculationHistory,
  MultiplicationHelper,
  InstallBanner,
} from '../';
import { BattleLayout } from './BattleLayout';
import { BattleOverlay, BattleFinishedOverlay } from './BattleOverlay';
import { RoomCreation } from './RoomCreation';
import { MobileOpponentScore } from './MobileOpponentScore';
import { OpponentHeader } from './OpponentHeader';
import type { GameMode } from '../../types';
import styles from './BattleApp.module.css';

interface BattleAppProps {
  initialRoomId?: string;
  onChangeMode: (mode: GameMode) => void;
}

/**
 * Battle mode application component.
 * Handles the complete battle flow: room creation, gameplay, and results.
 */
export function BattleApp({ initialRoomId, onChangeMode }: BattleAppProps) {
  const battle = useBattleMode();
  const [showRoomCreation, setShowRoomCreation] = useState(!initialRoomId);
  const [roomUrl, setRoomUrl] = useState('');
  const [joinError, setJoinError] = useState('');
  const isDesktop = useIsDesktop();
  const hasConnError = useConnectionError();

  // Handle keyboard input
  useKeyboard(battle.handleKey);

  // ルームに参加中（待機・対戦・結果表示）は PWA 更新の reload を defer する
  // 対戦中断を避けるため、放置してもアイドル解除しない（上限なし）
  useUpdateBusy('battle', battle.roomState.status !== 'idle', { idleRelease: false });

  // Auto-reconnect or join room if roomId provided
  useEffect(() => {
    if (!initialRoomId) return;
    if (battle.roomState.status !== 'idle') return;

    setShowRoomCreation(false);

    // Try reconnect first (for page reload), then join if that fails
    battle
      .reconnect()
      .then((success) => {
        if (success && battle.roomState.isHost) {
          // Restore roomUrl for host after reconnect
          setRoomUrl(`${window.location.origin}/battle/${initialRoomId}`);
        } else if (!success) {
          return battle.joinRoom(initialRoomId);
        }
      })
      .catch((err) => {
        setJoinError(err instanceof Error ? err.message : 'Could not join the room');
        setShowRoomCreation(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoomId, battle.roomState.status]);

  // Handle room creation
  const handleCreateRoom = async () => {
    setJoinError('');
    const url = await battle.createRoom();
    setRoomUrl(url);
    setShowRoomCreation(false);
    // Update browser URL so users can copy it from address bar
    const roomId = url.split('/battle/')[1];
    window.history.pushState(null, '', `/battle/${roomId}`);
    return url;
  };

  // Handle room join
  const handleJoinRoom = async (roomId: string) => {
    setJoinError('');
    await battle.joinRoom(roomId);
    setShowRoomCreation(false);
    // Update browser URL
    window.history.pushState(null, '', `/battle/${roomId}`);
  };

  // Handle leaving battle mode
  const handleLeave = () => {
    battle.leaveRoom();
    onChangeMode('calculator');
  };

  // Handle expired room: return host to the Create/Join screen for a fresh room
  const handleExpire = () => {
    battle.leaveRoom(); // resets arena room (status -> idle) and game state
    setShowRoomCreation(true);
    setRoomUrl('');
  };

  // Show room creation UI
  if (showRoomCreation && battle.roomState.status === 'idle') {
    return (
      <div className="desktop">
        <InstallBanner />
        <MenuBar gameMode="battle" onChangeMode={onChangeMode} score={0} />
        <RoomCreation
          initialError={joinError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onCancel={() => onChangeMode('calculator')}
        />
      </div>
    );
  }

  const isPredictionMode = battle.gameStarted && !battle.isGameOver;

  // Get opponent state for display
  const opponentState = battle.opponent?.gameState;
  const opponentScore = opponentState?.score ?? 0;
  const opponentDisplay = opponentState?.display ?? '0';
  const opponentHistory = opponentState?.calculationHistory ?? '';
  const opponentConnected = battle.opponent?.isConnected ?? true;
  const opponentPrediction = opponentState?.prediction ?? null;
  const opponentCountdown = opponentState?.countdown ?? 0;
  const opponentLastScoreBreakdown = opponentState?.lastScoreBreakdown ?? null;
  const opponentIsUnderAttack = opponentState?.isUnderAttack ?? false;
  const opponentLastKey = opponentState?.lastKey ?? null;

  // Build headers and content for desktop layout
  const playerHeader = isDesktop ? (
    <MenuBar gameMode="battle" onChangeMode={onChangeMode} score={battle.score} />
  ) : undefined;

  const opponentHeader =
    battle.opponent && isDesktop ? (
      <OpponentHeader score={opponentScore} isConnected={opponentConnected} />
    ) : undefined;

  // Opponent is in prediction mode when game started (their prediction is available)
  const opponentIsPredictionMode = isPredictionMode && opponentPrediction;

  const opponentContent =
    battle.opponent && isDesktop ? (
      <>
        {/* Opponent Prediction Area */}
        {opponentIsPredictionMode && (
          <PredictionArea
            prediction={opponentPrediction}
            countdown={opponentCountdown}
            isUnderAttack={opponentIsUnderAttack}
          />
        )}

        {/* Opponent Score Area */}
        <ScoreArea lastScoreBreakdown={opponentLastScoreBreakdown} />

        {/* Opponent Calculator Window */}
        <Window title="Opponent">
          <Display value={opponentDisplay} eliminatingIndices={[]} />
          <Keypad readOnly activeKey={opponentLastKey} />
        </Window>

        {/* Opponent Calculation History */}
        <CalculationHistory text={opponentHistory} />

        {/* Opponent Multiplication Helper */}
        {opponentIsPredictionMode && opponentPrediction?.operator === '*' && (
          <MultiplicationHelper
            displayValue={opponentDisplay}
            multiplier={opponentPrediction.operand}
          />
        )}
      </>
    ) : undefined;

  return (
    <div className="desktop">
      {/* MultiplicationHelper below can occupy the bottom of short viewports
          during a '*' prediction (self or, on desktop, the opponent) -
          suppress the banner for the whole prediction window so they never
          overlap. Mirrors the same guard in SinglePlayerApp (App.tsx), kept
          separate because this isPredictionMode comes from useBattleMode,
          not useGameController. */}
      {!isPredictionMode && <InstallBanner />}
      {/* Mobile: MenuBar at top */}
      {!isDesktop && <MenuBar gameMode="battle" onChangeMode={onChangeMode} score={battle.score} />}
      {!isDesktop && battle.opponent && (
        <MobileOpponentScore score={opponentScore} isConnected={opponentConnected} />
      )}

      <BattleLayout
        playerHeader={playerHeader}
        opponentHeader={opponentHeader}
        opponentContent={opponentContent}
        isDesktop={isDesktop}
      >
        {/* Prediction Area */}
        {isPredictionMode && battle.prediction && (
          <PredictionArea
            prediction={battle.prediction}
            countdown={battle.countdown}
            isUnderAttack={battle.isUnderAttack}
          />
        )}

        {/* Score Area */}
        <ScoreArea lastScoreBreakdown={battle.lastScoreBreakdown} />

        {/* Calculator Window */}
        <Window title="Sasso" onClose={handleLeave}>
          {/* Non-blocking, in-window connection-error indicator (see useArena onError).
              Stays inside the calculator window per the design system — never a toast. */}
          {hasConnError && (
            <div className={styles.connError} role="status">
              Reconnecting…
            </div>
          )}
          {battle.roomState.status === 'finished' && (
            <BattleFinishedOverlay
              isWinner={battle.isWinner}
              isSurrender={battle.isSurrender}
              isDisconnectEnd={battle.isDisconnectEnd}
              rematchRequested={battle.rematchRequested}
              opponentRematchRequested={battle.opponentRematchRequested}
              onRetry={battle.requestRematch}
              onLeave={handleLeave}
            />
          )}
          <Display value={battle.display} eliminatingIndices={battle.eliminatingIndices} />
          <Keypad onKey={battle.handleKey} />
        </Window>

        {/* Calculation History */}
        <CalculationHistory text={battle.calculationHistory} />

        {/* Multiplication Helper */}
        {isPredictionMode && battle.prediction?.operator === '*' && (
          <MultiplicationHelper
            displayValue={battle.display}
            multiplier={battle.prediction.operand}
          />
        )}
      </BattleLayout>

      {/* Battle Overlays (waiting, ready, joining) */}
      <BattleOverlay
        status={battle.roomState.status}
        roomUrl={roomUrl}
        createdAt={battle.roomState.createdAt}
        isGameStarted={battle.gameStarted}
        onStart={() => battle.handleKey('1')}
        onExpire={handleExpire}
        onLeave={handleLeave}
      />
    </div>
  );
}
