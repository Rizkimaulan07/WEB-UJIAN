import { createId, constantTimeEqual, shuffle } from './security.mjs'
import {
  audit,
  mapAttempt,
  mapExam,
  mapQuestion,
  mapUser,
  mapViolation,
  parseJson,
} from './db.mjs'
import { HttpError } from './http-error.mjs'

const FOCUS_VIOLATION_TYPES = new Set(['visibility', 'blur', 'fullscreen'])
const ALLOWED_VIOLATION_TYPES = new Set([
  'visibility',
  'blur',
  'fullscreen',
  'resize',
  'shortcut',
])

export async function getExamRow(db, examId) {
  return db.get('SELECT * FROM exams WHERE id = ?', [examId])
}

export async function getAttemptRow(db, key) {
  return db.get('SELECT * FROM attempts WHERE key = ?', [key])
}

export async function getQuestionsForExam(db, examId) {
  const rows = await db.all(
    `SELECT q.* FROM exam_questions eq
     JOIN questions q ON q.id = eq.question_id
     WHERE eq.exam_id = ?
     ORDER BY eq.position`,
    [examId],
  )
  return rows.map(mapQuestion)
}

export async function getAttemptQuestions(db, attemptRow) {
  const questionIds = parseJson(attemptRow.question_ids_json, [])
  if (questionIds.length === 0) return []
  const placeholders = questionIds.map(() => '?').join(', ')
  const rows = await db.all(
    `SELECT * FROM questions WHERE id IN (${placeholders})`,
    questionIds,
  )
  const byId = new Map(rows.map((row) => [row.id, mapQuestion(row)]))
  return questionIds.map((id) => byId.get(id)).filter(Boolean)
}

export async function getViolations(db, attemptKey) {
  const rows = await db.all(
    'SELECT * FROM violations WHERE attempt_key = ? ORDER BY at ASC',
    [attemptKey],
  )
  return rows.map(mapViolation)
}

export function sanitizeExam(exam, { includeToken = false } = {}) {
  const { token, ...rest } = exam
  return includeToken ? { ...rest, token } : rest
}

export function sanitizeQuestion(question) {
  const { answer: _answer, ...rest } = question
  return rest
}

export function summarizeAttempt(attempt) {
  const total = attempt.questionIds.length
  const answered = attempt.questionIds.filter((questionId) => {
    const value = attempt.answers[questionId]
    return typeof value === 'string' && value.trim().length > 0
  }).length
  const flagged = attempt.flagged.filter((id) =>
    attempt.questionIds.includes(id),
  ).length
  const countedViolations = attempt.violations.filter((item) => item.counted).length
  return {
    answered,
    flagged,
    blank: Math.max(0, total - answered),
    total,
    countedViolations,
  }
}

export async function buildAttemptView(
  db,
  attemptRow,
  { staff = false, includeToken = false } = {},
) {
  const attempt = mapAttempt(attemptRow)
  const [examRow, questions, violations] = await Promise.all([
    getExamRow(db, attempt.examId),
    getAttemptQuestions(db, attemptRow),
    getViolations(db, attempt.key),
  ])
  const exam = mapExam(examRow)
  const withViolations = { ...attempt, violations }
  return {
    attempt: withViolations,
    exam: sanitizeExam(exam, { includeToken }),
    questions: staff ? questions : questions.map(sanitizeQuestion),
    summary: summarizeAttempt(withViolations),
    violations,
    serverTime: Date.now(),
  }
}

export function assertExamAvailable(exam, user) {
  if (exam.status !== 'open') {
    throw new HttpError(403, 'Ujian sedang tidak dibuka.', 'exam_closed')
  }
  const now = Date.now()
  if (exam.opensAt && now < exam.opensAt) {
    throw new HttpError(403, 'Ujian belum dimulai.', 'exam_not_open')
  }
  if (exam.closesAt && now > exam.closesAt) {
    throw new HttpError(403, 'Waktu ujian telah berakhir.', 'exam_closed')
  }
  if (user.role === 'siswa' && exam.className !== user.className) {
    throw new HttpError(403, 'Ujian ini bukan untuk kelasmu.', 'wrong_class')
  }
}

export function validateToken(input, expected) {
  return constantTimeEqual(
    String(input ?? '').trim().toUpperCase(),
    String(expected ?? '').toUpperCase(),
  )
}

function buildOptionOrder(exam, questions) {
  const order = {}
  for (const question of questions) {
    if (!question.options) continue
    const optionIds = question.options.map((option) => option.id)
    order[question.id] =
      exam.shuffleOptions && question.type === 'multiple_choice'
        ? shuffle(optionIds)
        : optionIds
  }
  return order
}

export async function startAttempt(db, { examId, token, user }) {
  if (user.role !== 'siswa') {
    throw new HttpError(403, 'Hanya siswa yang dapat memulai ujian.', 'forbidden')
  }

  const examRow = await getExamRow(db, examId)
  if (!examRow) throw new HttpError(404, 'Ujian tidak ditemukan.', 'not_found')
  const exam = mapExam(examRow)

  const key = `${user.id}:${exam.id}`
  const existing = await getAttemptRow(db, key)
  if (existing) {
    if (existing.status === 'submitted') {
      throw new HttpError(409, 'Ujian ini sudah kamu kumpulkan.', 'already_submitted')
    }
    return buildAttemptView(db, existing, { includeToken: exam.isDemo })
  }

  assertExamAvailable(exam, user)

  if (!validateToken(token, exam.token)) {
    throw new HttpError(403, 'Token ujian tidak sesuai.', 'invalid_token')
  }

  const questions = await getQuestionsForExam(db, exam.id)
  if (questions.length === 0) {
    throw new HttpError(409, 'Ujian belum memiliki soal.', 'empty_exam')
  }

  const questionIds = exam.shuffleQuestions
    ? shuffle(questions.map((question) => question.id))
    : questions.map((question) => question.id)
  const now = Date.now()
  const maxScore = questions.reduce((total, question) => total + question.points, 0)

  try {
    await db.run(
      `INSERT INTO attempts
        (key, exam_id, student_id, started_at, deadline, question_ids_json, option_order_json,
         answers_json, flagged_json, current_index, status, max_violations, max_score,
         last_seen_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '{}', '[]', 0, 'active', ?, ?, ?, ?, ?)`,
      [
        key,
        exam.id,
        user.id,
        now,
        now + exam.durationMinutes * 60_000,
        JSON.stringify(questionIds),
        JSON.stringify(buildOptionOrder(exam, questions)),
        exam.maxViolations,
        maxScore,
        now,
        now,
        now,
      ],
    )
  } catch (error) {
    // Dua permintaan mulai yang hampir bersamaan: pakai sesi yang sudah dibuat.
    if (error?.code === '23505') {
      const raced = await getAttemptRow(db, key)
      if (raced) {
        return buildAttemptView(db, raced, { includeToken: exam.isDemo })
      }
    }
    throw error
  }

  await audit(db, {
    actorId: user.id,
    action: 'attempt.start',
    target: key,
    detail: { examId: exam.id, startedAt: now },
  })

  return buildAttemptView(db, await getAttemptRow(db, key), {
    includeToken: exam.isDemo,
  })
}

async function scoreAttempt(db, attemptRow) {
  const questions = await getAttemptQuestions(db, attemptRow)
  const attempt = mapAttempt(attemptRow)
  let score = 0
  let maxScore = 0
  let hasAnsweredEssay = false

  for (const question of questions) {
    maxScore += question.points
    const answer = attempt.answers[question.id]
    if (typeof answer !== 'string' || answer.trim().length === 0) continue
    if (question.type === 'essay') {
      hasAnsweredEssay = true
      continue
    }
    if (answer === question.answer) score += question.points
  }

  return {
    score,
    maxScore,
    graded: !hasAnsweredEssay,
    hasAnsweredEssay,
  }
}

export async function submitAttempt(
  db,
  attemptRow,
  { autoSubmitted = false, actorId = null } = {},
) {
  if (attemptRow.status === 'submitted') return attemptRow

  const now = Date.now()
  const result = await scoreAttempt(db, attemptRow)

  const updated = await db.get(
    `UPDATE attempts SET
      status = 'submitted',
      submitted_at = ?,
      auto_submitted = ?,
      score = ?,
      max_score = ?,
      graded = ?,
      last_seen_at = ?,
      updated_at = ?
     WHERE key = ? AND status <> 'submitted'
     RETURNING *`,
    [
      now,
      autoSubmitted,
      result.score,
      result.maxScore,
      result.graded,
      now,
      now,
      attemptRow.key,
    ],
  )

  if (!updated) {
    return getAttemptRow(db, attemptRow.key)
  }

  await audit(db, {
    actorId,
    action: autoSubmitted ? 'attempt.auto_submit' : 'attempt.submit',
    target: attemptRow.key,
    detail: {
      score: result.score,
      maxScore: result.maxScore,
      graded: result.graded,
      autoSubmitted,
    },
  })

  return updated
}

export async function ensureAttemptFresh(db, attemptRow) {
  if (!attemptRow) return attemptRow
  if (
    (attemptRow.status === 'active' || attemptRow.status === 'locked') &&
    Date.now() >= attemptRow.deadline
  ) {
    return submitAttempt(db, attemptRow, { autoSubmitted: true })
  }
  return attemptRow
}

export async function autoSubmitExpiredAttempts(db) {
  const expired = await db.all(
    `SELECT * FROM attempts
     WHERE status IN ('active', 'locked') AND deadline <= ?`,
    [Date.now()],
  )
  for (const attempt of expired) {
    await submitAttempt(db, attempt, { autoSubmitted: true })
  }
  return expired.length
}

export async function recordViolation(db, attemptRow, input) {
  const attempt = await ensureAttemptFresh(db, attemptRow)
  if (attempt.status !== 'active') {
    return {
      count: await countViolations(db, attempt.key),
      locked: attempt.status === 'locked',
      attempt: mapAttempt(attempt),
      violations: await getViolations(db, attempt.key),
    }
  }

  const type = String(input.type ?? '')
  if (!ALLOWED_VIOLATION_TYPES.has(type)) {
    throw new HttpError(400, 'Jenis pelanggaran tidak dikenal.', 'invalid_violation')
  }
  const label = String(input.label ?? '').trim().slice(0, 240) || 'Pelanggaran terdeteksi'
  const at = Math.min(Math.max(Number(input.at) || Date.now(), attempt.started_at), Date.now())
  const rawId = String(input.id ?? '')
  const id = /^[A-Za-z0-9:_-]{1,80}$/.test(rawId) ? rawId : createId('violation')

  const duplicate = await db.get('SELECT id FROM violations WHERE id = ?', [id])
  if (duplicate) {
    return {
      count: await countViolations(db, attempt.key),
      locked: attempt.status === 'locked',
      attempt: mapAttempt(attempt),
      violations: await getViolations(db, attempt.key),
    }
  }

  if (FOCUS_VIOLATION_TYPES.has(type)) {
    const last = await db.get(
      'SELECT at FROM violations WHERE attempt_key = ? ORDER BY at DESC LIMIT 1',
      [attempt.key],
    )
    if (last && Date.now() - last.at < 1500) {
      return {
        count: await countViolations(db, attempt.key),
        locked: attempt.status === 'locked',
        attempt: mapAttempt(attempt),
        violations: await getViolations(db, attempt.key),
      }
    }
  }

  const inserted = await db.get(
    `INSERT INTO violations (id, attempt_key, type, label, at, counted)
     VALUES (?, ?, ?, ?, ?, TRUE)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [id, attempt.key, type, label, at],
  )
  if (!inserted) {
    return {
      count: await countViolations(db, attempt.key),
      locked: attempt.status === 'locked',
      attempt: mapAttempt(attempt),
      violations: await getViolations(db, attempt.key),
    }
  }

  const count = await countViolations(db, attempt.key)
  const locked = count >= attempt.max_violations
  const now = Date.now()
  await db.run(
    'UPDATE attempts SET status = ?, last_seen_at = ?, updated_at = ? WHERE key = ?',
    [locked ? 'locked' : 'active', now, now, attempt.key],
  )

  await audit(db, {
    actorId: attempt.student_id,
    action: 'attempt.violation',
    target: attempt.key,
    detail: { type, label, count, locked },
  })

  return {
    count,
    locked,
    attempt: mapAttempt(await getAttemptRow(db, attempt.key)),
    violations: await getViolations(db, attempt.key),
  }
}

export async function countViolations(db, attemptKey) {
  const row = await db.get(
    'SELECT COUNT(*) AS count FROM violations WHERE attempt_key = ?',
    [attemptKey],
  )
  return row?.count ?? 0
}

export async function updateAnswerProgress(db, attemptRow, input) {
  const attempt = await ensureAttemptFresh(db, attemptRow)
  if (attempt.status === 'submitted') {
    throw new HttpError(409, 'Ujian sudah dikumpulkan.', 'already_submitted')
  }
  if (attempt.status !== 'active') {
    throw new HttpError(423, 'Ujian sedang terkunci.', 'attempt_locked')
  }

  const questionIds = parseJson(attempt.question_ids_json, [])
  const allowedQuestions = new Set(questionIds)
  const previousAnswers = parseJson(attempt.answers_json, {})
  const answers = { ...previousAnswers }

  if (input.answers && typeof input.answers === 'object') {
    for (const [questionId, value] of Object.entries(input.answers)) {
      if (!allowedQuestions.has(questionId)) continue
      if (typeof value !== 'string') continue
      const trimmed = value.slice(0, 2000)
      if (trimmed.trim().length === 0) delete answers[questionId]
      else answers[questionId] = trimmed
    }
  }

  let flagged = parseJson(attempt.flagged_json, [])
  if (Array.isArray(input.flagged)) {
    flagged = [...new Set(input.flagged.filter((id) => allowedQuestions.has(id)))]
  }

  let currentIndex = attempt.current_index
  if (Number.isInteger(input.currentIndex)) {
    currentIndex = Math.min(Math.max(0, input.currentIndex), Math.max(0, questionIds.length - 1))
  }

  const now = Date.now()
  await db.run(
    `UPDATE attempts SET
      answers_json = ?,
      flagged_json = ?,
      current_index = ?,
      last_seen_at = ?,
      updated_at = ?
     WHERE key = ?`,
    [JSON.stringify(answers), JSON.stringify(flagged), currentIndex, now, now, attempt.key],
  )

  return getAttemptRow(db, attempt.key)
}

export async function unlockAttempt(
  db,
  attemptRow,
  { actorId = null, method = 'supervisor_pin' } = {},
) {
  if (attemptRow.status !== 'locked') {
    return attemptRow
  }
  const now = Date.now()
  await db.run(
    'UPDATE attempts SET status = ?, last_seen_at = ?, updated_at = ? WHERE key = ?',
    ['active', now, now, attemptRow.key],
  )

  await audit(db, {
    actorId,
    action: 'attempt.unlock',
    target: attemptRow.key,
    detail: { method },
  })

  return getAttemptRow(db, attemptRow.key)
}

export async function resetDemoAttempt(db, attemptRow, { actorId = null } = {}) {
  const exam = mapExam(await getExamRow(db, attemptRow.exam_id))
  if (!exam?.isDemo) {
    throw new HttpError(
      403,
      'Hanya sesi simulasi yang dapat diatur ulang.',
      'not_demo',
    )
  }
  if (attemptRow.status !== 'submitted') {
    throw new HttpError(
      409,
      'Kumpulkan simulasi terlebih dahulu sebelum mengulang.',
      'not_submitted',
    )
  }

  await db.run('DELETE FROM attempts WHERE key = ?', [attemptRow.key])

  await audit(db, {
    actorId,
    action: 'attempt.reset_demo',
    target: attemptRow.key,
    detail: { examId: exam.id },
  })
}

export async function listAttemptsForStaff(
  db,
  { examId = '', status = '', query = '' } = {},
) {
  await autoSubmitExpiredAttempts(db)

  const conditions = []
  const params = []
  if (examId) {
    conditions.push('a.exam_id = ?')
    params.push(examId)
  }
  if (status && ['active', 'locked', 'submitted'].includes(status)) {
    conditions.push('a.status = ?')
    params.push(status)
  }
  if (query) {
    conditions.push('(u.name ILIKE ? OR u.username ILIKE ? OR u.class_name ILIKE ?)')
    const like = `%${query.slice(0, 80)}%`
    params.push(like, like, like)
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const rows = await db.all(
    `SELECT a.*, u.name AS student_name, u.username AS student_username,
            u.class_name AS student_class, e.title AS exam_title,
            e.subject AS exam_subject, e.subject_code AS exam_code,
            (SELECT COUNT(*) FROM violations v WHERE v.attempt_key = a.key) AS violation_count
     FROM attempts a
     JOIN users u ON u.id = a.student_id
     JOIN exams e ON e.id = a.exam_id
     ${where}
     ORDER BY
       CASE a.status WHEN 'locked' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
       a.updated_at DESC
     LIMIT 500`,
    params,
  )

  return rows.map((row) => {
    const attempt = mapAttempt(row)
    return {
      ...attempt,
      student: mapUser({
        id: row.student_id,
        username: row.student_username,
        name: row.student_name,
        role: 'siswa',
        nis: row.student_username,
        class_name: row.student_class,
      }),
      exam: {
        id: row.exam_id,
        title: row.exam_title,
        subject: row.exam_subject,
        subjectCode: row.exam_code,
      },
      answered: Object.values(attempt.answers).filter(
        (value) => typeof value === 'string' && value.trim(),
      ).length,
      total: attempt.questionIds.length,
      violationCount: row.violation_count,
    }
  })
}

export async function listExamsForStaff(db) {
  const rows = await db.all('SELECT * FROM exams ORDER BY created_at ASC')
  const exams = []
  for (const row of rows) {
    const [attemptCount, totalQuestions, totalPoints] = await Promise.all([
      db.get('SELECT COUNT(*) AS count FROM attempts WHERE exam_id = ?', [row.id]),
      db.get('SELECT COUNT(*) AS count FROM exam_questions WHERE exam_id = ?', [row.id]),
      db.get(
        `SELECT COALESCE(SUM(q.points), 0) AS total
         FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.exam_id = ?`,
        [row.id],
      ),
    ])
    exams.push({
      ...mapExam(row),
      attemptCount: attemptCount?.count ?? 0,
      totalQuestions: totalQuestions?.count ?? 0,
      totalPoints: totalPoints?.total ?? 0,
    })
  }
  return exams
}

export async function listExamsForStudent(db, student) {
  const now = Date.now()
  const rows = await db.all(
    `SELECT * FROM exams
     WHERE status = 'open'
       AND class_name = ?
       AND (opens_at IS NULL OR opens_at <= ?)
       AND (closes_at IS NULL OR closes_at >= ?)
     ORDER BY created_at ASC`,
    [student.className, now, now],
  )

  const exams = []
  for (const row of rows) {
    const exam = mapExam(row)
    const [totalQuestions, totalPoints] = await Promise.all([
      db.get('SELECT COUNT(*) AS count FROM exam_questions WHERE exam_id = ?', [row.id]),
      db.get(
        `SELECT COALESCE(SUM(q.points), 0) AS total
         FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.exam_id = ?`,
        [row.id],
      ),
    ])
    exams.push({
      ...sanitizeExam(exam, { includeToken: exam.isDemo }),
      totalQuestions: totalQuestions?.count ?? 0,
      totalPoints: totalPoints?.total ?? 0,
    })
  }
  return exams
}

export async function listResultsForStudent(db, studentId) {
  await autoSubmitExpiredAttempts(db)
  const rows = await db.all(
    `SELECT a.*, e.title AS exam_title, e.subject AS exam_subject
     FROM attempts a JOIN exams e ON e.id = a.exam_id
     WHERE a.student_id = ? AND a.status = 'submitted'
     ORDER BY a.submitted_at DESC`,
    [studentId],
  )
  return rows.map((row) => ({
    ...mapAttempt(row),
    examTitle: row.exam_title,
    examSubject: row.exam_subject,
  }))
}

export async function listResultsForStaff(db) {
  await autoSubmitExpiredAttempts(db)
  const rows = await db.all(
    `SELECT a.*, u.name AS student_name, u.username AS student_username,
            u.class_name AS student_class, e.title AS exam_title,
            e.subject AS exam_subject, e.subject_code AS exam_code,
            (SELECT COUNT(*) FROM violations v WHERE v.attempt_key = a.key) AS violation_count
     FROM attempts a
     JOIN users u ON u.id = a.student_id
     JOIN exams e ON e.id = a.exam_id
     WHERE a.status = 'submitted'
     ORDER BY a.submitted_at DESC
     LIMIT 500`,
  )
  return rows.map((row) => ({
    ...mapAttempt(row),
    studentName: row.student_name,
    studentUsername: row.student_username,
    studentClass: row.student_class,
    examTitle: row.exam_title,
    examSubject: row.exam_subject,
    examCode: row.exam_code,
    violationCount: row.violation_count,
  }))
}

export async function staffOverview(db) {
  await autoSubmitExpiredAttempts(db)
  const [counts, violations, students, exams] = await Promise.all([
    db.get(
      `SELECT
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'locked' THEN 1 ELSE 0 END) AS locked,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) AS submitted,
        COUNT(*) AS total
       FROM attempts`,
    ),
    db.get('SELECT COUNT(*) AS count FROM violations'),
    db.get("SELECT COUNT(*) AS count FROM users WHERE role = 'siswa'"),
    db.get("SELECT COUNT(*) AS count FROM exams WHERE status = 'open'"),
  ])

  return {
    counts: {
      active: counts?.active ?? 0,
      locked: counts?.locked ?? 0,
      submitted: counts?.submitted ?? 0,
      total: counts?.total ?? 0,
      violations: violations?.count ?? 0,
      students: students?.count ?? 0,
      openExams: exams?.count ?? 0,
    },
    exams: await listExamsForStaff(db),
    attempts: await listAttemptsForStaff(db),
    serverTime: Date.now(),
  }
}

export async function createDemoAttemptFixture(db, student, exam) {
  const key = `${student.id}:${exam.id}`
  const existing = await getAttemptRow(db, key)
  if (existing) return existing
  const questions = await getQuestionsForExam(db, exam.id)
  const now = Date.now()
  await db.run(
    `INSERT INTO attempts
      (key, exam_id, student_id, started_at, deadline, question_ids_json, option_order_json,
       answers_json, flagged_json, current_index, status, max_violations, max_score,
       last_seen_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, '{}', '{}', '[]', 0, 'active', ?, ?, ?, ?, ?)`,
    [
      key,
      exam.id,
      student.id,
      now,
      now + exam.durationMinutes * 60_000,
      JSON.stringify(questions.map((question) => question.id)),
      exam.maxViolations,
      questions.reduce((total, question) => total + question.points, 0),
      now,
      now,
      now,
    ],
  )
  return getAttemptRow(db, key)
}
