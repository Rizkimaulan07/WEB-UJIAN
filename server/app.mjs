import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import helmet from 'helmet'
import {
  ALLOWED_ORIGINS,
  APP_VERSION,
  DATA_DIR,
  DEMO_MODE,
  IS_PRODUCTION,
  ROOT_DIR,
  SESSION_COOKIE,
  SESSION_TTL_MS,
} from './config.mjs'
import {
  audit,
  mapAttempt,
  mapExam,
  mapUser,
  parseJson,
} from './db.mjs'
import {
  buildAttemptView,
  ensureAttemptFresh,
  getAttemptRow,
  getExamRow,
  getViolations,
  listExamsForStaff,
  listExamsForStudent,
  listResultsForStaff,
  listResultsForStudent,
  listAttemptsForStaff,
  recordViolation,
  resetDemoAttempt,
  startAttempt,
  staffOverview,
  submitAttempt,
  unlockAttempt,
  updateAnswerProgress,
  autoSubmitExpiredAttempts,
} from './attempts.mjs'
import { HttpError } from './http-error.mjs'
import {
  createRateLimiter,
  createSessionToken,
  hashFingerprint,
  parseCookies,
  verifyPassword,
  verifyPin,
} from './security.mjs'

function asString(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function normalizeUsername(value) {
  return asString(value, 80).toLowerCase()
}

async function sessionUser(db, req) {
  const token = parseCookies(req.headers.cookie ?? '')[SESSION_COOKIE]
  if (!token) return null
  const row = await db.get(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    [hashFingerprint(token), Date.now()],
  )
  return mapUser(row)
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PRODUCTION,
    maxAge: SESSION_TTL_MS,
    path: '/',
  })
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: IS_PRODUCTION,
    path: '/',
  })
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      message: 'Sesi berakhir. Silakan masuk kembali.',
      code: 'unauthorized',
    })
  }
  next()
}

function requireStudent(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Sesi berakhir.', code: 'unauthorized' })
  }
  if (req.user.role !== 'siswa') {
    return res.status(403).json({ message: 'Akses hanya untuk siswa.', code: 'forbidden' })
  }
  next()
}

function requireStaff(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Sesi berakhir.', code: 'unauthorized' })
  }
  if (req.user.role !== 'guru' && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Akses khusus guru dan admin.', code: 'forbidden' })
  }
  next()
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Sesi berakhir.', code: 'unauthorized' })
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Akses khusus admin.', code: 'forbidden' })
  }
  next()
}

function assertAttemptAccess(attemptRow, user) {
  if (!attemptRow) throw new HttpError(404, 'Sesi ujian tidak ditemukan.', 'not_found')
  if (user.role === 'siswa' && attemptRow.student_id !== user.id) {
    throw new HttpError(403, 'Kamu tidak berhak mengakses sesi ujian ini.', 'forbidden')
  }
}

async function getAttemptByKey(db, key, user) {
  const row = await ensureAttemptFresh(db, await getAttemptRow(db, key))
  assertAttemptAccess(row, user)
  return row
}

function csvCell(value) {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

function sameOriginGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.get('origin')
  if (!origin) return next()

  let originHost = ''
  try {
    originHost = new URL(origin).host
  } catch {
    return res.status(403).json({ message: 'Origin tidak valid.', code: 'invalid_origin' })
  }

  if (originHost === req.get('host') || ALLOWED_ORIGINS.has(origin)) return next()
  return res.status(403).json({ message: 'Permintaan lintas situs ditolak.', code: 'invalid_origin' })
}

async function getPinSetting(db) {
  const row = await db.get("SELECT value FROM settings WHERE key = 'supervisor_pin'")
  return row ? parseJson(row.value, null) : null
}

export function createApp(db) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'same-origin' },
    }),
  )
  app.use(express.json({ limit: '64kb' }))
  app.use((req, res, next) => {
    const startedAt = Date.now()
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        const duration = Date.now() - startedAt
        console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`)
      }
    })
    next()
  })
  app.use(sameOriginGuard)
  app.use(async (req, res, next) => {
    req.user = await sessionUser(db, req)
    next()
  })

  const loginLimiter = createRateLimiter({ limit: 12, windowMs: 5 * 60_000 })
  const loginIpLimiter = createRateLimiter({ limit: 40, windowMs: 5 * 60_000 })
  const startLimiter = createRateLimiter({ limit: 15, windowMs: 60_000 })
  const unlockLimiter = createRateLimiter({ limit: 8, windowMs: 5 * 60_000 })
  const violationLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 })

  app.get('/api/health', async (req, res) => {
    let database = 'ok'
    try {
      await db.query('SELECT 1 AS ok')
    } catch {
      database = 'error'
    }
    res.json({
      ok: database === 'ok',
      version: APP_VERSION,
      serverTime: Date.now(),
      uptimeSeconds: Math.round(process.uptime()),
      database,
      demoMode: DEMO_MODE,
    })
  })

  app.get('/api/time', (req, res) => {
    res.json({ serverTime: Date.now() })
  })

  app.get('/api/demo-accounts', (req, res) => {
    if (!DEMO_MODE) {
      return res.json({ accounts: [], serverTime: Date.now() })
    }
    const accounts = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, 'accounts.json'), 'utf8'),
    )
    const onePerRole = ['siswa', 'guru', 'admin']
      .map((role) => accounts.find((account) => account.role === role))
      .filter(Boolean)
      .map((account) => ({
        username: account.username,
        name: account.name,
        role: account.role,
        password: account.password,
      }))
    res.json({ accounts: onePerRole, serverTime: Date.now() })
  })

  app.post('/api/auth/login', async (req, res) => {
    const username = normalizeUsername(req.body?.username)
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    if (!username || !password) {
      throw new HttpError(400, 'NIS/nama pengguna dan kata sandi wajib diisi.', 'invalid_input')
    }

    const ipKey = req.ip ?? 'unknown'
    if (!loginIpLimiter(ipKey) || !loginLimiter(`${ipKey}:${username}`)) {
      throw new HttpError(
        429,
        'Terlalu banyak percobaan masuk. Coba lagi dalam beberapa menit.',
        'rate_limited',
      )
    }

    const row = await db.get('SELECT * FROM users WHERE lower(username) = ?', [username])
    if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
      await audit(db, {
        actorId: row?.id ?? null,
        action: 'auth.login_failed',
        target: username,
      })
      throw new HttpError(401, 'NIS/nama pengguna atau kata sandi tidak sesuai.', 'invalid_credentials')
    }

    const user = mapUser(row)
    const token = createSessionToken()
    const now = Date.now()
    await db.run(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      [hashFingerprint(token), user.id, now, now + SESSION_TTL_MS],
    )
    await db.run('DELETE FROM sessions WHERE expires_at <= ?', [now])

    const sessionCount = await db.get(
      'SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?',
      [user.id],
    )
    if ((sessionCount?.count ?? 0) > 8) {
      await db.run(
        `DELETE FROM sessions WHERE token IN (
          SELECT token FROM sessions WHERE user_id = ? ORDER BY created_at ASC LIMIT ?
        )`,
        [user.id, sessionCount.count - 8],
      )
    }

    setSessionCookie(res, token)
    await audit(db, { actorId: user.id, action: 'auth.login', target: user.username })
    res.json({ user, serverTime: now })
  })

  app.post('/api/auth/logout', async (req, res) => {
    const token = parseCookies(req.headers.cookie ?? '')[SESSION_COOKIE]
    if (token) {
      await db.run('DELETE FROM sessions WHERE token = ?', [hashFingerprint(token)])
    }
    clearSessionCookie(res)
    res.json({ ok: true })
  })

  app.get('/api/auth/me', (req, res) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Belum masuk.', code: 'unauthorized' })
    }
    res.json({ user: req.user, serverTime: Date.now() })
  })

  app.get('/api/exams', requireStudent, async (req, res) => {
    await autoSubmitExpiredAttempts(db)
    const exams = await listExamsForStudent(db, req.user)
    const attemptRows = await db.all(
      'SELECT * FROM attempts WHERE student_id = ?',
      [req.user.id],
    )
    const attemptsByExam = new Map()
    for (const row of attemptRows) {
      const attempt = mapAttempt(row)
      attemptsByExam.set(attempt.examId, {
        ...attempt,
        violations: await getViolations(db, attempt.key),
      })
    }
    res.json({
      exams: exams.map((exam) => ({
        ...exam,
        attempt: attemptsByExam.get(exam.id) ?? null,
      })),
      serverTime: Date.now(),
    })
  })

  app.get('/api/exams/:examId', requireStudent, async (req, res) => {
    const examRow = await getExamRow(db, req.params.examId)
    if (!examRow) throw new HttpError(404, 'Ujian tidak ditemukan.', 'not_found')
    const exam = mapExam(examRow)
    if (exam.className !== req.user.className) {
      throw new HttpError(403, 'Ujian ini bukan untuk kelasmu.', 'wrong_class')
    }
    const attemptRow = await getAttemptRow(db, `${req.user.id}:${exam.id}`)
    const attempt = attemptRow
      ? {
          ...mapAttempt(attemptRow),
          violations: await getViolations(db, attemptRow.key),
        }
      : null
    const [totalQuestions, totalPoints] = await Promise.all([
      db.get('SELECT COUNT(*) AS count FROM exam_questions WHERE exam_id = ?', [exam.id]),
      db.get(
        `SELECT COALESCE(SUM(q.points), 0) AS total
         FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.exam_id = ?`,
        [exam.id],
      ),
    ])
    res.json({
      exam: {
        ...exam,
        token: exam.isDemo ? exam.token : undefined,
        attempt,
        totalQuestions: totalQuestions?.count ?? 0,
        totalPoints: totalPoints?.total ?? 0,
      },
      serverTime: Date.now(),
    })
  })

  app.post('/api/exams/:examId/start', requireStudent, async (req, res) => {
    if (!startLimiter(`${req.user.id}:${req.ip}`)) {
      throw new HttpError(429, 'Terlalu banyak percobaan. Tunggu sebentar.', 'rate_limited')
    }
    const bundle = await startAttempt(db, {
      examId: req.params.examId,
      token: req.body?.token,
      user: req.user,
    })
    res.json(bundle)
  })

  app.get('/api/attempts/:key', requireAuth, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    const staff = req.user.role !== 'siswa'
    res.json(await buildAttemptView(db, attemptRow, { staff }))
  })

  app.patch('/api/attempts/:key', requireStudent, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    const updated = await updateAnswerProgress(db, attemptRow, req.body ?? {})
    const attempt = {
      ...mapAttempt(updated),
      violations: await getViolations(db, updated.key),
    }
    res.json({
      attempt,
      summary: {
        answered: Object.values(attempt.answers).filter(
          (value) => typeof value === 'string' && value.trim(),
        ).length,
        total: attempt.questionIds.length,
      },
      serverTime: Date.now(),
    })
  })

  app.post('/api/attempts/:key/violations', requireStudent, async (req, res) => {
    if (!violationLimiter(`${req.user.id}:${req.params.key}`)) {
      throw new HttpError(429, 'Terlalu banyak laporan pelanggaran.', 'rate_limited')
    }
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    const result = await recordViolation(db, attemptRow, req.body ?? {})
    res.json({
      ...result,
      attempt: {
        ...result.attempt,
        violations: result.violations,
      },
      serverTime: Date.now(),
    })
  })

  app.post('/api/attempts/:key/submit', requireStudent, async (req, res) => {
    let attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    if (attemptRow.status === 'active') {
      try {
        attemptRow = await updateAnswerProgress(db, attemptRow, req.body ?? {})
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 409) throw error
        attemptRow = await getAttemptByKey(db, req.params.key, req.user)
      }
    }
    if (attemptRow.status === 'submitted') {
      return res.json(await buildAttemptView(db, attemptRow, { includeToken: true }))
    }
    const submitted = await submitAttempt(db, attemptRow, {
      autoSubmitted: Boolean(req.body?.autoSubmitted),
      actorId: req.user.id,
    })
    res.json(await buildAttemptView(db, submitted, { includeToken: true }))
  })

  app.post('/api/attempts/:key/reset-demo', requireStudent, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    await resetDemoAttempt(db, attemptRow, { actorId: req.user.id })
    res.json({ ok: true, serverTime: Date.now() })
  })

  app.post('/api/attempts/:key/unlock', requireStudent, async (req, res) => {
    if (!unlockLimiter(`${req.user.id}:${req.ip}`)) {
      throw new HttpError(429, 'Terlalu banyak percobaan PIN. Tunggu beberapa menit.', 'rate_limited')
    }
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    if (attemptRow.status !== 'locked') {
      throw new HttpError(409, 'Ujian tidak sedang terkunci.', 'not_locked')
    }

    const pin = asString(req.body?.pin, 20)
    const stored = await getPinSetting(db)
    if (!stored || !verifyPin(pin, stored.salt, stored.hash)) {
      await audit(db, {
        actorId: req.user.id,
        action: 'attempt.unlock_failed',
        target: attemptRow.key,
      })
      throw new HttpError(403, 'PIN pengawas tidak sesuai.', 'invalid_pin')
    }

    const unlocked = await unlockAttempt(db, attemptRow, {
      actorId: req.user.id,
      method: 'supervisor_pin',
    })
    res.json(await buildAttemptView(db, unlocked, { includeToken: true }))
  })

  app.get('/api/results', requireStudent, async (req, res) => {
    res.json({
      results: await listResultsForStudent(db, req.user.id),
      serverTime: Date.now(),
    })
  })

  app.get('/api/staff/overview', requireStaff, async (req, res) => {
    res.json(await staffOverview(db))
  })

  app.get('/api/staff/exams', requireStaff, async (req, res) => {
    res.json({ exams: await listExamsForStaff(db), serverTime: Date.now() })
  })

  app.get('/api/staff/attempts', requireStaff, async (req, res) => {
    res.json({
      attempts: await listAttemptsForStaff(db, {
        examId: asString(req.query.examId, 80),
        status: asString(req.query.status, 20),
        query: asString(req.query.q, 80),
      }),
      serverTime: Date.now(),
    })
  })

  app.get('/api/staff/attempts/:key', requireStaff, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    const view = await buildAttemptView(db, attemptRow, { staff: true })
    const studentRow = await db.get('SELECT * FROM users WHERE id = ?', [
      attemptRow.student_id,
    ])
    res.json({
      ...view,
      student: mapUser(studentRow),
      violations: await getViolations(db, attemptRow.key),
      serverTime: Date.now(),
    })
  })

  app.post('/api/staff/attempts/:key/unlock', requireStaff, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    if (attemptRow.status !== 'locked') {
      throw new HttpError(409, 'Ujian tidak sedang terkunci.', 'not_locked')
    }
    const unlocked = await unlockAttempt(db, attemptRow, {
      actorId: req.user.id,
      method: 'staff_session',
    })
    res.json(await buildAttemptView(db, unlocked, { staff: true }))
  })

  app.post('/api/staff/attempts/:key/submit', requireStaff, async (req, res) => {
    const attemptRow = await getAttemptByKey(db, req.params.key, req.user)
    const submitted = await submitAttempt(db, attemptRow, {
      autoSubmitted: false,
      actorId: req.user.id,
    })
    res.json(await buildAttemptView(db, submitted, { staff: true }))
  })

  app.get('/api/staff/results', requireStaff, async (req, res) => {
    res.json({ results: await listResultsForStaff(db), serverTime: Date.now() })
  })

  app.get('/api/staff/results.csv', requireStaff, async (req, res) => {
    const results = await listResultsForStaff(db)
    const rows = [
      ['Nama', 'NIS', 'Kelas', 'Ujian', 'Mapel', 'Status', 'Nilai', 'Maksimal', 'Dinilai', 'Pelanggaran', 'Dikumpulkan', 'Otomatis'],
      ...results.map((result) => [
        result.studentName,
        result.studentUsername,
        result.studentClass,
        result.examTitle,
        result.examSubject,
        'Selesai',
        result.score ?? '',
        result.maxScore,
        result.graded ? 'Ya' : 'Menunggu esai',
        result.violationCount,
        result.submittedAt ? new Date(result.submittedAt).toISOString() : '',
        result.autoSubmitted ? 'Ya' : 'Tidak',
      ]),
    ]
    res
      .type('text/csv; charset=utf-8')
      .set('Content-Disposition', 'attachment; filename="hasil-ujian-bppi.csv"')
      .send(`\uFEFF${toCsv(rows)}`)
  })

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    const overview = await staffOverview(db)
    const userCounts = await db.all(
      'SELECT role, COUNT(*) AS count FROM users GROUP BY role',
    )
    res.json({
      ...overview,
      users: userCounts,
      server: {
        version: APP_VERSION,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        node: process.version,
      },
    })
  })

  app.get('/api/admin/users', requireAdmin, async (req, res) => {
    const rows = await db.all(
      `SELECT u.*, (SELECT COUNT(*) FROM attempts a WHERE a.student_id = u.id) AS attempt_count
       FROM users u ORDER BY u.role, u.name`,
    )
    res.json({
      users: rows.map((row) => ({
        ...mapUser(row),
        attemptCount: row.attempt_count,
      })),
      serverTime: Date.now(),
    })
  })

  app.get('/api/admin/exams', requireAdmin, async (req, res) => {
    res.json({ exams: await listExamsForStaff(db), serverTime: Date.now() })
  })

  app.patch('/api/admin/exams/:examId', requireAdmin, async (req, res) => {
    const examRow = await getExamRow(db, req.params.examId)
    if (!examRow) throw new HttpError(404, 'Ujian tidak ditemukan.', 'not_found')

    const updates = []
    const params = []
    const detail = {}

    if (req.body?.token !== undefined) {
      const token = asString(req.body.token, 32).toUpperCase()
      if (!/^[A-Z0-9]{4,32}$/.test(token)) {
        throw new HttpError(400, 'Token harus 4–32 karakter huruf/angka.', 'invalid_token')
      }
      updates.push('token = ?')
      params.push(token)
      detail.tokenChanged = true
    }

    if (req.body?.scheduleLabel !== undefined) {
      const label = asString(req.body.scheduleLabel, 120)
      if (!label) throw new HttpError(400, 'Label jadwal wajib diisi.', 'invalid_input')
      updates.push('schedule_label = ?')
      params.push(label)
      detail.scheduleLabel = label
    }

    if (req.body?.status !== undefined) {
      const status = asString(req.body.status, 20)
      if (!['draft', 'open', 'closed'].includes(status)) {
        throw new HttpError(400, 'Status ujian tidak dikenal.', 'invalid_status')
      }
      updates.push('status = ?')
      params.push(status)
      detail.status = status
    }

    if (updates.length === 0) {
      throw new HttpError(400, 'Tidak ada perubahan yang dikirim.', 'invalid_input')
    }

    params.push(examRow.id)
    await db.run(`UPDATE exams SET ${updates.join(', ')} WHERE id = ?`, params)
    await audit(db, {
      actorId: req.user.id,
      action: 'admin.exam_update',
      target: examRow.id,
      detail,
    })
    res.json({
      exam: mapExam(await getExamRow(db, examRow.id)),
      serverTime: Date.now(),
    })
  })

  app.post('/api/admin/reset-demo', requireAdmin, async (req, res) => {
    if (req.body?.confirm !== 'RESET') {
      throw new HttpError(400, 'Konfirmasi reset tidak valid.', 'invalid_confirmation')
    }
    const result = await db.transaction(async (tx) => {
      const violationRow = await tx.get('SELECT COUNT(*) AS count FROM violations')
      const attempts = await tx.run('DELETE FROM attempts')
      const violations = await tx.run('DELETE FROM violations')
      const deletedViolations = (violationRow?.count ?? 0) + violations.changes
      await audit(tx, {
        actorId: req.user.id,
        action: 'admin.reset_attempts',
        detail: {
          attempts: attempts.changes,
          violations: deletedViolations,
        },
      })
      return {
        deletedAttempts: attempts.changes,
        deletedViolations,
      }
    })
    res.json({ ok: true, ...result, serverTime: Date.now() })
  })

  app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Endpoint API tidak ditemukan.', code: 'not_found' })
  })

  const distDir = path.join(ROOT_DIR, 'dist')
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: IS_PRODUCTION ? '1h' : 0,
      }),
    )
    app.use((req, res, next) => {
      if (req.method !== 'GET' || !req.accepts('html')) return next()
      res.sendFile(path.join(distDir, 'index.html'))
    })
  }

  app.use((req, res) => {
    res.status(404).json({ message: 'Halaman tidak ditemukan.', code: 'not_found' })
  })

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message, code: error.code })
    }
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Format data tidak valid.', code: 'invalid_json' })
    }
    console.error('[server]', error)
    res.status(500).json({
      message: 'Terjadi kesalahan pada server. Coba lagi.',
      code: 'internal_error',
    })
  })

  return app
}
