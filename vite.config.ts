import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:8787' } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      workbox: { navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//] },
      manifest: {
        name: 'House Ledger',
        short_name: 'Ledger',
        display: 'standalone',
        start_url: '/',
        theme_color: '#1f6f54',
        background_color: '#f5f6f4',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
});
