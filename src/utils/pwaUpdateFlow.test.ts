import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createUpdateFlow,
  FALLBACK_RELOAD_MS,
  OVERLAY_DELAY_MS,
  type UpdateFlowDeps,
} from './pwaUpdateFlow';
import { DEFER_CHECK_INTERVAL_MS, UPDATE_COOLDOWN_MS } from './pwaUpdate';

function setup(overrides: Partial<UpdateFlowDeps> = {}) {
  const state = { busy: false, last: null as number | null };
  const deps: UpdateFlowDeps = {
    now: () => Date.now(),
    readLastUpdatedAt: () => state.last,
    markUpdated: vi.fn(() => {
      state.last = Date.now();
    }),
    isBusy: () => state.busy,
    getActiveElement: () => null,
    showOverlay: vi.fn(),
    hideOverlay: vi.fn(),
    applyUpdate: vi.fn(() => Promise.resolve()),
    reload: vi.fn(),
    ...overrides,
  };
  return { state, deps, flow: createUpdateFlow(deps) };
}

describe('createUpdateFlow', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('idle: overlay -> applyUpdate -> fallback reload (once)', async () => {
    const { deps, flow } = setup();
    flow.onNeedRefresh();
    expect(deps.showOverlay).toHaveBeenCalledTimes(1);
    expect(deps.applyUpdate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.applyUpdate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(FALLBACK_RELOAD_MS);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('busy: defers without overlay, then proceeds once idle', async () => {
    const { state, deps, flow } = setup();
    state.busy = true;
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS * 5);
    expect(deps.showOverlay).not.toHaveBeenCalled();
    expect(deps.applyUpdate).not.toHaveBeenCalled();
    state.busy = false;
    await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS);
    expect(deps.showOverlay).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('becomes busy again after overlay: hides overlay and waits', async () => {
    const { state, deps, flow } = setup();
    flow.onNeedRefresh();
    state.busy = true;
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.hideOverlay).toHaveBeenCalledTimes(1);
    expect(deps.applyUpdate).not.toHaveBeenCalled();
    state.busy = false;
    await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS + OVERLAY_DELAY_MS);
    expect(deps.showOverlay).toHaveBeenCalledTimes(2);
    expect(deps.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('cooldown blocks the flow', async () => {
    const { state, deps, flow } = setup();
    state.last = Date.now() - (UPDATE_COOLDOWN_MS - 1000);
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(deps.showOverlay).not.toHaveBeenCalled();
    expect(deps.markUpdated).not.toHaveBeenCalled();
  });

  it('a second onNeedRefresh while in flight is ignored', async () => {
    const { deps, flow } = setup();
    flow.onNeedRefresh();
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.showOverlay).toHaveBeenCalledTimes(1);
    expect(deps.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('applyUpdate failure reloads immediately, only once', async () => {
    const { deps, flow } = setup({ applyUpdate: vi.fn(() => Promise.reject(new Error('x'))) });
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.reload).toHaveBeenCalledTimes(1);
    flow.onControllerChange();
    await vi.advanceTimersByTimeAsync(FALLBACK_RELOAD_MS * 2);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('controllerchange then fallback timer does not double reload', async () => {
    const { deps, flow } = setup();
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    flow.onControllerChange();
    expect(deps.reload).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(FALLBACK_RELOAD_MS * 2);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('fallback reload は busy なら defer し、idle になってから reload する', async () => {
    const { state, deps, flow } = setup();
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    // apply 後（applyUpdate 済み）、fallback 発火までの間に busy になる
    state.busy = true;
    await vi.advanceTimersByTimeAsync(FALLBACK_RELOAD_MS + DEFER_CHECK_INTERVAL_MS * 5);
    expect(deps.reload).not.toHaveBeenCalled();
    state.busy = false;
    await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  it('reload 待機（defer）中は overlay を隠し、idle で reload する直前に再表示する', async () => {
    const { state, deps, flow } = setup();
    flow.onNeedRefresh();
    await vi.advanceTimersByTimeAsync(OVERLAY_DELAY_MS);
    expect(deps.showOverlay).toHaveBeenCalledTimes(1);
    state.busy = true;
    await vi.advanceTimersByTimeAsync(FALLBACK_RELOAD_MS + DEFER_CHECK_INTERVAL_MS * 2);
    expect(deps.hideOverlay).toHaveBeenCalledTimes(1);
    expect(deps.reload).not.toHaveBeenCalled();
    state.busy = false;
    await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS);
    expect(deps.showOverlay).toHaveBeenCalledTimes(2);
    expect(deps.reload).toHaveBeenCalledTimes(1);
  });

  describe('onControllerChange (other-tab update)', () => {
    it('reloads immediately when not busy', () => {
      const { deps, flow } = setup();
      flow.onControllerChange();
      expect(deps.reload).toHaveBeenCalledTimes(1);
    });

    it('defers while busy and reloads once idle', async () => {
      const { state, deps, flow } = setup();
      state.busy = true;
      flow.onControllerChange();
      await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS * 10);
      expect(deps.reload).not.toHaveBeenCalled();
      state.busy = false;
      await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS);
      expect(deps.reload).toHaveBeenCalledTimes(1);
    });

    it('repeated controllerchange yields one reload', async () => {
      const { state, deps, flow } = setup();
      state.busy = true;
      flow.onControllerChange();
      flow.onControllerChange();
      state.busy = false;
      await vi.advanceTimersByTimeAsync(DEFER_CHECK_INTERVAL_MS * 3);
      expect(deps.reload).toHaveBeenCalledTimes(1);
    });
  });
});
