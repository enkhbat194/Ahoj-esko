import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      VitePWA({
        // The static Reader is the only /sw.js registration entry point.
        injectRegister: null,
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'Ahoj Česko — Чех хэлний ярианы дасгал',
          short_name: 'Ahoj Česko',
          description: 'Чех хэлний интерактив уншлага, номын сан, сонсох болон үг судлах апп.',
          theme_color: '#141414',
          background_color: '#141414',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/cesky-reading-uiux/index.html?tab=stages',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // The Czech reader is a real HTML document, not a React SPA route.
          // Without this exclusion, the installed PWA can show the React home
          // instead of the reader when a navigation is controlled by Workbox.
          navigateFallbackDenylist: [/^\/cesky-reading-uiux\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/vosk-test.html','**/vosk-assets/**','**/cesky-reading-uiux/**/*.html'],
          runtimeCaching: [
            {
              // Only immutable local Prak trial assets; no microphone or API traffic.
              urlPattern: ({url, sameOrigin}) => sameOrigin && /^\/cesky-reading-uiux\/(prak-core\.mjs|prak-trial\.mjs|prak-target\.mjs|prak-feedback\.mjs|prak-capture\.mjs|prak-weights\.bin|speech-pcm\.mjs)$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'ahoj-prak-local-v2',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
