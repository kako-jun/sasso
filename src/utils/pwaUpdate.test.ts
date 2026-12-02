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
  IDLE_RELEASE_MS,
  markUpdateActivity,
  MAX_DEFER_MS,
} from './pwaUpdate';

function el(tagName: string, isContentEditable = false, type?: string): Element {
  return { tagName, isContentEditable, type } as unknown as Element;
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
  it('INPUT type: text系は true、checkbox/button 等は false', () => {
    expect(isEditingElement(el('INPUT', false, 'text'))).toBe(true);
    expect(isEditingElement(el('INPUT', false, 'number'))).toBe(true);
    for (const t of ['checkbox', 'radio', 'button', 'submit', 'range'])
      expect(isEditingElement(el('INPUT', false, t))).toBe(false);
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

describe('busy registry idle release', () => {
  beforeEach(() => resetUpdateBusy());

  it('idleRelease source stays busy until IDLE_RELEASE_MS after last activity', () => {
    setUpdateBusy('s', true, { now: 1_000 });
    expect(isUpdateBusy(1_000 + IDLE_RELEASE_MS - 1)).toBe(true);
    expect(isUpdateBusy(1_000 + IDLE_RELEASE_MS)).toBe(false);
  });

  it('activity extends the busy window', () => {
    setUpdateBusy('s', true, { now: 1_000 });
    markUpdateActivity(1_000 + IDLE_RELEASE_MS - 10);
    expect(isUpdateBusy(1_000 + IDLE_RELEASE_MS + 100)).toBe(true);
  });

  it('idleRelease=false source never expires', () => {
    setUpdateBusy('battle', true, { idleRelease: false, now: 1_000 });
    expect(isUpdateBusy(1_000 + IDLE_RELEASE_MS * 100)).toBe(true);
  });

  it('a non-expiring source keeps busy even if another source idles out', () => {
    setUpdateBusy('a', true, { now: 0 });
    setUpdateBusy('battle', true, { idleRelease: false, now: 0 });
    setUpdateBusy('battle', false);
    expect(isUpdateBusy(IDLE_RELEASE_MS + 1)).toBe(false);
  });
});
