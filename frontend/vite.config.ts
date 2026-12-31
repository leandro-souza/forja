import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// O Forja é publicado como aplicativo no Claude: todos os arquivos são carregados por caminho relativo.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
})
