import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const basePath =
    process.env.GITHUB_ACTIONS === 'true'
      ? '/API653-INVERSORA/'
      : process.env.VITE_BASE_PATH || '/';

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'sgm-dev-manifest-link',
        apply: 'serve',
        transformIndexHtml(html: string) {
          if (html.includes('rel="manifest"')) return html;
          return html.replace(
            '</head>',
            `  <link rel="manifest" href="${basePath}manifest.webmanifest" crossorigin="use-credentials" />\n  </head>`
          );
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: [
          'favicon.ico',
          'favicon.png',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'assets/aistudio/official_logo_hd.png',
        ],
        manifest: {
          id: basePath,
          name: 'SGM API 653 — Inversora La Experta B.G., C.A.',
          short_name: 'SGM API 653',
          description:
            'Panel macro interactivo API 653 de órdenes programadas, EDT, procedimientos Niveles I–V y documentos PDF para los 8 tanques de Planta Guatire (T-23-01 a T-23-08).',
          theme_color: '#0f172a',
          background_color: '#11161a',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          prefer_related_applications: false,
          categories: ['business', 'productivity', 'utilities'],
          orientation: 'any',
          lang: 'es',
          dir: 'ltr',
          start_url: basePath,
          scope: basePath,
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: [
            '**/*.{js,css,html,ico,png,svg,woff,woff2,mjs}',
          ],
          globIgnores: [
            '**/node_modules/**/*',
            'assets/aistudio/**/*',
            '!assets/aistudio/official_logo_hd.png',
          ],
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//, /\/api\//, /\/ws\//],
          runtimeCaching: [
            {
              urlPattern: /\/api\//i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/assets\/.*\.pdf$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'sgm-pdf-docs-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|mjs|ico)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'sgm-static-assets-cache-v2',
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: {
                  statuses: [200],
                },
                plugins: [
                  {
                    cacheWillUpdate: async ({ response }: { response: Response }) => {
                      if (!response || response.status !== 200) return null;
                      const ct = (response.headers.get('content-type') || '').toLowerCase();
                      if (ct.includes('text/html')) return null;
                      return response;
                    },
                  },
                ],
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
          // Keep plugin devOptions disabled: Vite 8 throws SendBeforeConnectError when
          // pwa-entry-point-loaded calls import.meta.hot.send before WS connect
          // (and HMR is disabled via DISABLE_HMR=true in AI Studio).
          // In dev/preview, src/utils/offlineCache.ts registers /sw.js served by server.ts directly.
          enabled: false,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
    ],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 1800,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('firebase') || id.includes('@firebase')) return 'vendor-firebase';
            if (id.includes('/docx/')) return 'vendor-docx';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('pdfjs-dist') || id.includes('jspdf')) return 'vendor-pdf';
            if (id.includes('exceljs')) return 'vendor-excel';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
            return undefined;
          },
        },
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
