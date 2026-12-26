import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  publicDir: 'publico',
  build: { outDir: 'dist' },
  server: { proxy: { '/api': 'http://127.0.0.1:3080' } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'Sazón',
        short_name: 'Sazón',
        description: 'Qué cocinar con lo que tienes',
        lang: 'es-MX',
        display: 'standalone',
        start_url: '/',
        background_color: '#f1f4f5',
        theme_color: '#f1f4f5',
        icons: [
          { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La fuente también queda guardada, para cocinar sin conexión.
        globPatterns: ['**/*.{js,css,html,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        importScripts: ['/avisos-sw.js'],
        runtimeCaching: [
          {
            // Para poder elegir y cocinar aunque falle la red.
            urlPattern: ({ url }) => url.pathname === '/api/recetario',
            handler: 'NetworkFirst',
            options: { cacheName: 'recetario', networkTimeoutSeconds: 4 },
          },
        ],
      },
    }),
  ],
});
