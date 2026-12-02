// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useUpdateBusy } from './useUpdateBusy';
import { IDLE_RELEASE_MS, isUpdateBusy, resetUpdateBusy } from '../utils/pwaUpdate';

describe('useUpdateBusy', () => {
  beforeEach(() => resetUpdateBusy());

  it('registers while busy=true and releases when it becomes false', () => {
    const { rerender } = renderHook(({ busy }) => useUpdateBusy('a', busy), {
      initialProps: { busy: true },
    });
    expect(isUpdateBusy()).toBe(true);
    rerender({ busy: false });
    expect(isUpdateBusy()).toBe(false);
  });

  it('does not register when busy=false', () => {
    renderHook(() => useUpdateBusy('a', false));
    expect(isUpdateBusy()).toBe(false);
  });

  it('releases on unmount', () => {
    const { unmount } = renderHook(() => useUpdateBusy('a', true));
    expect(isUpdateBusy()).toBe(true);
    unmount();
    expect(isUpdateBusy()).toBe(false);
  });

  it('stays busy until every source is released', () => {
    const a = renderHook(() => useUpdateBusy('a', true));
    const b = renderHook(() => useUpdateBusy('b', true));
    a.unmount();
    expect(isUpdateBusy()).toBe(true);
    b.unmount();
    expect(isUpdateBusy()).toBe(false);
  });

  it('releases after idle by default', () => {
    renderHook(() => useUpdateBusy('a', true));
    expect(isUpdateBusy(Date.now() + IDLE_RELEASE_MS + 1000)).toBe(false);
  });

  it('user activity (keydown) extends the busy window', () => {
    renderHook(() => useUpdateBusy('a', true));
    window.dispatchEvent(new Event('keydown'));
    // 活動は「今」記録されるため、元の期限を過ぎても busy
    expect(isUpdateBusy(Date.now() + IDLE_RELEASE_MS - 1000)).toBe(true);
  });

  it('idleRelease=false never releases by idle', () => {
    renderHook(() => useUpdateBusy('battle', true, { idleRelease: false }));
    expect(isUpdateBusy(Date.now() + IDLE_RELEASE_MS * 100)).toBe(true);
  });
});
