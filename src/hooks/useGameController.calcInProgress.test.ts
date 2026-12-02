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
  it('0 だけ入力した状態は not busy（意図どおり）', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['0']);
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
  it('負の結果（符号付き表示）でも = 直後は false、続けて数字入力で true', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['3', '-', '5', '=']);
    expect(result.current.display).toBe('-2');
    expect(result.current.calcInProgress).toBe(false);
    press(result, ['7']);
    expect(result.current.calcInProgress).toBe(true);
  });
  it('エラー表示（0除算）でも判定は壊れない（C で false に戻る）', () => {
    const { result } = renderHook(() => useGameController());
    press(result, ['5', '/', '0', '=']);
    expect(result.current.display).toMatch(/E|Error/);
    expect(typeof result.current.calcInProgress).toBe('boolean');
    press(result, ['C']);
    expect(result.current.calcInProgress).toBe(false);
  });
});
