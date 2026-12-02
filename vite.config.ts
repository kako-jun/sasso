import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Generate version from build date (YYYY.MM.DD)
const buildDate = new Date();
const version = `${buildDate.getFullYear()}.${String(buildDate.getMonth() + 1).padStart(2, '0')}.${String(buildDate.getDate()).padStart(2, '0')}`;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // registerType: 'prompt' + injectRegister: false。main.tsx が virtual:pwa-register を
      // 明示的に呼び、overlay → skipWaiting → controllerchange → reload を自前で制御する。
      registerType: 'prompt',
      injectRegister: false,
      // manifest の正本は public/manifest.json（index.html の <link rel="manifest"> が参照）。
      // ここでは生成しない（二重定義防止）。
      manifest: false,
      workbox: {
        // アプリシェルのみ precache。runtimeCaching は設定しない
        // （nostalgic API・Nostr リレー等の動的/外部通信を SW がキャッシュしない）。
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
        globIgnores: ['og-image.png'],
        // /battle/:roomId 等の SPA ルートは index.html にフォールバック
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/(robots\.txt|sitemap\.xml|og-image\.png)$/],
        clientsClaim: true,
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
});
