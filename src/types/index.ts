export type Role = 'siswa' | 'guru' | 'admin'

export interface AuthUser {
  id: string
  username: string
  name: string
  role: Role
  nis?: string
  className?: string
  major?: string
}

export interface QuestionOption {
  id: string
  text: string
}

export type QuestionType = 'multiple_choice' | 'true_false' | 'essay'

export interface Question {
  id: string
  subjectId: string
  type: QuestionType
  prompt: string
  options?: QuestionOption[]
  /** Hanya dikirim server kepada guru/admin. */
  answer?: string
  points: number
  imageUrl?: string
  imageAlt?: string
}

export type ExamStatus = 'draft' | 'open' | 'closed'

export interface Exam {
  id: string
  title: string
  subject: string
  subjectCode: string
  teacher: string
  className: string
  durationMinutes: number
  description: string
  scheduleLabel: string
  shuffleQuestions: boolean
  shuffleOptions: boolean
  maxViolations: number
  isDemo?: boolean
  status?: ExamStatus
  /** Hanya dikirim untuk ujian demo. */
  token?: string
  opensAt?: number
  closesAt?: number
  totalQuestions?: number
  totalPoints?: number
  attempt?: Attempt | null
  attemptCount?: number
}

export type ViolationType =
  | 'visibility'
  | 'blur'
  | 'fullscreen'
  | 'resize'
  | 'shortcut'

export interface ViolationRecord {
  id: string
  type: ViolationType
  label: string
  at: number
  counted: boolean
}

export type AttemptStatus = 'active' | 'submitted' | 'locked'

export interface Attempt {
  key: string
  examId: string
  studentId: string
  startedAt: number
  deadline: number
  questionIds: string[]
  optionOrder: Record<string, string[]>
  answers: Record<string, string>
  flagged: string[]
  violations: ViolationRecord[]
  currentIndex: number
  status: AttemptStatus
  maxViolations: number
  submittedAt?: number
  autoSubmitted?: boolean
  score?: number
  maxScore?: number
  graded?: boolean
  lastSeenAt?: number
  createdAt?: number
  updatedAt?: number
}

export interface AttemptSummary {
  answered: number
  flagged: number
  blank: number
  total: number
  countedViolations: number
}

export interface AttemptBundle {
  attempt: Attempt
  exam: Exam
  questions: Question[]
  summary: AttemptSummary
  violations: ViolationRecord[]
  serverTime: number
}

export interface ExamDetail extends Exam {
  attempt: Attempt | null
  totalQuestions: number
  totalPoints: number
}

export interface StudentExam extends Exam {
  totalQuestions: number
  totalPoints: number
  attempt: Attempt | null
}

export interface StaffAttempt extends Attempt {
  student: AuthUser
  exam: {
    id: string
    title: string
    subject: string
    subjectCode: string
  }
  answered: number
  total: number
  violationCount: number
}

export interface StaffResult extends Attempt {
  studentName: string
  studentUsername: string
  studentClass: string
  examTitle: string
  examSubject: string
  examCode: string
  violationCount: number
}

export interface StaffCounts {
  active: number
  locked: number
  submitted: number
  total: number
  violations: number
  students: number
  openExams: number
}

export interface StaffOverview {
  counts: StaffCounts
  exams: Exam[]
  attempts: StaffAttempt[]
  serverTime: number
}

export interface AdminUser extends AuthUser {
  attemptCount: number
}

export interface AdminOverview extends StaffOverview {
  users: Array<{ role: Role; count: number }>
  server: {
    version: string
    uptimeSeconds: number
    memoryMb: number
    node: string
  }
}

export interface StaffAttemptDetail extends AttemptBundle {
  student: AuthUser
}

export interface HealthInfo {
  ok: boolean
  version: string
  serverTime: number
  uptimeSeconds: number
  database: string
  demoMode: boolean
}
