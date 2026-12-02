// registerSW に渡すオプションの組み立て。reload の入口を createUpdateFlow に一本化するための回帰防止点。
//
// vite-plugin-pwa の組み込み reload（showSkipWaitingPrompt が登録する controlling リスナー）は
// onNeedReload が未指定だと window.location.reload() を直接呼び、busy / defer を素通りする。
// no-op を渡して抑止し、reload は flow.onControllerChange / fallback のみが行う。
export interface RegisterOptionsDeps {
  onNeedRefresh: () => void;
}

export function buildRegisterOptions(deps: RegisterOptionsDeps) {
  return {
    immediate: true as const,
    onRegistered(registration: ServiceWorkerRegistration | undefined) {
      // 起動時に即 SW update を確認する
      registration?.update().catch((error: Error) => {
        console.info('SW update check skipped:', error?.message || 'offline');
      });
    },
    onNeedRefresh: deps.onNeedRefresh,
    // 組み込み reload を抑止（busy 中の reload を防ぐ）。変更時は pwaRegisterOptions.test.ts が落ちる。
    onNeedReload: () => {},
  };
}
