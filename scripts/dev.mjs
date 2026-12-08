import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const children = []

function run(label, args, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  })
  child.on('exit', (code, signal) => {
    if (signal) return
    if (code !== 0) {
      console.error(`[dev] ${label} berhenti dengan kode ${code}`)
    }
    stopAll(child)
  })
  children.push(child)
  return child
}

function stopAll(except) {
  for (const child of children) {
    if (child === except || child.killed) continue
    child.kill()
  }
}

process.on('SIGINT', () => {
  stopAll(null)
  process.exit(0)
})
process.on('SIGTERM', () => {
  stopAll(null)
  process.exit(0)
})

run('server', ['server/index.mjs'])
run('vite', [path.join('node_modules', 'vite', 'bin', 'vite.js')])
