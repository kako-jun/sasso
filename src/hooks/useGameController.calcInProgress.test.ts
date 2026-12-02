// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGameController } from './useGameController';

function press(result: { current: ReturnType<typeof useGameController> }, keys: string[]) {
  for (const k of keys) act(() => result.current.handleKey(k));
}

describe('calcInProgress (PWA update busy)', () => {
  it('is false at rest', () => {
    const { result } = renderHook(() => useGameController());
    expect(result.current.calcInProgress).toBe(false);
  });
  it('is true while entering digits / after an operator', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['5']);
    expect(result.current.calcInProgress).toBe(true);
    press(result, ['+']);
    expect(result.current.calcInProgress).toBe(true);
  });
  it('is false right after = confirms a result', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['5', '+', '3', '=']);
    expect(result.current.display).toBe('8');
    expect(result.current.calcInProgress).toBe(false);
  });
  it('is true again when typing a new number after =', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['5', '+', '3', '=', '7']);
    expect(result.current.calcInProgress).toBe(true);
  });
  it('is false after C (all clear)', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['5', '+', 'C']);
    expect(result.current.calcInProgress).toBe(false);
  });
});
