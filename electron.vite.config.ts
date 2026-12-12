import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  main: {},
  preload: { build: { externalizeDeps: false } },
  renderer: {
    plugins: [
      react(),
      tailwind(),
      {
        // The CSP would block Vite's dev preamble; it only applies to builds.
        name: 'csp-only-in-build',
        apply: 'serve',
        transformIndexHtml: (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
      },
    ],
  },
})
