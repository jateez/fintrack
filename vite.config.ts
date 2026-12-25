import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const pwa = VitePWA({
  registerType: 'autoUpdate',
  manifest: {
    name: 'Fintrack',
    short_name: 'Fintrack',
    description: 'Personal spending tracker',
    start_url: '/',
    display: 'standalone',
    background_color: '#f9f9f9',
    theme_color: '#f9f9f9',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      // The artwork stays inside the area Android keeps when it crops icons to a shape.
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: { navigateFallbackDenylist: [/^\/api\//] },
}).map((plugin) => ({
  ...plugin,
  applyToEnvironment: ({ name }: { name: string }) => name === 'client',
}))

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare(), pwa],
})
