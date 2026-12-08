import {
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  CloudOff,
  Clock3,
  FileWarning,
  Flag,
  LayoutGrid,
  Loader2,
  ShieldCheck,
  WifiOff,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { LogoMark } from '@/components/brand/logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { QuestionCard } from '@/features/exam/question-card'
import { QuestionNavigator } from '@/features/exam/question-navigator'
import { SubmitDialog } from '@/features/exam/submit-dialog'
import { FullscreenGate } from '@/features/proctor/fullscreen-gate'
import { LockedExamView } from '@/features/proctor/locked-exam-view'
import {
  ViolationOverlay,
  type ViolationOverlayState,
} from '@/features/proctor/violation-overlay'
import { useAntiCheat } from '@/features/proctor/use-anti-cheat'
import { useCountdown } from '@/hooks/use-countdown'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { usePageTitle } from '@/hooks/use-page-title'
import { playAlarm, primeAlarm, stopAlarm } from '@/lib/alarm'
import { apiErrorMessage } from '@/lib/api'
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenErrorMessage,
  isFullscreen,
} from '@/lib/fullscreen'
import { cn, formatClock, formatDuration } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import { summarizeAttempt, useExamStore } from '@/store/exam-store'
import type { Attempt, Exam, Question } from '@/types'

type SaveState = 'saving' | 'saved' | 'offline' | 'error'
type TimerStage = 'normal' | 'warning' | 'critical'

function getTimerThresholds(totalSeconds: number) {
  return {
    warning: Math.min(10 * 60, Math.max(10, Math.floor(totalSeconds / 3))),
    critical: Math.min(5 * 60, Math.max(5, Math.floor(totalSeconds / 6))),
  }
}

function SaveIndicator({
  online,
  state,
}: {
  online: boolean
  state: SaveState
}) {
  const offline = !online || state === 'offline'
  const failed = state === 'error'
  const label = offline
    ? 'Disimpan di perangkat'
    : failed
      ? 'Gagal menyimpan'
      : state === 'saving'
        ? 'Menyimpan...'
        : 'Tersimpan'

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-semibold',
        offline || failed
          ? 'border-warning/25 bg-warning/[0.06] text-warning'
          : 'border-border/80 bg-muted/25 text-muted-foreground',
      )}
      aria-live="polite"
      aria-label={label}
      title={label}
    >
      {offline || failed ? (
        <CloudOff className="size-3.5" />
      ) : state === 'saving' ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <CloudCheck className="size-3.5 text-success" />
      )}
      <span className="hidden sm:inline">{label}</span>
    </div>
  )
}

function TimerChip({
  remaining,
  stage,
}: {
  remaining: number
  stage: TimerStage
}) {
  const critical = stage === 'critical'
  const warning = stage === 'warning'

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5',
        critical
          ? 'border-destructive/25 bg-destructive/[0.07] text-destructive'
          : warning
            ? 'border-warning/25 bg-warning/[0.06] text-warning'
            : 'border-border/80 bg-muted/25 text-foreground',
      )}
      role="timer"
      aria-label={`Sisa waktu ${formatClock(remaining)}`}
    >
      <Clock3 className="size-3.5" />
      <span className="font-mono text-xs font-bold tabular-nums">
        {formatClock(remaining)}
      </span>
      {critical && (
        <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
      )}
    </div>
  )
}

type BootState = 'loading' | 'ready' | 'missing' | 'error'

export function ExamPage() {
  const { examId } = useParams<{ examId: string }>()
  const user = useAuthStore((state) => state.user)
  const key = user && examId ? `${user.id}:${examId}` : ''
  const bundle = useExamStore((state) => (key ? state.bundles[key] : undefined))
  const loadAttempt = useExamStore((state) => state.loadAttempt)

  const [bootState, setBootState] = useState<BootState>('loading')
  const [bootError, setBootError] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)

  usePageTitle(bundle?.exam ? `Ujian ${bundle.exam.subject}` : 'Ujian')

  useEffect(() => {
    if (!key) return

    const existing = useExamStore.getState().bundles[key]
    if (existing) {
      setBootState('ready')
      // Kirim jawaban yang mungkin belum tersimpan saat halaman terakhir ditutup.
      void useExamStore.getState().flush()
      return
    }

    let cancelled = false
    setBootState('loading')
    setBootError('')

    loadAttempt(key)
      .then((loaded) => {
        if (cancelled) return
        setBootState(loaded ? 'ready' : 'missing')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setBootError(apiErrorMessage(error))
        setBootState('error')
      })

    return () => {
      cancelled = true
    }
  }, [key, loadAttempt, reloadNonce])

  if (!user || !examId) return null

  if (bootState === 'loading') {
    return (
      <div
        className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-3 px-4 text-center"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memuat sesi ujian dari server…
        </p>
      </div>
    )
  }

  if (bootState === 'missing') {
    return <Navigate to={`/ujian/${examId}/mulai`} replace />
  }

  if (bootState === 'error' || !bundle) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 text-center">
        <FileWarning className="size-10 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-bold">Sesi ujian tidak dapat dimuat</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {bootError || 'Periksa koneksi internet lalu coba lagi.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => setReloadNonce((value) => value + 1)}>
            Coba lagi
          </Button>
          <Button variant="outline" onClick={() => window.history.back()}>
            Kembali
          </Button>
        </div>
      </div>
    )
  }

  if (bundle.attempt.status === 'submitted') {
    return <Navigate to={`/ujian/${examId}/selesai`} replace />
  }

  return (
    <ExamSession
      exam={bundle.exam}
      attempt={bundle.attempt}
      questions={bundle.questions}
    />
  )
}

function ExamSession({
  exam,
  attempt,
  questions,
}: {
  exam: Exam
  attempt: Attempt
  questions: Question[]
}) {
  const navigate = useNavigate()
  const setAnswer = useExamStore((state) => state.setAnswer)
  const toggleFlag = useExamStore((state) => state.toggleFlag)
  const setCurrentIndex = useExamStore((state) => state.setCurrentIndex)
  const reportViolation = useExamStore((state) => state.reportViolation)
  const unlockAttempt = useExamStore((state) => state.unlockAttempt)
  const submitAttempt = useExamStore((state) => state.submitAttempt)
  const flush = useExamStore((state) => state.flush)
  const syncState = useExamStore(
    (state) => (state.syncStates[attempt.key] ?? 'saved') as SaveState,
  )

  const remaining = useCountdown(attempt.deadline)
  const summary = summarizeAttempt(attempt)
  const online = useOnlineStatus()

  const [armed, setArmed] = useState(() => isFullscreen())
  const [overlay, setOverlay] = useState<ViolationOverlayState | null>(null)
  const [overlayBusy, setOverlayBusy] = useState(false)
  const [overlayError, setOverlayError] = useState('')
  const [gateBusy, setGateBusy] = useState(false)
  const [gateError, setGateError] = useState('')
  const [navOpen, setNavOpen] = useState(false)
  const [submitOpen, setSubmitOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const finishingRef = useRef(false)
  const previousOnlineRef = useRef(online)
  const warnedWarningRef = useRef(false)
  const warnedCriticalRef = useRef(false)

  const questionsById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  )

  const currentIndex = Math.min(
    attempt.currentIndex,
    Math.max(0, attempt.questionIds.length - 1),
  )
  const currentQuestionId = attempt.questionIds[currentIndex] ?? ''
  const question = questionsById.get(currentQuestionId)
  const selectedOption = attempt.answers[currentQuestionId]
  const isFlagged = attempt.flagged.includes(currentQuestionId)
  const isLast = currentIndex >= attempt.questionIds.length - 1

  const totalSeconds = Math.max(
    1,
    Math.round((attempt.deadline - attempt.startedAt) / 1000),
  )
  const elapsedPercent = Math.min(
    100,
    Math.max(0, Math.round(((totalSeconds - remaining) / totalSeconds) * 100)),
  )
  const thresholds = getTimerThresholds(totalSeconds)
  const critical = remaining <= thresholds.critical
  const warning = !critical && remaining <= thresholds.warning
  const timerStage: TimerStage = critical
    ? 'critical'
    : warning
      ? 'warning'
      : 'normal'

  // Bersihkan alarm, timer, dan notifikasi ujian jika halaman ditinggalkan.
  useEffect(() => {
    return () => {
      stopAlarm()
      toast.dismiss('time-warning')
      toast.dismiss('blocked-action')
      toast.dismiss('connection')
    }
  }, [])

  // Auto-submit ketika waktu habis, termasuk saat ujian dalam keadaan terkunci.
  useEffect(() => {
    if (remaining > 0 || finishingRef.current || attempt.status === 'submitted') {
      return
    }

    finishingRef.current = true
    setSubmitting(true)
    stopAlarm()
    submitAttempt(attempt.key, true)
    void exitFullscreen()
    navigate(`/ujian/${exam.id}/selesai`, { replace: true })
  }, [
    attempt.key,
    attempt.status,
    exam.id,
    navigate,
    remaining,
    submitAttempt,
  ])

  // Peringatan sebelum waktu habis. Ambang menyesuaikan durasi ujian agar
  // simulasi singkat tidak langsung memicu peringatan saat baru dimulai.
  useEffect(() => {
    if (!armed || remaining <= 0) return

    if (remaining <= thresholds.critical && !warnedCriticalRef.current) {
      warnedCriticalRef.current = true
      warnedWarningRef.current = true
      const minutes = Math.max(1, Math.ceil(thresholds.critical / 60))
      toast.warning(`${formatDuration(minutes)} tersisa`, {
        id: 'time-warning',
        description: 'Periksa kembali jawabanmu dan segera kumpulkan.',
        duration: 7000,
      })
    } else if (
      remaining <= thresholds.warning &&
      !warnedWarningRef.current
    ) {
      warnedWarningRef.current = true
      const minutes = Math.max(1, Math.ceil(thresholds.warning / 60))
      toast.info(`${formatDuration(minutes)} tersisa`, {
        id: 'time-warning',
        description: 'Gunakan waktu yang tersisa untuk memeriksa jawaban.',
        duration: 6000,
      })
    }
  }, [remaining, armed, thresholds.critical, thresholds.warning])

  // Peringatan koneksi dan kirim ulang antrean saat jaringan pulih.
  useEffect(() => {
    if (previousOnlineRef.current === online) return
    previousOnlineRef.current = online

    if (online) {
      void flush()
      toast.success('Koneksi pulih', {
        id: 'connection',
        description: 'Jawaban di perangkat akan dikirim kembali ke server.',
      })
    } else {
      toast.warning('Koneksi terputus', {
        id: 'connection',
        duration: 8000,
        description:
          'Jangan tutup halaman. Jawaban tetap disimpan di perangkat ini.',
      })
    }
  }, [online, flush])

  // Peringatan ketika menutup atau memuat ulang halaman.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  const handleAnswer = (value: string) => {
    if (!currentQuestionId) return
    setAnswer(attempt.key, currentQuestionId, value)
  }

  const handleViolation = (violation: {
    type: ViolationOverlayState['type']
    label: string
  }) => {
    if (finishingRef.current) return

    const result = reportViolation(attempt.key, violation)
    if (result.count === 0) return

    void playAlarm()
    setSubmitOpen(false)
    setNavOpen(false)
    setOverlayError('')
    setOverlay({
      label: violation.label,
      count: result.count,
      locked: result.locked,
      type: violation.type,
    })
  }

  useAntiCheat({
    active:
      armed && !overlay && attempt.status === 'active' && remaining > 0,
    onViolation: handleViolation,
    onBlockedAction: (message) => {
      toast.warning('Tindakan diblokir', {
        id: 'blocked-action',
        description: message,
        duration: 3500,
      })
    },
  })

  const goTo = (index: number) => {
    if (index < 0 || index >= attempt.questionIds.length) return
    setCurrentIndex(attempt.key, index)
    setNavOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleNext = () => {
    if (isLast) {
      setSubmitOpen(true)
      return
    }
    goTo(currentIndex + 1)
  }

  const handlePrev = () => {
    if (currentIndex === 0) return
    goTo(currentIndex - 1)
  }

  const handleToggleFlag = () => {
    if (!currentQuestionId) return
    toggleFlag(attempt.key, currentQuestionId)
  }

  const handleEnterFullscreen = async () => {
    setGateBusy(true)
    setGateError('')
    void primeAlarm()

    try {
      await enterFullscreen()
      setArmed(true)
      setGateError('')
    } catch (error) {
      setGateError(fullscreenErrorMessage(error))
    } finally {
      setGateBusy(false)
    }
  }

  const handleDismissOverlay = async () => {
    setOverlayBusy(true)
    setOverlayError('')

    try {
      if (!isFullscreen()) await enterFullscreen()
      stopAlarm()
      setOverlay(null)
      setArmed(true)
    } catch (error) {
      setOverlayError(fullscreenErrorMessage(error))
    } finally {
      setOverlayBusy(false)
    }
  }

  const handleUnlock = async (pin: string): Promise<string | null> => {
    setOverlayBusy(true)
    setOverlayError('')

    try {
      await unlockAttempt(attempt.key, pin)
      stopAlarm()
      setOverlay(null)
      setOverlayError('')
      setArmed(isFullscreen())
      toast.success('Kunci ujian dibuka oleh pengawas.', {
        description: 'Waktu ujian tetap berjalan. Lanjutkan dengan fokus.',
      })
      return null
    } catch (error) {
      const message = apiErrorMessage(error)
      setOverlayError(message)
      return message
    } finally {
      setOverlayBusy(false)
    }
  }

  const handleConfirmSubmit = () => {
    if (finishingRef.current) return

    finishingRef.current = true
    setSubmitting(true)
    setSubmitOpen(false)
    stopAlarm()
    submitAttempt(attempt.key, false)
    void exitFullscreen()
    navigate(`/ujian/${exam.id}/selesai`, { replace: true })
  }

  if (attempt.status === 'locked' && !overlay) {
    return (
      <LockedExamView
        attempt={attempt}
        exam={exam}
        remaining={remaining}
        onUnlock={handleUnlock}
      />
    )
  }

  if (!armed && !overlay) {
    return (
      <FullscreenGate
        examTitle={exam.title}
        examSubject={exam.subject}
        remaining={remaining}
        busy={gateBusy}
        error={gateError}
        onEnter={handleEnterFullscreen}
      />
    )
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <LogoMark size={32} />

          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-medium text-muted-foreground">
              {exam.subject} · {exam.className}
            </p>
            <p className="truncate text-[13px] font-bold tracking-tight">
              {exam.title}
            </p>
          </div>

          <Badge
            variant="secondary"
            className="hidden gap-1.5 py-1 text-[9px] tracking-wide uppercase md:inline-flex"
          >
            <ShieldCheck className="size-3" />
            Mode ujian aktif
          </Badge>

          <div className="flex items-center gap-1.5">
            <SaveIndicator online={online} state={syncState} />
            <div className="lg:hidden">
              <TimerChip remaining={remaining} stage={timerStage} />
            </div>
          </div>
        </div>

        {!online && (
          <div className="border-t border-warning/20 bg-warning/[0.07] px-4 py-2">
            <div className="mx-auto flex max-w-[1440px] items-center gap-2 text-[10px] font-medium text-warning">
              <WifiOff className="size-3.5 shrink-0" />
              <span>
                Koneksi terputus. Jawaban disimpan di perangkat dan akan dikirim
                saat koneksi pulih.
              </span>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 pt-5 pb-28 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_350px] lg:gap-6 lg:pb-10">
        <section className="min-w-0" id="question-top">
          {question ? (
            <QuestionCard
              question={question}
              number={currentIndex + 1}
              total={attempt.questionIds.length}
              selectedOption={selectedOption}
              optionOrder={attempt.optionOrder[currentQuestionId]}
              onSelectOption={handleAnswer}
              onCommitEssay={handleAnswer}
            />
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center py-16 text-center">
                <FileWarning className="size-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-semibold">Soal tidak ditemukan</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Hubungi pengawas untuk melaporkan masalah ini.
                </p>
              </CardContent>
            </Card>
          )}

          <div className="mt-4 hidden items-center justify-between gap-3 lg:flex">
            <Button
              variant="outline"
              onClick={handlePrev}
              disabled={currentIndex === 0}
            >
              <ChevronLeft />
              Sebelumnya
            </Button>
            <Button
              variant={isFlagged ? 'warning' : 'outline'}
              onClick={handleToggleFlag}
              className={cn(isFlagged && 'border-warning')}
            >
              <Flag />
              {isFlagged ? 'Batalkan ragu-ragu' : 'Tandai ragu-ragu'}
            </Button>
            <Button onClick={handleNext}>
              {isLast ? 'Tinjau jawaban' : 'Berikutnya'}
              <ChevronRight />
            </Button>
          </div>
        </section>

        <aside className="hidden self-start lg:block">
          <div className="sticky top-24 space-y-4">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                    Sisa waktu
                  </span>
                  <Badge
                    variant={critical ? 'danger' : warning ? 'warning' : 'secondary'}
                    className="text-[9px]"
                  >
                    {critical ? 'Kritis' : warning ? 'Segera' : 'Normal'}
                  </Badge>
                </div>
                <p
                  className={cn(
                    'mt-2 font-mono text-[2.4rem] leading-none font-bold tracking-tight tabular-nums',
                    critical
                      ? 'text-destructive'
                      : warning
                        ? 'text-warning'
                        : 'text-foreground',
                  )}
                  role="timer"
                  aria-label={`Sisa waktu ${formatClock(remaining)}`}
                >
                  {formatClock(remaining)}
                </p>
                <Progress
                  value={elapsedPercent}
                  className="mt-4 h-1.5"
                  indicatorClassName={
                    critical
                      ? 'bg-destructive'
                      : warning
                        ? 'bg-warning'
                        : 'bg-primary'
                  }
                  aria-label={`Waktu terpakai ${elapsedPercent}%`}
                />
                <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Waktu terpakai</span>
                  <span>{elapsedPercent}%</span>
                </div>
                {critical && (
                  <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/[0.05] px-2.5 py-2 text-[10px] font-semibold text-destructive">
                    <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
                    Waktu hampir habis. Periksa jawabanmu.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <QuestionNavigator
                  attempt={attempt}
                  summary={summary}
                  onSelect={goTo}
                  onOpenSubmit={() => setSubmitOpen(true)}
                />
              </CardContent>
            </Card>
          </div>
        </aside>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-md lg:hidden">
        <div className="safe-bottom mx-auto flex max-w-2xl items-center gap-2 px-3 pt-2.5">
          <Button
            variant="outline"
            size="icon"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            aria-label="Soal sebelumnya"
          >
            <ChevronLeft />
          </Button>
          <Button
            variant={isFlagged ? 'warning' : 'outline'}
            onClick={handleToggleFlag}
            className="h-10 flex-1 gap-1.5 px-2 text-[11px]"
          >
            <Flag />
            {isFlagged ? 'Batal ragu' : 'Ragu-ragu'}
          </Button>
          <Button
            onClick={handleNext}
            className="h-10 flex-1 gap-1.5 px-2 text-[11px]"
          >
            {isLast ? 'Tinjau' : 'Berikutnya'}
            <ChevronRight />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setNavOpen(true)}
            aria-label="Buka daftar soal"
          >
            <LayoutGrid />
          </Button>
        </div>
      </div>

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Daftar soal</SheetTitle>
            <SheetDescription>
              Pilih nomor soal untuk berpindah. Warna kuning menandakan soal yang
              kamu tandai ragu-ragu.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <QuestionNavigator
              attempt={attempt}
              summary={summary}
              onSelect={goTo}
              onOpenSubmit={() => {
                setNavOpen(false)
                setSubmitOpen(true)
              }}
              showHeader={false}
              gridClassName="grid-cols-6 sm:grid-cols-8"
            />
          </div>
        </SheetContent>
      </Sheet>

      <SubmitDialog
        open={submitOpen}
        onOpenChange={setSubmitOpen}
        attempt={attempt}
        exam={exam}
        submitting={submitting}
        onConfirm={handleConfirmSubmit}
      />

      {overlay && (
        <ViolationOverlay
          state={
            attempt.status === 'locked'
              ? {
                  ...overlay,
                  locked: true,
                  count: Math.max(overlay.count, summary.countedViolations),
                }
              : overlay
          }
          maxViolations={attempt.maxViolations}
          busy={overlayBusy}
          error={overlayError}
          onDismiss={() => void handleDismissOverlay()}
          onUnlock={handleUnlock}
        />
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {question
          ? `Soal ${currentIndex + 1} dari ${attempt.questionIds.length}. ${selectedOption ? 'Sudah dijawab.' : 'Belum dijawab.'}`
          : ''}
      </span>
    </div>
  )
}
