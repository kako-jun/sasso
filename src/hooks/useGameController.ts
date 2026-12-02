import { useCallback, useEffect, useMemo } from 'react';
import type { GameMode } from '../types';
import { operatorToSymbol } from '../utils';
import { useCalculator } from './useCalculator';
import { useGame } from './useGame';

export interface UseGameControllerReturn {
  display: string;
  /** 計算機で演算子/数字の入力途中か（= で確定した直後の結果表示は false）。 */
  calcInProgress: boolean;
  gameMode: GameMode;
  gameStarted: boolean;
  isGameOver: boolean;
  isSurrender: boolean;
  gameOverReason: ReturnType<typeof useGame>['gameOverReason'];
  score: number;
  chains: number;
  prediction: ReturnType<typeof useGame>['prediction'];
  countdown: number;
  sprintTimeRemaining: number;
  eliminatingIndices: number[];
  calculationHistory: string;
  lastScoreBreakdown: ReturnType<typeof useGame>['lastScoreBreakdown'];
  handleKey: (key: string) => void;
  handleModeChange: (mode: GameMode) => void;
  resetAll: () => void;
}

export function useGameController(): UseGameControllerReturn {
  const calculator = useCalculator();

  // Create finalizePendingCalculation callback for prediction timer
  // If there's a pending operation (e.g., 100 + or 100 + 1), discard it
  // and revert to the accumulator value (the value before operator was pressed)
  const finalizePendingCalculation = useCallback((): string | null => {
    if (calculator.operator !== null && calculator.accumulator !== null) {
      const originalValue = String(calculator.accumulator);
      calculator.resetCalculator();
      calculator.setDisplay(originalValue);
      return originalValue;
    }
    return null;
  }, [calculator]);

  const gameOptions = useMemo(
    () => ({
      onDisplayUpdate: calculator.setDisplay,
      finalizePendingCalculation,
    }),
    [calculator.setDisplay, finalizePendingCalculation]
  );
  const game = useGame(gameOptions);

  // Sync display with game
  useEffect(() => {
    game.syncDisplay(calculator.display);
  }, [calculator.display, game]);

  const resetAll = useCallback(() => {
    calculator.resetCalculator();
    game.resetGame();
  }, [calculator, game]);

  const handleModeChange = useCallback(
    (mode: GameMode) => {
      calculator.resetCalculator();
      game.changeGameMode(mode);
    },
    [calculator, game]
  );

  // Helper: Check if in active game mode
  const isActiveGame = game.gameMode !== 'calculator' && game.gameStarted;

  // Helper: Apply elimination for practice mode
  const applyPracticeElimination = useCallback(
    (newDisplay: string) => {
      if (game.gameMode === 'practice' && game.gameStarted) {
        game.startEliminationChain(newDisplay, {
          onDisplayUpdate: calculator.setDisplay,
          onOverflow: () => game.checkGameOverState(newDisplay),
        });
      }
    },
    [calculator.setDisplay, game]
  );

  // Helper: Record calculation result
  const recordCalculation = useCallback(
    (result: { left: number; op: string | null; right: number; newDisplay: string }) => {
      game.incrementCalculationCount();
      game.setCalculationHistory(
        `${result.left} ${operatorToSymbol(result.op ?? '')} ${result.right} = ${result.newDisplay}`
      );
    },
    [game]
  );

  const handleKey = useCallback(
    (key: string) => {
      if (game.isGameOver) return;

      // Start game on first key press
      if (game.gameMode !== 'calculator' && !game.gameStarted) {
        calculator.setDisplay(game.startGame());
      }

      // Surrender on digit after = (misoperation)
      if (isActiveGame && game.justPressedEqual && /^\d$/.test(key)) {
        game.surrender('misinput');
        return;
      }

      game.setJustPressedEqual(false);

      // Digit input
      if (/^\d$/.test(key)) {
        calculator.inputDigit(key);
        return;
      }

      // Special keys
      if (key === 'C' || key === 'E') {
        if (isActiveGame) {
          game.surrender('surrender');
        } else if (key === 'C') {
          calculator.clearAll();
        } else {
          calculator.clearEntry();
        }
        return;
      }

      if (key === '.') {
        calculator.inputDecimal();
        return;
      }

      // Equal key
      if (key === '=') {
        const result = calculator.handleEqual();
        if (result) {
          recordCalculation(result);
          game.setJustPressedEqual(true);
          applyPracticeElimination(result.newDisplay);
        }
        return;
      }

      // Operator keys
      if (['+', '-', '*', '/'].includes(key)) {
        const result = calculator.performOperation(key as '+' | '-' | '*' | '/');
        if (result) {
          game.incrementCalculationCount();
          applyPracticeElimination(result.newDisplay);
        }
      }
    },
    [calculator, game, isActiveGame, recordCalculation, applyPracticeElimination]
  );

  return {
    display: calculator.display,
    // 意図: `0` と入力しただけ（display==='0' かつ演算子なし）は未入力と同等で not busy とする。
    calcInProgress:
      calculator.operator !== null || (calculator.display !== '0' && !calculator.waitingForOperand),
    gameMode: game.gameMode,
    gameStarted: game.gameStarted,
    isGameOver: game.isGameOver,
    isSurrender: game.isSurrender,
    gameOverReason: game.gameOverReason,
    score: game.score,
    chains: game.chains,
    prediction: game.prediction,
    countdown: game.countdown,
    sprintTimeRemaining: game.sprintTimeRemaining,
    eliminatingIndices: game.eliminatingIndices,
    calculationHistory: game.calculationHistory,
    lastScoreBreakdown: game.lastScoreBreakdown,
    handleKey,
    handleModeChange,
    resetAll,
  };
}
