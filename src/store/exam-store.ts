import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { apiErrorMessage, apiGet, apiPatch, apiPost, attemptPath, isApiError } from '@/lib/api'
import { serverNow } from '@/lib/server-clock'
import { createId } from '@/lib/utils'
import type {
  Attempt,
  AttemptBundle,
  AttemptSummary,
  Exam,
  ExamDetail,
  StudentExam,
  ViolationRecord,
  ViolationType,
} from '@/types'

type ExamsStatus = 'idle' | 'loading' | 'ready' | 'error'
type SyncState = 'saved' | 'saving' | 'offline' | 'error'

interface ViolationInput {
  type: ViolationType
  label: string
}

interface PendingViolation extends ViolationInput {
  id: string
  at: number
}

interface ExamState {
  exams: StudentExam[] | Exam[]
  examsStatus: ExamsStatus
  examsError: string | null
  bundles: Record<string, AttemptBundle>
  syncStates: Record<string, SyncState>
  pendingViolations: Record<string, PendingViolation[]>
  pendingSubmits: Record<string, boolean>

  loadExams: (force?: boolean) => Promise<void>
  loadExamDetail: (examId: string) => Promise<ExamDetail>
  startAttempt: (examId: string, token: string) => Promise<AttemptBundle>
  loadAttempt: (key: string) => Promise<AttemptBundle | null>
  setAnswer: (key: string, questionId: string, value: string) => void
  toggleFlag: (key: string, questionId: string) => void
  setCurrentIndex: (key: string, index: number) => void
  reportViolation: (
    key: string,
    input: ViolationInput,
  ) => { count: number; locked: boolean }
  sendViolations: (key: string) => Promise<void>
  syncAttempt: (key: string) => Promise<boolean>
  unlockAttempt: (key: string, pin: string) => Promise<void>
  submitAttempt: (key: string, autoSubmitted?: boolean) => void
  submitToServer: (key: string) => Promise<boolean>
  resetDemoAttempt: (key: string) => Promise<void>
  flush: () => Promise<void>
  clearCache: () => void
}

const syncTimers = new Map<string, number>()
const violationSenders = new Set<string>()
let flushing = false

if (typeof window !== 'undefined') {
  // Cache fase 1 memakai bentuk data yang berbeda dan berisi kunci jawaban.
  window.localStorage.removeItem('bppi-exams')
}

function scheduleSync(key: string, delay = 700) {
  if (typeof window === 'undefined') return
  const existing = syncTimers.get(key)
  if (existing !== undefined) window.clearTimeout(existing)
  syncTimers.set(
    key,
    window.setTimeout(() => {
      syncTimers.delete(key)
      void useExamStore.getState().syncAttempt(key)
    }, delay),
  )
}

function computeSummary(attempt: Attempt): AttemptSummary {
  const total = attempt.questionIds.length
  const answered = attempt.questionIds.filter((questionId) => {
    const value = attempt.answers[questionId]
    return typeof value === 'string' && value.trim().length > 0
  }).length
  const flagged = attempt.flagged.filter((id) =>
    attempt.questionIds.includes(id),
  ).length

  return {
    answered,
    flagged,
    blank: Math.max(0, total - answered),
    total,
    countedViolations: attempt.violations.filter((item) => item.counted).length,
  }
}

function bundleWithAttempt(
  bundle: AttemptBundle,
  attempt: Attempt,
): AttemptBundle {
  return {
    ...bundle,
    attempt,
    summary: computeSummary(attempt),
    violations: attempt.violations,
  }
}

function upsertExam(exams: Exam[], exam: Exam & { attempt?: Attempt | null }) {
  const index = exams.findIndex((item) => item.id === exam.id)
  if (index < 0) return [...exams, exam]
  const next = [...exams]
  next[index] = { ...exams[index], ...exam }
  return next
}

function mergeAttemptIntoExams(exams: Exam[], attempt: Attempt) {
  return exams.map((exam) =>
    exam.id === attempt.examId ? { ...exam, attempt } : exam,
  )
}

function updateAttempt(
  state: ExamState,
  key: string,
  updater: (attempt: Attempt) => Attempt,
) {
  const bundle = state.bundles[key]
  if (!bundle) return {}
  const attempt = updater(bundle.attempt)
  return {
    bundles: {
      ...state.bundles,
      [key]: bundleWithAttempt(bundle, attempt),
    },
    exams: mergeAttemptIntoExams(state.exams, attempt),
  }
}

export const useExamStore = create<ExamState>()(
  persist(
    (set, get) => ({
      exams: [],
      examsStatus: 'idle',
      examsError: null,
      bundles: {},
      syncStates: {},
      pendingViolations: {},
      pendingSubmits: {},

      loadExams: async (force = false) => {
        if (get().examsStatus === 'loading') return
        if (!force && get().examsStatus === 'ready' && get().exams.length > 0) {
          return
        }
        set({ examsStatus: 'loading', examsError: null })
        try {
          const data = await apiGet<{ exams: StudentExam[] }>('/api/exams')
          set({ exams: data.exams, examsStatus: 'ready', examsError: null })
        } catch (error) {
          set({
            examsStatus: 'error',
            examsError: apiErrorMessage(error),
          })
        }
      },

      loadExamDetail: async (examId) => {
        const data = await apiGet<{ exam: ExamDetail }>(
          `/api/exams/${encodeURIComponent(examId)}`,
        )
        set((state) => ({
          exams: upsertExam(state.exams, data.exam),
        }))
        return data.exam
      },

      startAttempt: async (examId, token) => {
        const bundle = await apiPost<AttemptBundle>(
          `/api/exams/${encodeURIComponent(examId)}/start`,
          { token },
        )
        set((state) => ({
          bundles: { ...state.bundles, [bundle.attempt.key]: bundle },
          syncStates: { ...state.syncStates, [bundle.attempt.key]: 'saved' },
          pendingSubmits: {
            ...state.pendingSubmits,
            [bundle.attempt.key]: false,
          },
          exams: upsertExam(state.exams, {
            ...bundle.exam,
            attempt: bundle.attempt,
          }),
        }))
        return bundle
      },

      loadAttempt: async (key) => {
        try {
          const bundle = await apiGet<AttemptBundle>(attemptPath(key))
          set((state) => ({
            bundles: { ...state.bundles, [key]: bundle },
            exams: upsertExam(state.exams, {
              ...bundle.exam,
              attempt: bundle.attempt,
            }),
            pendingSubmits:
              bundle.attempt.status === 'submitted'
                ? { ...state.pendingSubmits, [key]: false }
                : state.pendingSubmits,
          }))
          return bundle
        } catch (error) {
          if (isApiError(error) && error.status === 404) return null
          throw error
        }
      },

      setAnswer: (key, questionId, value) => {
        set((state) => {
          const bundle = state.bundles[key]
          if (!bundle || bundle.attempt.status === 'submitted') return state
          const answers = { ...bundle.attempt.answers }
          if (value.trim().length === 0) delete answers[questionId]
          else answers[questionId] = value
          return {
            ...updateAttempt(state, key, (attempt) => ({ ...attempt, answers })),
            syncStates: { ...state.syncStates, [key]: 'saving' },
          }
        })
        scheduleSync(key)
      },

      toggleFlag: (key, questionId) => {
        set((state) => {
          const bundle = state.bundles[key]
          if (!bundle || bundle.attempt.status === 'submitted') return state
          const flagged = bundle.attempt.flagged.includes(questionId)
            ? bundle.attempt.flagged.filter((id) => id !== questionId)
            : [...bundle.attempt.flagged, questionId]
          return {
            ...updateAttempt(state, key, (attempt) => ({ ...attempt, flagged })),
            syncStates: { ...state.syncStates, [key]: 'saving' },
          }
        })
        scheduleSync(key)
      },

      setCurrentIndex: (key, index) => {
        set((state) => {
          const bundle = state.bundles[key]
          if (!bundle || bundle.attempt.status === 'submitted') return state
          const safeIndex = Math.min(
            Math.max(0, index),
            Math.max(0, bundle.attempt.questionIds.length - 1),
          )
          if (safeIndex === bundle.attempt.currentIndex) return state
          return {
            ...updateAttempt(state, key, (attempt) => ({
              ...attempt,
              currentIndex: safeIndex,
            })),
            syncStates: { ...state.syncStates, [key]: 'saving' },
          }
        })
        scheduleSync(key)
      },

      reportViolation: (key, input) => {
        const bundle = get().bundles[key]
        if (!bundle || bundle.attempt.status === 'submitted') {
          return { count: 0, locked: false }
        }
        if (bundle.attempt.status === 'locked') {
          return {
            count: computeSummary(bundle.attempt).countedViolations,
            locked: true,
          }
        }

        const violation: ViolationRecord = {
          id: createId('violation'),
          type: input.type,
          label: input.label,
          at: Date.now(),
          counted: true,
        }
        const violations = [...bundle.attempt.violations, violation]
        const count = violations.filter((item) => item.counted).length
        const locked = count >= bundle.attempt.maxViolations
        const attempt: Attempt = {
          ...bundle.attempt,
          violations,
          status: locked ? 'locked' : bundle.attempt.status,
          updatedAt: Date.now(),
        }

        set((state) => ({
          ...updateAttempt(state, key, () => attempt),
          pendingViolations: {
            ...state.pendingViolations,
            [key]: [
              ...(state.pendingViolations[key] ?? []),
              {
                id: violation.id,
                type: violation.type,
                label: violation.label,
                at: violation.at,
              },
            ],
          },
        }))

        if (typeof navigator === 'undefined' || navigator.onLine) {
          void get().sendViolations(key)
        }
        return { count, locked }
      },

      sendViolations: async (key) => {
        if (violationSenders.has(key)) return
        if (typeof navigator !== 'undefined' && !navigator.onLine) return
        violationSenders.add(key)

        try {
          for (let guard = 0; guard < 12; guard += 1) {
            const pending = get().pendingViolations[key] ?? []
            const next = pending[0]
            if (!next) break

            const result = await apiPost<{
              count: number
              locked: boolean
              attempt: Attempt
              violations: ViolationRecord[]
            }>(`${attemptPath(key)}/violations`, next)

            set((state) => {
              const bundle = state.bundles[key]
              if (!bundle) return state
              // Respons pelanggaran berasal dari server yang belum tentu menerima
              // jawaban lokal terbaru. Jangan timpa antrean jawaban yang belum
              // tersinkron; ambil hanya status dan data pelanggaran dari server.
              const attempt: Attempt =
                result.attempt.status === 'submitted'
                  ? result.attempt
                  : {
                      ...bundle.attempt,
                      ...result.attempt,
                      answers: bundle.attempt.answers,
                      flagged: bundle.attempt.flagged,
                      currentIndex: bundle.attempt.currentIndex,
                      violations: result.violations,
                    }
              return {
                ...updateAttempt(state, key, () => attempt),
                pendingViolations: {
                  ...state.pendingViolations,
                  [key]: (state.pendingViolations[key] ?? []).filter(
                    (item) => item.id !== next.id,
                  ),
                },
              }
            })

            if (result.attempt.status === 'submitted') break
          }
        } catch (error) {
          set((state) => ({
            syncStates: {
              ...state.syncStates,
              [key]:
                isApiError(error) && error.status === 429 ? 'saving' : 'offline',
            },
          }))
        } finally {
          violationSenders.delete(key)
        }
      },

      syncAttempt: async (key) => {
        const bundle = get().bundles[key]
        if (!bundle) return true
        if (bundle.attempt.status !== 'active') return true
        if (
          typeof navigator !== 'undefined' &&
          !navigator.onLine
        ) {
          set((state) => ({
            syncStates: { ...state.syncStates, [key]: 'offline' },
          }))
          return false
        }

        const snapshot = JSON.stringify({
          answers: bundle.attempt.answers,
          flagged: bundle.attempt.flagged,
          currentIndex: bundle.attempt.currentIndex,
        })

        set((state) => ({
          syncStates: { ...state.syncStates, [key]: 'saving' },
        }))

        try {
          const data = await apiPatch<{
            attempt: Attempt
            summary: AttemptSummary
          }>(attemptPath(key), {
            answers: bundle.attempt.answers,
            flagged: bundle.attempt.flagged,
            currentIndex: bundle.attempt.currentIndex,
          })

          const current = get().bundles[key]
          if (!current) return true
          const currentSnapshot = JSON.stringify({
            answers: current.attempt.answers,
            flagged: current.attempt.flagged,
            currentIndex: current.attempt.currentIndex,
          })
          const attempt =
            currentSnapshot === snapshot
              ? {
                  ...data.attempt,
                  violations: data.attempt.violations ?? current.attempt.violations,
                }
              : current.attempt

          set((state) => ({
            ...updateAttempt(state, key, () => attempt),
            syncStates: { ...state.syncStates, [key]: 'saved' },
          }))

          if (currentSnapshot !== snapshot) scheduleSync(key, 250)
          return true
        } catch (error) {
          if (isApiError(error) && error.status === 423) {
            set((state) => ({
              ...updateAttempt(state, key, (attempt) => ({
                ...attempt,
                status: 'locked',
              })),
              syncStates: { ...state.syncStates, [key]: 'error' },
            }))
          } else if (isApiError(error) && error.status === 409) {
            set((state) => ({
              ...updateAttempt(state, key, (attempt) => ({
                ...attempt,
                status: 'submitted',
                submittedAt: attempt.submittedAt ?? serverNow(),
              })),
              syncStates: { ...state.syncStates, [key]: 'saved' },
            }))
          } else {
            set((state) => ({
              syncStates: { ...state.syncStates, [key]: 'offline' },
            }))
          }
          return false
        }
      },

      unlockAttempt: async (key, pin) => {
        const local = get().bundles[key]?.attempt
        const bundle = await apiPost<AttemptBundle>(
          `${attemptPath(key)}/unlock`,
          { pin },
        )
        // Jawaban yang diketik tepat sebelum sesi terkunci bisa belum sempat
        // tersinkron. Pertahankan jawaban lokal dan kirim ulang setelah unlock.
        const attempt =
          local && bundle.attempt.status === 'active'
            ? {
                ...bundle.attempt,
                answers: local.answers,
                flagged: local.flagged,
                currentIndex: local.currentIndex,
              }
            : bundle.attempt

        set((state) => ({
          bundles: {
            ...state.bundles,
            [key]: bundleWithAttempt(bundle, attempt),
          },
          syncStates: { ...state.syncStates, [key]: 'saving' },
          exams: upsertExam(state.exams, {
            ...bundle.exam,
            attempt,
          }),
        }))
        scheduleSync(key, 100)
      },

      submitAttempt: (key, autoSubmitted = false) => {
        const bundle = get().bundles[key]
        if (!bundle || bundle.attempt.status === 'submitted') return

        const attempt: Attempt = {
          ...bundle.attempt,
          status: 'submitted',
          submittedAt: serverNow(),
          autoSubmitted,
          updatedAt: serverNow(),
        }

        set((state) => ({
          ...updateAttempt(state, key, () => attempt),
          syncStates: { ...state.syncStates, [key]: 'saving' },
          pendingSubmits: { ...state.pendingSubmits, [key]: true },
        }))

        void get().submitToServer(key)
      },

      submitToServer: async (key) => {
        const bundle = get().bundles[key]
        if (!bundle) return false
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          set((state) => ({
            syncStates: { ...state.syncStates, [key]: 'offline' },
            pendingSubmits: { ...state.pendingSubmits, [key]: true },
          }))
          return false
        }

        try {
          const data = await apiPost<AttemptBundle>(`${attemptPath(key)}/submit`, {
            autoSubmitted: Boolean(bundle.attempt.autoSubmitted),
            answers: bundle.attempt.answers,
            flagged: bundle.attempt.flagged,
            currentIndex: bundle.attempt.currentIndex,
          })
          set((state) => ({
            bundles: { ...state.bundles, [key]: data },
            exams: upsertExam(state.exams, {
              ...data.exam,
              attempt: data.attempt,
            }),
            syncStates: { ...state.syncStates, [key]: 'saved' },
            pendingSubmits: { ...state.pendingSubmits, [key]: false },
          }))
          return true
        } catch {
          set((state) => ({
            syncStates: { ...state.syncStates, [key]: 'offline' },
            pendingSubmits: { ...state.pendingSubmits, [key]: true },
          }))
          return false
        }
      },

      resetDemoAttempt: async (key) => {
        await apiPost(`${attemptPath(key)}/reset-demo`)
        set((state) => {
          const bundle = state.bundles[key]
          const bundles = { ...state.bundles }
          delete bundles[key]
          return {
            bundles,
            pendingViolations: {
              ...state.pendingViolations,
              [key]: [],
            },
            pendingSubmits: {
              ...state.pendingSubmits,
              [key]: false,
            },
            exams: bundle
              ? mergeAttemptIntoExams(state.exams, {
                  ...bundle.attempt,
                  status: 'submitted',
                }).map((exam) =>
                  exam.id === bundle.attempt.examId
                    ? { ...exam, attempt: null }
                    : exam,
                )
              : state.exams,
          }
        })
      },

      flush: async () => {
        if (flushing) return
        if (typeof navigator !== 'undefined' && !navigator.onLine) return
        flushing = true

        try {
          for (const [key, pending] of Object.entries(get().pendingSubmits)) {
            if (pending) await get().submitToServer(key)
          }

          for (const key of Object.keys(get().pendingViolations)) {
            if ((get().pendingViolations[key] ?? []).length > 0) {
              await get().sendViolations(key)
            }
          }

          for (const [key, bundle] of Object.entries(get().bundles)) {
            if (bundle.attempt.status === 'active') {
              await get().syncAttempt(key)
            }
          }
        } finally {
          flushing = false
        }
      },

      clearCache: () =>
        set({
          exams: [],
          examsStatus: 'idle',
          examsError: null,
          bundles: {},
          syncStates: {},
          pendingViolations: {},
          pendingSubmits: {},
        }),
    }),
    {
      name: 'bppi-exam-cache',
      version: 1,
      partialize: (state) => ({
        bundles: state.bundles,
        pendingViolations: state.pendingViolations,
        pendingSubmits: state.pendingSubmits,
      }),
    },
  ),
)

export function summarizeAttempt(attempt: Attempt): AttemptSummary {
  return computeSummary(attempt)
}

export function isAttemptInProgress(attempt: Attempt | undefined) {
  return Boolean(
    attempt && (attempt.status === 'active' || attempt.status === 'locked'),
  )
}

export function isSubmitting(key: string) {
  return Boolean(useExamStore.getState().pendingSubmits[key])
}
