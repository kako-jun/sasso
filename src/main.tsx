import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import {
  canStartUpdateFlow,
  DEFER_CHECK_INTERVAL_MS,
  isUpdateBusy,
  isUpdateCooldownActive,
  shouldContinueDeferring,
  SW_UPDATE_STORAGE_KEY,
} from './utils/pwaUpdate';
import './index.css';

const UPDATE_MESSAGE = 'New version available. Restarting...';
// overlay を見せてから skipWaiting を送るまでの猶予
const OVERLAY_DELAY_MS = 1500;
// controllerchange が来ない場合の fallback reload までの猶予
const FALLBACK_RELOAD_MS = 2000;

function readLastUpdatedAt(): number | null {
  try {
    const n = Number(sessionStorage.getItem(SW_UPDATE_STORAGE_KEY));
    return n > 0 && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function markUpdated(): void {
  try {
    sessionStorage.setItem(SW_UPDATE_STORAGE_KEY, String(Date.now()));
  } catch {
    // storage 不可でも更新フロー自体は進める
  }
}

function createOverlay(): HTMLDivElement {
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.style.cssText =
    'position:fixed;inset:0;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;z-index:99999;';
  const message = document.createElement('div');
  message.style.cssText =
    'color:#fff;font-size:0.9rem;text-align:center;padding:1.5rem 2rem;background:rgba(255,255,255,0.1);border-radius:8px;';
  message.textContent = UPDATE_MESSAGE;
  overlay.appendChild(message);
  return overlay;
}

// 更新フロー進行中ガード（並走・二重overlay防止）。reload でページごと消えるので戻さない。
let applying = false;

const updateSW = registerSW({
  immediate: true,
  onRegistered(registration) {
    // 起動時に即 SW update を確認する
    registration?.update().catch((error) => {
      console.info('SW update check skipped:', error?.message || 'offline');
    });
  },
  onNeedRefresh() {
    if (!canStartUpdateFlow(applying)) return;
    if (isUpdateCooldownActive(readLastUpdatedAt(), Date.now())) {
      console.info('SW update skipped (cooldown)');
      return;
    }
    applying = true;
    // defer 待機中の再発火を弾くため、待機に入る前に cooldown を記録する
    markUpdated();

    let deferredMs = 0;
    let overlay: HTMLDivElement | null = null;
    let reloaded = false;

    const mustWait = () =>
      shouldContinueDeferring(document.activeElement, isUpdateBusy(), deferredMs);

    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    const apply = () => {
      // overlay 表示後にプレイ/入力が再開していたら、overlay を隠して待機に戻る
      if (mustWait()) {
        overlay?.remove();
        overlay = null;
        wait();
        return;
      }
      // controllerchange 待ち。vite-plugin-pwa が updateSW(true) 内で reload リスナーを
      // 登録するので通常はそちらが先に reload する。reloadOnce は二重 reload 防止。
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
      updateSW(true)
        .then(() => setTimeout(reloadOnce, FALLBACK_RELOAD_MS))
        .catch((e) => {
          console.error('SW update failed:', e);
          reloadOnce();
        });
    };

    const wait = () => {
      if (mustWait()) {
        deferredMs += DEFER_CHECK_INTERVAL_MS;
        setTimeout(wait, DEFER_CHECK_INTERVAL_MS);
        return;
      }
      if (!overlay) {
        overlay = createOverlay();
        document.body.appendChild(overlay);
      }
      setTimeout(apply, OVERLAY_DELAY_MS);
    };

    wait();
  },
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
