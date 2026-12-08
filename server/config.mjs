import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url))
export const ROOT_DIR = path.resolve(SERVER_DIR, '..')
export const DATA_DIR = process.env.BPPI_DATA_DIR
  ? path.resolve(process.env.BPPI_DATA_DIR)
  : path.join(SERVER_DIR, 'data')
export const DATABASE_URL = (process.env.DATABASE_URL || '').trim()
export const PORT = Number(process.env.PORT || 3001)
export const IS_PRODUCTION = process.env.NODE_ENV === 'production'
export const APP_VERSION = '0.3.0'
export const SESSION_COOKIE = 'bppi_session'
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000
export const SUPERVISOR_PIN = process.env.BPPI_SUPERVISOR_PIN || '246810'
export const DEMO_MODE = process.env.BPPI_DEMO !== 'false'
export const ALLOWED_ORIGINS = new Set(
  (
    process.env.BPPI_ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3001,http://127.0.0.1:3001'
  )
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
)
