import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const SHORTCUT_ICONS = [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }];

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:8787' } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      workbox: { importScripts: ['/share-target.js'], navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//] },
      manifest: {
        name: 'House Ledger',
        short_name: 'Ledger',
        description: 'Record house expenses with receipts',
        categories: ['finance'],
        display: 'standalone',
        id: '/',
        start_url: '/',
        theme_color: '#1f6f54',
        background_color: '#f5f6f4',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
        shortcuts: [
          { name: 'Add expense', url: '/?tab=add', icons: SHORTCUT_ICONS },
          { name: 'Entries', url: '/?tab=entries', icons: SHORTCUT_ICONS },
          { name: 'Report', url: '/?tab=report', icons: SHORTCUT_ICONS },
        ],
        share_target: {
          action: '/share',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { files: [{ name: 'receipts', accept: ['image/*', 'application/pdf'] }] },
        },
      },
    }),
  ],
});
