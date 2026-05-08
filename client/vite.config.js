import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const keyPath = path.resolve(__dirname, '../server/certs/key.pem')
const certPath = path.resolve(__dirname, '../server/certs/cert.pem')
const hasHttpsCerts = fs.existsSync(keyPath) && fs.existsSync(certPath)
const httpsConfig = hasHttpsCerts
  ? {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  }
  : false

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    https: httpsConfig,
    port: 5173,
    strictPort: false,
  },
})
