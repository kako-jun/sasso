import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { isUpdateBusy, SW_UPDATE_STORAGE_KEY } from './utils/pwaUpdate';
import { createUpdateFlow } from './utils/pwaUpdateFlow';
import './index.css';

const UPDATE_MESSAGE = 'New version available. Restarting...';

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

let overlay: HTMLDivElement | null = null;

// 初回インストール（controller なし→あり）では reload しない。更新（controller 入れ替わり）のみ。
const hadController = Boolean(navigator.serviceWorker?.controller);

let updateSW: (reloadPage?: boolean) => Promise<void> = async () => {};

const flow = createUpdateFlow({
  now: () => Date.now(),
  readLastUpdatedAt,
  markUpdated,
  isBusy: () => isUpdateBusy(),
  getActiveElement: () => document.activeElement,
  showOverlay: () => {
    overlay = createOverlay();
    document.body.appendChild(overlay);
  },
  hideOverlay: () => {
    overlay?.remove();
    overlay = null;
  },
  applyUpdate: () => updateSW(true),
  reload: () => window.location.reload(),
});

if (hadController) {
  // 他タブが更新を適用してこのタブの controller も入れ替わった場合も reload する
  navigator.serviceWorker.addEventListener('controllerchange', flow.onControllerChange);
}

updateSW = registerSW({
  immediate: true,
  onRegistered(registration) {
    // 起動時に即 SW update を確認する
    registration?.update().catch((error) => {
      console.info('SW update check skipped:', error?.message || 'offline');
    });
  },
  onNeedRefresh: flow.onNeedRefresh,
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
