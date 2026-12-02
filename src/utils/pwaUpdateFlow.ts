// PWA 更新フロー本体（注入式）。DOM/SW/storage への依存は deps 経由にして単体テスト可能にする。
// 実体の配線は src/main.tsx。判定ロジックは ./pwaUpdate の純関数を使う。
import {
  canStartUpdateFlow,
  DEFER_CHECK_INTERVAL_MS,
  isUpdateCooldownActive,
  shouldContinueDeferring,
} from './pwaUpdate';

/** overlay を見せてから skipWaiting を送るまでの猶予（ミリ秒）。 */
export const OVERLAY_DELAY_MS = 1500;
/** controllerchange が来ない場合の fallback reload までの猶予（ミリ秒）。 */
export const FALLBACK_RELOAD_MS = 2000;

export interface UpdateFlowDeps {
  now: () => number;
  readLastUpdatedAt: () => number | null;
  markUpdated: () => void;
  isBusy: () => boolean;
  getActiveElement: () => Element | null;
  showOverlay: () => void;
  hideOverlay: () => void;
  /** 待機中 SW に skipWaiting を送る（vite-plugin-pwa の updateSW(true)）。 */
  applyUpdate: () => Promise<void>;
  reload: () => void;
}

export interface UpdateFlow {
  /** 新 SW が waiting になった時（registerSW の onNeedRefresh）。 */
  onNeedRefresh: () => void;
  /**
   * 既存 controller がいる状態で controller が入れ替わった時（他タブが更新を適用した場合も含む）。
   * busy でなければ即、busy なら idle まで defer して reload する。
   * 初回インストール時（controller なし→あり）は呼ばないこと。
   */
  onControllerChange: () => void;
}

export function createUpdateFlow(deps: UpdateFlowDeps): UpdateFlow {
  // 更新フロー進行中ガード（並走・二重overlay防止）。reload でページごと消えるので戻さない。
  let applying = false;
  let reloaded = false;
  let reloadPending = false;
  let overlayShown = false;

  const reloadOnce = () => {
    if (reloaded) return;
    reloaded = true;
    deps.reload();
  };

  const showOverlay = () => {
    if (overlayShown) return;
    overlayShown = true;
    deps.showOverlay();
  };
  const hideOverlay = () => {
    if (!overlayShown) return;
    overlayShown = false;
    deps.hideOverlay();
  };

  const mustWait = (deferredMs: number) =>
    shouldContinueDeferring(deps.getActiveElement(), deps.isBusy(), deferredMs);

  const onNeedRefresh = () => {
    if (!canStartUpdateFlow(applying)) return;
    if (isUpdateCooldownActive(deps.readLastUpdatedAt(), deps.now())) return;
    applying = true;
    // defer 待機中の再発火を弾くため、待機に入る前に cooldown を記録する
    deps.markUpdated();

    let deferredMs = 0;

    const apply = () => {
      // overlay 表示後にプレイ/入力が再開していたら、overlay を隠して待機に戻る
      if (mustWait(deferredMs)) {
        hideOverlay();
        wait();
        return;
      }
      // 通常は controllerchange（onControllerChange）が reload する。
      // 来なかった場合は fallback reload。reloadOnce で二重 reload を防ぐ。
      deps
        .applyUpdate()
        .then(() => setTimeout(reloadWhenIdle, FALLBACK_RELOAD_MS))
        .catch(() => reloadWhenIdle());
    };

    const wait = () => {
      if (mustWait(deferredMs)) {
        deferredMs += DEFER_CHECK_INTERVAL_MS;
        setTimeout(wait, DEFER_CHECK_INTERVAL_MS);
        return;
      }
      showOverlay();
      setTimeout(apply, OVERLAY_DELAY_MS);
    };

    wait();
  };

  // busy / 入力中なら idle まで defer してから reload する。controllerchange 経路と fallback 経路で共有（reload の唯一の入口）。
  const reloadWhenIdle = () => {
    if (reloaded || reloadPending) return;
    reloadPending = true;
    let deferredMs = 0;
    let hiddenForDefer = false;
    const tick = () => {
      if (mustWait(deferredMs)) {
        // 待機中は操作できるよう全面 overlay を隠す
        if (overlayShown) {
          hideOverlay();
          hiddenForDefer = true;
        }
        deferredMs += DEFER_CHECK_INTERVAL_MS;
        setTimeout(tick, DEFER_CHECK_INTERVAL_MS);
        return;
      }
      // idle になったので、隠していた overlay を reload 直前に戻す
      if (hiddenForDefer) showOverlay();
      reloadOnce();
    };
    tick();
  };

  // 新 SW が有効化された以上、旧 hash の遅延ロード資産が 404 になりうるので全タブで reload する。
  const onControllerChange = reloadWhenIdle;

  return { onNeedRefresh, onControllerChange };
}
