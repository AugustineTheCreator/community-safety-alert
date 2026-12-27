import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { copyFileSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Resvg } from '@resvg/resvg-js'

// GitHub Pages has no SPA routing: refreshing /community-safety-alert/dashboard
// would 404. Serving a copy of index.html as 404.html lets React Router handle it.
function spaFallback() {
  let outDir = 'dist'
  return {
    name: 'spa-404-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'))
    },
  }
}

// App icons: the PNG sizes phones need are drawn from the SVGs in icons-src/ at build
// time, so only text files live in the repo.
const ICONS = [
  ['icon-rounded.svg', 192, 'pwa-192.png'],
  ['icon-rounded.svg', 512, 'pwa-512.png'],
  ['icon-maskable.svg', 512, 'maskable-512.png'],
  ['icon-square.svg', 180, 'apple-touch-icon.png'],
  ['icon-rounded.svg', 32, 'favicon-32.png'],
  ['icon-report.svg', 96, 'shortcut-report-96.png'],
]
function appIcons() {
  return {
    name: 'app-icons',
    apply: 'build',
    generateBundle() {
      for (const [src, size, fileName] of ICONS) {
        const svg = readFileSync(new URL('./icons-src/' + src, import.meta.url))
        const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
        this.emitFile({ type: 'asset', fileName: 'icons/' + fileName, source: png })
      }
      // The picture shown when the app's link is shared (WhatsApp, Facebook, X...).
      // Its text is already drawn as shapes, so no fonts are needed here.
      const og = readFileSync(new URL('./icons-src/og-image.svg', import.meta.url))
      const ogPng = new Resvg(og, { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: false } }).render().asPng()
      this.emitFile({ type: 'asset', fileName: 'og-image.png', source: ogPng })
      // One per type of report, for a shared report whose own picture isn't drawn yet.
      const cards = new URL('./icons-src/cards/', import.meta.url)
      for (const f of readdirSync(cards)) {
        const png = new Resvg(readFileSync(new URL(f, cards)), { fitTo: { mode: 'width', value: 1200 }, font: { loadSystemFonts: false } }).render().asPng()
        this.emitFile({ type: 'asset', fileName: `cards/${f.replace('.svg', '.png')}`, source: png })
      }
    },
  }
}

// The app is built twice (npm run build): for GitHub Pages, and again (WEB=1, into dist/web) for the short
// address, safetyalert.pages.dev, where the helper on Cloudflare serves that copy (scripts/preview/worker.js).
const WEB = Boolean(process.env.WEB)
const BASE = WEB ? '/' : '/community-safety-alert/'
const GITHUB = 'https://augustinethecreator.github.io/community-safety-alert/'
const webAddress = {
  name: 'web-address',
  transformIndexHtml: (html) => (WEB ? html.replaceAll(GITHUB, 'https://safetyalert.pages.dev/') : html),
}

// Tells the link previewer (scripts/preview/worker.js) which database to read. Not a secret: the app
// itself has the same name in its code, and the rules decide what anyone can read.
function previewConfig() {
  let projectId = ''
  return {
    name: 'preview-config',
    apply: 'build',
    configResolved(config) {
      projectId = config.env.VITE_PROJECT_ID || process.env.VITE_PROJECT_ID || ''
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'preview.json', source: JSON.stringify({ projectId }) })
    },
  }
}

// Installable app: manifest (name, icons, Home Screen shortcut) + a service worker that
// caches the app itself so it opens fast and works offline. Reports come from Firestore's
// own offline cache (see src/firebase.js); map tiles are cached as they're viewed.
const pwa = VitePWA({
  registerType: 'prompt', // the app picks a safe moment to switch, without asking (src/lib/autoUpdate.js)
  injectRegister: false,
  includeAssets: ['icons/icon.svg'],
  manifest: {
    id: BASE,
    name: 'Community Safety Alert',
    short_name: 'Safety Alert',
    description: 'See and report safety incidents in your community, in real time.',
    start_url: BASE + '?source=app',
    scope: BASE,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f3f4f6',
    theme_color: '#2563eb',
    lang: 'en-NG',
    categories: ['news', 'utilities', 'lifestyle'],
    icons: [
      { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Report an incident',
        short_name: 'Report',
        url: BASE + 'new?source=shortcut',
        icons: [{ src: 'icons/shortcut-report-96.png', sizes: '96x96', type: 'image/png' }],
      },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
    globIgnores: ['404.html', 'og-image.png', 'cards/**'],
    navigateFallback: BASE + 'index.html',
    cleanupOutdatedCaches: true,
    // Phone notifications: shows pushes from the news runner (public/push-sw.js).
    // Raise the number when that file changes, so phones don't keep a cached copy.
    importScripts: ['push-sw.js?v=4'],
    runtimeCaching: [
      {
        // OpenStreetMap tiles: keep the ones people have seen, for offline maps.
        urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.*/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'osm-tiles',
          expiration: { maxEntries: 300, maxAgeSeconds: 7 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
})

// Version stamp saved with each day's activity record: build date + commit.
const APP_VERSION = `${new Date().toISOString().slice(0, 10)}-${(process.env.GITHUB_SHA || 'local').slice(0, 7)}`

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), appIcons(), previewConfig(), webAddress, pwa, spaFallback()],
  base: BASE,
  build: { outDir: WEB ? 'dist/web' : 'dist' },
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
})
