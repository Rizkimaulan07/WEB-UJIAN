import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Client } = pg
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = 3101
const base = `http://127.0.0.1:${port}`
const sourceUrl = (process.env.DATABASE_URL || '').trim()
if (!sourceUrl) {
  console.error('DATABASE_URL belum diatur. Jalankan lewat npm run smoke atau isi .env.')
  process.exit(1)
}

const smokeDbName = `bppi_smoke_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
if (!/^[a-z0-9_]+$/.test(smokeDbName)) {
  throw new Error('Nama database smoke tidak valid.')
}

function databaseUrlFor(name) {
  const url = new URL(sourceUrl)
  url.pathname = `/${name}`
  return url.toString()
}

const adminUrl = databaseUrlFor('postgres')
const smokeUrl = databaseUrlFor(smokeDbName)

async function createSmokeDatabase() {
  const client = new Client({ connectionString: adminUrl })
  await client.connect()
  try {
    await client.query(
      `CREATE DATABASE "${smokeDbName}" ENCODING 'UTF8' TEMPLATE template0`,
    )
  } finally {
    await client.end()
  }
}

async function dropSmokeDatabase() {
  const client = new Client({ connectionString: adminUrl })
  await client.connect()
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [smokeDbName],
    )
    await client.query(`DROP DATABASE IF EXISTS "${smokeDbName}"`)
  } finally {
    await client.end()
  }
}

const questions = JSON.parse(
  fs.readFileSync(path.join(root, 'server', 'data', 'questions.json'), 'utf8'),
)
const questionById = new Map(questions.map((question) => [question.id, question]))

let server = null
let serverLog = ''

function stopServer() {
  if (server && !server.killed) server.kill()
}

async function waitForServer() {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/api/health`)
      if (response.ok) return
    } catch {
      // server belum siap
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error(`Server tidak siap.\n${serverLog}`)
}

async function api(pathname, options = {}) {
  const headers = { ...(options.headers ?? {}) }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.cookie) headers.cookie = options.cookie
  const response = await fetch(`${base}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  return { response, status: response.status, data }
}

async function login(username, password) {
  const result = await api('/api/auth/login', {
    method: 'POST',
    body: { username, password },
  })
  assert.equal(result.status, 200, `login ${username} gagal: ${JSON.stringify(result.data)}`)
  const cookies = result.response.headers.getSetCookie()
  const session = cookies.find((cookie) => cookie.startsWith('bppi_session='))
  assert.ok(session, 'cookie sesi tidak dikirim')
  assert.match(session, /HttpOnly/i)
  assert.match(session, /SameSite=Lax/i)
  return { user: result.data.user, cookie: session.split(';')[0] }
}

let passed = 0
function ok(label) {
  passed += 1
  console.log(`  ✓ ${label}`)
}

try {
  await createSmokeDatabase()
  console.log(`  · database sementara: ${smokeDbName}`)

  server = spawn(process.execPath, ['server/index.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: smokeUrl,
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', (chunk) => {
    serverLog += chunk
  })
  server.stderr.on('data', (chunk) => {
    serverLog += chunk
  })

  await waitForServer()

  const health = await api('/api/health')
  assert.equal(health.status, 200)
  assert.equal(health.data.ok, true)
  ok('health check dan basis data PostgreSQL')

  const me = await api('/api/auth/me')
  assert.equal(me.status, 401)
  ok('sesi belum masuk ditolak')

  const evilOrigin = await api('/api/auth/login', {
    method: 'POST',
    body: { username: '2025001', password: 'bppi123' },
    headers: { origin: 'https://evil.example' },
  })
  assert.equal(evilOrigin.status, 403)
  ok('permintaan lintas situs ditolak')

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { username: '2025001', password: 'salah' },
  })
  assert.equal(badLogin.status, 401)
  ok('kata sandi salah ditolak')

  const student = await login('2025001', 'bppi123')
  assert.equal(student.user.role, 'siswa')
  assert.equal(student.user.className, 'XII RPL 1')
  ok('login siswa dan cookie HttpOnly')

  const examList = await api('/api/exams', { cookie: student.cookie })
  assert.equal(examList.status, 200)
  assert.equal(examList.data.exams.length, 3)
  const mathExam = examList.data.exams.find((exam) => exam.id === 'pts-matematika')
  assert.ok(mathExam)
  assert.equal(mathExam.token, undefined, 'token ujian asli bocor ke klien')
  const demoExam = examList.data.exams.find((exam) => exam.isDemo)
  assert.equal(demoExam.token, 'DEMO')
  ok('daftar ujian dari server; token asli tidak bocor')

  const wrongToken = await api('/api/exams/pts-matematika/start', {
    method: 'POST',
    body: { token: 'SALAH' },
    cookie: student.cookie,
  })
  assert.equal(wrongToken.status, 403)
  ok('token ujian salah ditolak server')

  const started = await api('/api/exams/pts-matematika/start', {
    method: 'POST',
    body: { token: 'MTK2026' },
    cookie: student.cookie,
  })
  assert.equal(started.status, 200, JSON.stringify(started.data))
  const bundle = started.data
  assert.equal(bundle.attempt.status, 'active')
  assert.equal(bundle.questions.length, 12)
  assert.equal(bundle.attempt.questionIds.length, 12)
  assert.ok(bundle.questions.every((question) => question.answer === undefined))
  assert.ok(
    Math.abs(bundle.attempt.deadline - bundle.attempt.startedAt - 60 * 60_000) < 1000,
  )
  assert.ok(bundle.serverTime > 0)
  ok('mulai ujian, soal server tanpa kunci jawaban, durasi 60 menit')

  const gradableIds = bundle.attempt.questionIds.filter((id) => {
    const question = questionById.get(id)
    return question && question.type !== 'essay'
  })
  const questionA = questionById.get(gradableIds[0])
  const questionB = questionById.get(gradableIds[1])
  const questionC = bundle.attempt.questionIds.find(
    (id) => id !== questionA.id && id !== questionB.id,
  )
  const expectedScore = questionA.points + questionB.points

  const patched = await api(`/api/attempts/${encodeURIComponent(bundle.attempt.key)}`, {
    method: 'PATCH',
    body: {
      answers: {
        [questionA.id]: questionA.answer,
        [questionB.id]: questionB.answer,
      },
      flagged: [questionC],
      currentIndex: 2,
    },
    cookie: student.cookie,
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.data.attempt.answers[questionA.id], questionA.answer)
  assert.equal(patched.data.attempt.flagged.length, 1)
  assert.equal(patched.data.attempt.currentIndex, 2)
  ok('autosave jawaban, ragu-ragu, dan posisi soal')

  const attemptKey = encodeURIComponent(bundle.attempt.key)
  for (const [index, type] of ['visibility', 'shortcut', 'resize'].entries()) {
    const violation = await api(`/api/attempts/${attemptKey}/violations`, {
      method: 'POST',
      body: { type, label: `Uji ${type}`, id: `smoke-violation-${index}` },
      cookie: student.cookie,
    })
    assert.equal(violation.status, 200)
    assert.equal(violation.data.count, index + 1)
    assert.equal(violation.data.locked, index === 2)
  }
  ok('tiga pelanggaran mengunci ujian')

  const lockedPatch = await api(`/api/attempts/${attemptKey}`, {
    method: 'PATCH',
    body: { answers: { [questionC]: 'a' } },
    cookie: student.cookie,
  })
  assert.equal(lockedPatch.status, 423)
  ok('jawaban ditolak saat ujian terkunci')

  const wrongPin = await api(`/api/attempts/${attemptKey}/unlock`, {
    method: 'POST',
    body: { pin: '000000' },
    cookie: student.cookie,
  })
  assert.equal(wrongPin.status, 403)

  const unlocked = await api(`/api/attempts/${attemptKey}/unlock`, {
    method: 'POST',
    body: { pin: '246810' },
    cookie: student.cookie,
  })
  assert.equal(unlocked.status, 200)
  assert.equal(unlocked.data.attempt.status, 'active')
  ok('PIN pengawas salah ditolak dan PIN benar membuka kunci')

  const submitted = await api(`/api/attempts/${attemptKey}/submit`, {
    method: 'POST',
    body: { autoSubmitted: false },
    cookie: student.cookie,
  })
  assert.equal(submitted.status, 200)
  assert.equal(submitted.data.attempt.status, 'submitted')
  assert.equal(submitted.data.attempt.score, expectedScore)
  assert.equal(submitted.data.attempt.graded, true)
  assert.equal(submitted.data.attempt.violations.length, 3)
  ok(`pengumpulan dan penilaian otomatis di server (${expectedScore} poin)`)

  const results = await api('/api/results', { cookie: student.cookie })
  assert.equal(results.status, 200)
  assert.equal(results.data.results.length, 1)
  assert.equal(results.data.results[0].score, expectedScore)
  ok('hasil siswa tersedia dari server')

  const guru = await login('dedi', 'guru123')
  assert.equal(guru.user.role, 'guru')
  const overview = await api('/api/staff/overview', { cookie: guru.cookie })
  assert.equal(overview.status, 200)
  assert.equal(overview.data.counts.submitted, 1)
  assert.equal(overview.data.counts.violations, 3)
  assert.equal(overview.data.attempts[0].student.name, 'Aulia Rahma Putri')
  ok('monitoring guru: ringkasan dan daftar sesi')

  const staffDetail = await api(
    `/api/staff/attempts/${attemptKey}`,
    { cookie: guru.cookie },
  )
  assert.equal(staffDetail.status, 200)
  assert.equal(staffDetail.data.student.username, '2025001')
  assert.ok(staffDetail.data.questions.some((question) => question.answer !== undefined))
  ok('detail sesi untuk guru menyertakan kunci jawaban')

  const staffResults = await api('/api/staff/results', { cookie: guru.cookie })
  assert.equal(staffResults.status, 200)
  assert.equal(staffResults.data.results[0].studentName, 'Aulia Rahma Putri')

  const csv = await api('/api/staff/results.csv', { cookie: guru.cookie })
  assert.equal(csv.status, 200)
  assert.match(csv.data, /Nama,NIS,Kelas/)
  assert.match(csv.data, /Aulia Rahma Putri/)
  ok('rekap hasil dan unduhan CSV guru')

  const admin = await login('admin', 'admin123')
  assert.equal(admin.user.role, 'admin')
  const adminUsers = await api('/api/admin/users', { cookie: admin.cookie })
  assert.equal(adminUsers.status, 200)
  assert.equal(adminUsers.data.users.length, 5)
  assert.equal(
    adminUsers.data.users.filter((user) => user.role === 'siswa').length,
    3,
  )
  ok('panel admin: daftar pengguna dan peran')

  const invalidToken = await api('/api/admin/exams/pts-matematika', {
    method: 'PATCH',
    body: { token: 'x' },
    cookie: admin.cookie,
  })
  assert.equal(invalidToken.status, 400)

  const tokenUpdate = await api('/api/admin/exams/pts-matematika', {
    method: 'PATCH',
    body: { token: 'MTK2027', status: 'closed' },
    cookie: admin.cookie,
  })
  assert.equal(tokenUpdate.status, 200)
  assert.equal(tokenUpdate.data.exam.token, 'MTK2027')
  assert.equal(tokenUpdate.data.exam.status, 'closed')
  ok('admin dapat mengubah token dan status ujian')

  const resetWrong = await api('/api/admin/reset-demo', {
    method: 'POST',
    body: { confirm: 'hapus' },
    cookie: admin.cookie,
  })
  assert.equal(resetWrong.status, 400)

  const reset = await api('/api/admin/reset-demo', {
    method: 'POST',
    body: { confirm: 'RESET' },
    cookie: admin.cookie,
  })
  assert.equal(reset.status, 200)
  assert.equal(reset.data.deletedAttempts, 1)
  assert.equal(reset.data.deletedViolations, 3)
  ok('reset data demo admin menghapus sesi dan pelanggaran')

  const afterReset = await api('/api/staff/overview', { cookie: guru.cookie })
  assert.equal(afterReset.data.counts.total, 0)
  ok('ringkasan guru konsisten setelah reset')

  const demoStarted = await api('/api/exams/simulasi-cepat/start', {
    method: 'POST',
    body: { token: 'DEMO' },
    cookie: student.cookie,
  })
  assert.equal(demoStarted.status, 200, JSON.stringify(demoStarted.data))
  const demoKey = encodeURIComponent(demoStarted.data.attempt.key)
  const demoSubmitted = await api(`/api/attempts/${demoKey}/submit`, {
    method: 'POST',
    body: { autoSubmitted: false },
    cookie: student.cookie,
  })
  assert.equal(demoSubmitted.status, 200)
  assert.equal(demoSubmitted.data.attempt.status, 'submitted')
  const demoReset = await api(`/api/attempts/${demoKey}/reset-demo`, {
    method: 'POST',
    cookie: student.cookie,
  })
  assert.equal(demoReset.status, 200)
  const demoGone = await api(`/api/attempts/${demoKey}`, {
    cookie: student.cookie,
  })
  assert.equal(demoGone.status, 404)
  ok('simulasi siswa dapat dimulai, dikumpulkan, dan direset')

  const loggedOut = await api('/api/auth/logout', {
    method: 'POST',
    cookie: student.cookie,
  })
  assert.equal(loggedOut.status, 200)
  const afterLogout = await api('/api/auth/me', { cookie: student.cookie })
  assert.equal(afterLogout.status, 401)
  ok('logout menghapus sesi')

  console.log(`\nSMOKE TEST LULUS — ${passed} pemeriksaan.`)
} catch (error) {
  console.error('\nSMOKE TEST GAGAL')
  console.error(error)
  if (serverLog) console.error(`\nLog server:\n${serverLog}`)
  process.exitCode = 1
} finally {
  stopServer()
  if (server) {
    await new Promise((resolve) => {
      if (server.exitCode !== null) return resolve()
      server.once('exit', resolve)
      setTimeout(resolve, 3000)
    })
  }
  try {
    await dropSmokeDatabase()
  } catch (error) {
    console.error(
      `Gagal menghapus database sementara ${smokeDbName}:`,
      error.message,
    )
  }
}
