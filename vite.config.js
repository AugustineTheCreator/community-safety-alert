import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// GitHub Pages has no SPA routing: refreshing /community-safety-alert/dashboard
// would 404. Serving a copy of index.html as 404.html lets React Router handle it.
function spaFallback() {
  return {
    name: 'spa-404-fallback',
    apply: 'build',
    closeBundle() {
      const indexHtml = fileURLToPath(new URL('./dist/index.html', import.meta.url))
      const notFoundHtml = fileURLToPath(new URL('./dist/404.html', import.meta.url))
      copyFileSync(indexHtml, notFoundHtml)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), spaFallback()],
  base: '/community-safety-alert/',
})
