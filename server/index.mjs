import http from 'node:http'
import { DATABASE_URL, IS_PRODUCTION, PORT } from './config.mjs'
import { closeDatabase, openDatabase } from './db.mjs'
import { autoSubmitExpiredAttempts } from './attempts.mjs'
import { createApp } from './app.mjs'

function describeDatabaseUrl(value) {
  try {
    const url = new URL(value)
    const credentials = url.username ? `${url.username}@` : ''
    const port = url.port ? `:${url.port}` : ''
    return `${url.protocol}//${credentials}${url.hostname}${port}${url.pathname}`
  } catch {
    return 'PostgreSQL'
  }
}

let db
try {
  db = await openDatabase(DATABASE_URL)
} catch (error) {
  console.error('[bppi] gagal menyiapkan PostgreSQL:', error.message)
  process.exit(1)
}

const app = createApp(db)
const server = http.createServer(app)

const sweeper = setInterval(async () => {
  try {
    const count = await autoSubmitExpiredAttempts(db)
    if (count > 0) {
      console.log(`[bppi] ${count} sesi ujian dikumpulkan otomatis karena waktu habis`)
    }
  } catch (error) {
    console.error('[bppi] gagal memeriksa batas waktu:', error)
  }
}, 30_000)
sweeper.unref()

server.listen(PORT, () => {
  console.log(
    `[bppi] server berjalan di http://localhost:${PORT} (${IS_PRODUCTION ? 'produksi' : 'pengembangan'})`,
  )
  console.log(`[bppi] basis data: ${describeDatabaseUrl(DATABASE_URL)}`)
})

let shuttingDown = false

async function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`[bppi] ${signal} diterima, menutup server...`)

  clearInterval(sweeper)
  setTimeout(() => {
    console.error('[bppi] penutupan melewati batas waktu, keluar paksa')
    process.exit(1)
  }, 8_000).unref()
  await new Promise((resolve) => server.close(resolve))

  try {
    await closeDatabase(db)
    console.log('[bppi] server berhenti dengan rapi')
    process.exit(0)
  } catch (error) {
    console.error('[bppi] gagal menutup koneksi PostgreSQL:', error)
    process.exit(1)
  }
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('unhandledRejection', (error) => {
  console.error('[bppi] promise ditolak tanpa penanganan:', error)
})
