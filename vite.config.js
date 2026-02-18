import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // registerType: 'autoUpdate' ensures users always have the latest version 
      // of your quiz without manual refreshing.
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'Brains CSE Reviewer',
        short_name: 'BrainsCSE',
        description: 'Comprehensive Reviewer for Civil Service Exam',
        theme_color: '#14522E', // Match your branding
        background_color: '#ffffff',
        display: 'standalone', // Hides browser address bar on mobile
        orientation: 'portrait',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable' // Required for a clean look on Android
          }
        ]
      }
    })
  ],
})