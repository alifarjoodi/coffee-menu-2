import { defineConfig, loadEnv } from 'vite'
// @ts-expect-error shared Node middleware is plain JavaScript
import { cmsMiddleware } from './cms-proxy.mjs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), { name: 'eshobe-cms-gateway', configureServer(server) { server.middlewares.use(cmsMiddleware({ ...loadEnv(mode, process.cwd(), 'ESHOBE_'), ...process.env })) }, configurePreviewServer(server) { server.middlewares.use(cmsMiddleware({ ...loadEnv(mode, process.cwd(), 'ESHOBE_'), ...process.env })) } }],
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  server: { host: '0.0.0.0', port: 5173, allowedHosts: ['.e2b.app'] },
  preview: { host: '0.0.0.0', allowedHosts: ['.e2b.app'] },
}))
