import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { DATA_DIR, SUPERVISOR_PIN } from './config.mjs'
import { createId, hashPassword, hashPin } from './security.mjs'

const { Pool, types } = pg

// BIGINT (int8) dikembalikan sebagai string oleh pg. Semua kolom BIGINT di sini
// menyimpan milidetik atau jumlah baris yang aman direpresentasikan sebagai Number.
types.setTypeParser(20, (value) => Number(value))

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('siswa', 'guru', 'admin')),
  nis TEXT,
  class_name TEXT,
  major TEXT,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (lower(username));

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  teacher TEXT NOT NULL,
  class_name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  token TEXT NOT NULL,
  description TEXT NOT NULL,
  schedule_label TEXT NOT NULL,
  shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  max_violations INTEGER NOT NULL DEFAULT 3,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'closed')),
  opens_at BIGINT,
  closes_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  type TEXT NOT NULL,
  prompt TEXT NOT NULL,
  options_json TEXT,
  answer TEXT,
  points INTEGER NOT NULL,
  image_url TEXT,
  image_alt TEXT
);

CREATE TABLE IF NOT EXISTS exam_questions (
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (exam_id, question_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at BIGINT NOT NULL,
  deadline BIGINT NOT NULL,
  question_ids_json TEXT NOT NULL,
  option_order_json TEXT NOT NULL,
  answers_json TEXT NOT NULL,
  flagged_json TEXT NOT NULL,
  current_index INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked', 'submitted')),
  max_violations INTEGER NOT NULL DEFAULT 3,
  submitted_at BIGINT,
  auto_submitted BOOLEAN NOT NULL DEFAULT FALSE,
  score INTEGER,
  max_score INTEGER NOT NULL DEFAULT 0,
  graded BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_exam_status ON attempts(exam_id, status);
CREATE INDEX IF NOT EXISTS idx_attempts_deadline ON attempts(status, deadline);

CREATE TABLE IF NOT EXISTS violations (
  id TEXT PRIMARY KEY,
  attempt_key TEXT NOT NULL REFERENCES attempts(key) ON DELETE CASCADE,
  type TEXT NOT NULL,
  label TEXT NOT NULL,
  at BIGINT NOT NULL,
  counted BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_violations_attempt ON violations(attempt_key, at);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  detail_json TEXT,
  at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

function readJson(fileName) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, fileName), 'utf8'))
}

// Query aplikasi memakai placeholder "?" agar tetap ringkas. Ubah menjadi $1..$n
// sambil melewati tanda kutip di dalam SQL.
function convertPlaceholders(sql) {
  let result = ''
  let quote = null
  let index = 0

  for (let position = 0; position < sql.length; position += 1) {
    const character = sql[position]
    if (quote) {
      result += character
      if (character === quote) {
        if (sql[position + 1] === quote) {
          result += sql[position + 1]
          position += 1
        } else {
          quote = null
        }
      }
      continue
    }
    if (character === "'" || character === '"') {
      quote = character
      result += character
      continue
    }
    if (character === '?') {
      index += 1
      result += `$${index}`
      continue
    }
    result += character
  }

  return result
}

function createExecutor(execute) {
  const query = (sql, params = []) => execute(convertPlaceholders(sql), params)
  return {
    query,
    async get(sql, params = []) {
      const result = await query(sql, params)
      return result.rows[0] ?? null
    },
    async all(sql, params = []) {
      const result = await query(sql, params)
      return result.rows
    },
    async run(sql, params = []) {
      const result = await query(sql, params)
      return { changes: result.rowCount ?? 0 }
    },
  }
}

export function createDatabase(connectionString) {
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  })
  pool.on('error', (error) => {
    console.error('[db] koneksi PostgreSQL bermasalah:', error.message)
  })

  return {
    ...createExecutor((sql, params) => pool.query(sql, params)),
    pool,
    async transaction(callback) {
      const client = await pool.connect()
      const tx = createExecutor((sql, params) => client.query(sql, params))
      try {
        await client.query('BEGIN')
        const value = await callback(tx)
        await client.query('COMMIT')
        return value
      } catch (error) {
        try {
          await client.query('ROLLBACK')
        } catch {
          // Transaksi mungkin sudah tidak aktif.
        }
        throw error
      } finally {
        client.release()
      }
    },
    async close() {
      await pool.end()
    },
  }
}

export async function openDatabase(connectionString) {
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum diatur. Salin .env.example menjadi .env lalu sesuaikan koneksi PostgreSQL.',
    )
  }

  const db = createDatabase(connectionString)
  try {
    await db.query(SCHEMA)
    await db.transaction((tx) => seedDatabase(tx))
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}

export async function seedDatabase(db) {
  const accounts = readJson('accounts.json')
  const exams = readJson('exams.json')
  const questions = readJson('questions.json')
  const now = Date.now()

  for (const account of accounts) {
    const { salt, hash } = hashPassword(account.password)
    await db.run(
      `INSERT INTO users
        (id, username, name, role, nis, class_name, major, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         nis = EXCLUDED.nis,
         class_name = EXCLUDED.class_name,
         major = EXCLUDED.major`,
      [
        account.id,
        account.username,
        account.name,
        account.role,
        account.nis ?? null,
        account.className ?? null,
        account.major ?? null,
        salt,
        hash,
        now,
      ],
    )
  }

  for (const question of questions) {
    await db.run(
      `INSERT INTO questions
        (id, subject_id, type, prompt, options_json, answer, points, image_url, image_alt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         subject_id = EXCLUDED.subject_id,
         type = EXCLUDED.type,
         prompt = EXCLUDED.prompt,
         options_json = EXCLUDED.options_json,
         answer = EXCLUDED.answer,
         points = EXCLUDED.points,
         image_url = EXCLUDED.image_url,
         image_alt = EXCLUDED.image_alt`,
      [
        question.id,
        question.subjectId,
        question.type,
        question.prompt,
        question.options ? JSON.stringify(question.options) : null,
        question.answer ?? null,
        question.points,
        question.imageUrl ?? null,
        question.imageAlt ?? null,
      ],
    )
  }

  for (const exam of exams) {
    await db.run(
      `INSERT INTO exams
        (id, title, subject, subject_code, teacher, class_name, duration_minutes, token,
         description, schedule_label, shuffle_questions, shuffle_options, max_violations,
         is_demo, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
       ON CONFLICT (id) DO NOTHING`,
      [
        exam.id,
        exam.title,
        exam.subject,
        exam.subjectCode,
        exam.teacher,
        exam.className,
        exam.durationMinutes,
        exam.token,
        exam.description,
        exam.scheduleLabel,
        Boolean(exam.shuffleQuestions),
        Boolean(exam.shuffleOptions),
        exam.maxViolations,
        Boolean(exam.isDemo),
        now,
      ],
    )
    for (const [position, questionId] of exam.questionIds.entries()) {
      await db.run(
        `INSERT INTO exam_questions (exam_id, question_id, position)
         VALUES (?, ?, ?)
         ON CONFLICT DO NOTHING`,
        [exam.id, questionId, position],
      )
    }
  }

  const pin = hashPin(SUPERVISOR_PIN)
  await db.run(
    `INSERT INTO settings (key, value) VALUES ('supervisor_pin', ?)
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify(pin)],
  )
  await db.run(
    `INSERT INTO settings (key, value) VALUES ('seed_version', '3')
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
  )
}

export async function closeDatabase(db) {
  await db.close()
}

export async function audit(
  db,
  { actorId = null, action, target = null, detail = null },
) {
  await db.run(
    'INSERT INTO audit_log (id, actor_id, action, target, detail_json, at) VALUES (?, ?, ?, ?, ?, ?)',
    [
      createId('audit'),
      actorId,
      action,
      target,
      detail === null ? null : JSON.stringify(detail),
      Date.now(),
    ],
  )
}

export function parseJson(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

export function mapUser(row) {
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    nis: row.nis ?? undefined,
    className: row.class_name ?? undefined,
    major: row.major ?? undefined,
  }
}

export function mapQuestion(row) {
  if (!row) return null
  return {
    id: row.id,
    subjectId: row.subject_id,
    type: row.type,
    prompt: row.prompt,
    options: parseJson(row.options_json, undefined),
    answer: row.answer ?? undefined,
    points: row.points,
    imageUrl: row.image_url ?? undefined,
    imageAlt: row.image_alt ?? undefined,
  }
}

export function mapExam(row) {
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    subjectCode: row.subject_code,
    teacher: row.teacher,
    className: row.class_name,
    durationMinutes: row.duration_minutes,
    token: row.token,
    description: row.description,
    scheduleLabel: row.schedule_label,
    shuffleQuestions: Boolean(row.shuffle_questions),
    shuffleOptions: Boolean(row.shuffle_options),
    maxViolations: row.max_violations,
    isDemo: Boolean(row.is_demo),
    status: row.status,
    opensAt: row.opens_at ?? undefined,
    closesAt: row.closes_at ?? undefined,
  }
}

export function mapAttempt(row) {
  if (!row) return null
  return {
    key: row.key,
    examId: row.exam_id,
    studentId: row.student_id,
    startedAt: row.started_at,
    deadline: row.deadline,
    questionIds: parseJson(row.question_ids_json, []),
    optionOrder: parseJson(row.option_order_json, {}),
    answers: parseJson(row.answers_json, {}),
    flagged: parseJson(row.flagged_json, []),
    currentIndex: row.current_index,
    status: row.status,
    maxViolations: row.max_violations,
    submittedAt: row.submitted_at ?? undefined,
    autoSubmitted: Boolean(row.auto_submitted),
    score: row.score ?? undefined,
    maxScore: row.max_score,
    graded: Boolean(row.graded),
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapViolation(row) {
  if (!row) return null
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    at: row.at,
    counted: Boolean(row.counted),
  }
}
