import { describe, it, expect, beforeEach } from 'vitest';
import {
  isUpdateCooldownActive,
  isEditingElement,
  shouldContinueDeferring,
  canStartUpdateFlow,
  setUpdateBusy,
  isUpdateBusy,
  resetUpdateBusy,
  UPDATE_COOLDOWN_MS,
  MAX_DEFER_MS,
} from './pwaUpdate';

function el(tagName: string, isContentEditable = false): Element {
  return { tagName, isContentEditable } as unknown as Element;
}

describe('isUpdateCooldownActive', () => {
  it('null (never updated) -> false', () => {
    expect(isUpdateCooldownActive(null, 1_000_000)).toBe(false);
  });
  it('just below boundary -> true', () => {
    expect(isUpdateCooldownActive(0, UPDATE_COOLDOWN_MS - 1)).toBe(true);
  });
  it('exactly at boundary -> false', () => {
    expect(isUpdateCooldownActive(0, UPDATE_COOLDOWN_MS)).toBe(false);
  });
  it('future timestamp (clock rewind) -> not active', () => {
    expect(isUpdateCooldownActive(10_000, 5_000)).toBe(false);
  });
});

describe('isEditingElement', () => {
  it('null -> false', () => expect(isEditingElement(null)).toBe(false));
  it('INPUT / TEXTAREA -> true', () => {
    expect(isEditingElement(el('INPUT'))).toBe(true);
    expect(isEditingElement(el('TEXTAREA'))).toBe(true);
  });
  it('contentEditable -> true', () => expect(isEditingElement(el('DIV', true))).toBe(true));
  it('BUTTON / BODY -> false', () => {
    expect(isEditingElement(el('BUTTON'))).toBe(false);
    expect(isEditingElement(el('BODY'))).toBe(false);
  });
});

describe('shouldContinueDeferring', () => {
  it('idle -> false', () => expect(shouldContinueDeferring(el('BODY'), false, 0)).toBe(false));
  it('busy always waits, even past MAX_DEFER_MS (never reload mid-game)', () => {
    expect(shouldContinueDeferring(el('BODY'), true, 0)).toBe(true);
    expect(shouldContinueDeferring(null, true, MAX_DEFER_MS * 10)).toBe(true);
  });
  it('editing waits below cap, proceeds at cap (boundary)', () => {
    expect(shouldContinueDeferring(el('INPUT'), false, MAX_DEFER_MS - 1)).toBe(true);
    expect(shouldContinueDeferring(el('INPUT'), false, MAX_DEFER_MS)).toBe(false);
  });
});

describe('canStartUpdateFlow', () => {
  it('blocks while applying', () => {
    expect(canStartUpdateFlow(true)).toBe(false);
    expect(canStartUpdateFlow(false)).toBe(true);
  });
});

describe('busy registry', () => {
  beforeEach(() => resetUpdateBusy());
  it('idle by default', () => expect(isUpdateBusy()).toBe(false));
  it('busy while any source is set; releases only when all are cleared', () => {
    setUpdateBusy('game', true);
    setUpdateBusy('calc', true);
    expect(isUpdateBusy()).toBe(true);
    setUpdateBusy('game', false);
    expect(isUpdateBusy()).toBe(true);
    setUpdateBusy('calc', false);
    expect(isUpdateBusy()).toBe(false);
  });
  it('setting the same source twice is idempotent', () => {
    setUpdateBusy('game', true);
    setUpdateBusy('game', true);
    setUpdateBusy('game', false);
    expect(isUpdateBusy()).toBe(false);
  });
});
