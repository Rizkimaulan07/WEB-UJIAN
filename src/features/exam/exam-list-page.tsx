import {
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Flag,
  GraduationCap,
  LifeBuoy,
  ListChecks,
  Loader2,
  LockKeyhole,
  Maximize2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Timer,
  TriangleAlert,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { DeviceCheckButton } from '@/features/preflight/device-check-dialog'
import { useDeviceReadiness } from '@/hooks/use-device-readiness'
import { usePageTitle } from '@/hooks/use-page-title'
import { useCountdown } from '@/hooks/use-countdown'
import { useAuthStore } from '@/store/auth-store'
import {
  summarizeAttempt,
  useExamStore,
} from '@/store/exam-store'
import type { Attempt, Exam } from '@/types'
import {
  cn,
  formatClock,
  formatDateTime,
  formatDuration,
  greeting,
  todayLabel,
} from '@/lib/utils'

function ActiveCountdown({ deadline }: { deadline: number }) {
  const remaining = useCountdown(deadline)
  return <span className="font-semibold text-foreground">{formatClock(remaining)}</span>
}

function attemptDestination(exam: Exam, attempt?: Attempt) {
  if (!attempt) return `/ujian/${exam.id}/mulai`
  if (attempt.status === 'submitted') return `/ujian/${exam.id}/selesai`
  return `/ujian/${exam.id}/kerjakan`
}

interface ExamAction {
  label: string
  variant: 'default' | 'outline'
  icon: LucideIcon
}

function examAction(attempt?: Attempt): ExamAction {
  if (!attempt) {
    return { label: 'Mulai ujian', variant: 'default', icon: Play }
  }
  if (attempt.status === 'submitted') {
    return { label: 'Lihat status', variant: 'outline', icon: CheckCircle2 }
  }
  if (attempt.status === 'locked') {
    return { label: 'Lihat status kunci', variant: 'outline', icon: LockKeyhole }
  }
  return { label: 'Lanjutkan ujian', variant: 'default', icon: Play }
}

function ReadinessItem({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: string
  tone: 'success' | 'warning' | 'danger' | 'muted'
}) {
  const toneClass = {
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
    muted: 'text-muted-foreground',
  }[tone]

  return (
    <div className="min-w-0 rounded-lg bg-muted/40 px-2 py-1.5">
      <span className="flex items-center gap-1 text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">
        <Icon className={cn('size-3 shrink-0', toneClass)} />
        <span className="truncate">{label}</span>
      </span>
      <p
        className={cn('mt-1 truncate text-[10px] font-bold', toneClass)}
        title={value}
      >
        {value}
      </p>
    </div>
  )
}

function ReadinessCard() {
  const {
    online,
    fullscreen,
    batteryLevel,
    batteryCharging,
    batterySupported,
  } = useDeviceReadiness()

  const batteryPercent =
    batteryLevel === null
      ? null
      : Math.max(0, Math.min(100, Math.round(batteryLevel * 100)))
  const lowBattery =
    batteryPercent !== null && batteryPercent <= 20 && !batteryCharging

  const state = !online
    ? {
        title: 'Koneksi terputus',
        description: 'Sambungkan internet sebelum memulai ujian.',
        icon: WifiOff,
        tone: 'text-destructive',
        surface: 'bg-destructive/10',
        badge: 'danger' as const,
        badgeLabel: 'Perlu dicek',
      }
    : lowBattery
      ? {
          title: 'Baterai lemah',
          description: 'Isi daya perangkat agar ujian tidak terhenti.',
          icon: BatteryLow,
          tone: 'text-warning',
          surface: 'bg-warning/10',
          badge: 'warning' as const,
          badgeLabel: 'Perlu dicek',
        }
      : {
          title: 'Perangkat siap',
          description: fullscreen
            ? 'Layar penuh dan koneksi berjalan.'
            : 'Layar penuh aktif saat ujian dimulai.',
          icon: ShieldCheck,
          tone: 'text-success',
          surface: 'bg-success/10',
          badge: 'success' as const,
          badgeLabel: 'Siap',
        }

  return (
    <div className="w-full rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:max-w-sm">
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl',
            state.surface,
            state.tone,
          )}
        >
          <state.icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold">{state.title}</p>
          <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
            {state.description}
          </p>
        </div>
        <Badge variant={state.badge}>{state.badgeLabel}</Badge>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-border/70 pt-3">
        <ReadinessItem
          icon={online ? Wifi : WifiOff}
          label="Internet"
          value={online ? 'Terhubung' : 'Terputus'}
          tone={online ? 'success' : 'danger'}
        />
        <ReadinessItem
          icon={Maximize2}
          label="Layar penuh"
          value={fullscreen ? 'Aktif' : 'Nonaktif'}
          tone={fullscreen ? 'success' : 'muted'}
        />
        <ReadinessItem
          icon={
            batteryCharging
              ? BatteryCharging
              : lowBattery
                ? BatteryLow
                : BatteryMedium
          }
          label="Baterai"
          value={
            !batterySupported
              ? 'Tidak tersedia'
              : batteryPercent === null
                ? 'Memeriksa…'
                : `${batteryPercent}%${batteryCharging ? ' · mengisi' : ''}`
          }
          tone={
            !batterySupported || batteryPercent === null
              ? 'muted'
              : lowBattery
                ? 'warning'
                : 'success'
          }
        />
      </div>

      <DeviceCheckButton className="mt-2.5 w-full" />
    </div>
  )
}


function statusBadge(attempt?: Attempt) {
  if (!attempt) {
    return <Badge variant="outline">Belum dimulai</Badge>
  }
  if (attempt.status === 'submitted') {
    return (
      <Badge variant="success">
        <CheckCircle2 />
        Selesai
      </Badge>
    )
  }
  if (attempt.status === 'locked') {
    return (
      <Badge variant="danger">
        <LockKeyhole />
        Terkunci
      </Badge>
    )
  }
  return (
    <Badge variant="warning">
      <Timer />
      Sedang berlangsung
    </Badge>
  )
}

function ExamCard({
  exam,
  attempt,
  index,
}: {
  exam: Exam
  attempt?: Attempt
  index: number
}) {
  const summary = attempt ? summarizeAttempt(attempt) : null
  const isActive = attempt?.status === 'active'
  const progress = summary ? Math.round((summary.answered / summary.total) * 100) : 0
  const action = examAction(attempt)

  return (
    <Card
      className={cn(
        'group relative gap-0 overflow-hidden transition-shadow duration-200 hover:shadow-md',
        exam.isDemo && 'border-gold/30',
      )}
      style={{ animationDelay: `${Math.min(index * 70, 280)}ms` }}
    >
      <div
        className={cn(
          'absolute inset-x-0 top-0 h-0.5',
          attempt?.status === 'submitted'
            ? 'bg-success/60'
            : attempt?.status === 'locked'
              ? 'bg-destructive/60'
              : 'bg-primary/50',
        )}
      />

      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="gap-1.5">
            <span className="font-mono text-[9px] tracking-wider">
              {exam.subjectCode}
            </span>
            {exam.subject}
          </Badge>
          {exam.isDemo && (
            <Badge variant="gold">
              <Sparkles />
              Uji coba 5 menit
            </Badge>
          )}
          <span className="ml-auto">{statusBadge(attempt)}</span>
        </div>

        <div className="mt-4 flex items-start gap-4">
          <div className="hidden size-12 shrink-0 items-center justify-center rounded-xl border border-primary/10 bg-primary/[0.06] font-mono text-[11px] font-extrabold tracking-wider text-primary sm:flex">
            {exam.subjectCode}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-balance text-base font-bold tracking-tight sm:text-[17px]">
              {exam.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {exam.description}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-2 text-[11px] text-muted-foreground sm:grid-cols-3">
          <span className="flex items-start gap-1.5">
            <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-primary/70" />
            <span className="leading-snug">{exam.scheduleLabel}</span>
          </span>
          <span className="flex items-start gap-1.5">
            <Clock3 className="mt-0.5 size-3.5 shrink-0 text-primary/70" />
            <span className="leading-snug">
              Durasi {formatDuration(exam.durationMinutes)}
            </span>
          </span>
          <span className="flex items-start gap-1.5">
            <FileText className="mt-0.5 size-3.5 shrink-0 text-primary/70" />
            <span className="leading-snug">
              {exam.totalQuestions ?? 0} soal · {exam.totalPoints ?? 0} poin
            </span>
          </span>
        </div>

        {isActive && summary && attempt && (
          <div className="mt-4 rounded-xl border border-primary/15 bg-primary/[0.035] p-3.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-foreground">Progres jawaban</span>
              <span className="text-muted-foreground">
                {summary.answered}/{summary.total}
              </span>
            </div>
            <Progress
              value={progress}
              className="mt-2 h-1.5"
              aria-label={`${progress}% soal terjawab`}
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Flag className="size-3" />
                {summary.flagged} ragu-ragu
              </span>
              <span>
                Sisa waktu <ActiveCountdown deadline={attempt.deadline} />
              </span>
            </div>
          </div>
        )}

        {attempt?.status === 'locked' && summary && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.045] p-3.5 text-[11px] leading-relaxed text-destructive">
            <LockKeyhole className="mt-0.5 size-4 shrink-0" />
            <span>
              Ujian terkunci setelah {summary.countedViolations} pelanggaran.
              Hubungi pengawas untuk membuka kunci.
            </span>
          </div>
        )}

        {attempt?.status === 'submitted' && summary && (
          <div className="mt-4 rounded-xl border border-success/15 bg-success/[0.04] p-3.5 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-success">
                <CheckCircle2 className="size-3.5" />
                Jawaban tersimpan
              </span>
              <span>
                {summary.answered} dari {summary.total} soal terjawab
              </span>
            </div>
            {attempt.submittedAt && (
              <p className="mt-1.5 text-[10px]">
                Dikumpulkan {formatDateTime(attempt.submittedAt)}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
              <GraduationCap className="size-3 text-muted-foreground" />
            </span>
            <span className="truncate">{exam.teacher}</span>
          </div>
          <Button
            asChild
            variant={action.variant}
            className="w-full sm:w-auto"
          >
            <Link to={attemptDestination(exam, attempt)}>
              {action.label}
              <action.icon />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function ExamListPage() {
  usePageTitle('Ruang Ujian')
  const user = useAuthStore((state) => state.user)
  const exams = useExamStore((state) => state.exams)
  const examsStatus = useExamStore((state) => state.examsStatus)
  const examsError = useExamStore((state) => state.examsError)
  const loadExams = useExamStore((state) => state.loadExams)

  useEffect(() => {
    void loadExams()
  }, [loadExams])

  if (!user) return null

  if (examsStatus === 'loading' && exams.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-6xl flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memuat daftar ujian dari server…
        </p>
      </div>
    )
  }

  if (examsStatus === 'error' && exams.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center px-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <TriangleAlert className="size-6" />
        </span>
        <h1 className="mt-5 text-xl font-bold">Tidak dapat memuat ujian</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {examsError ?? 'Periksa koneksi internet lalu coba lagi.'}
        </p>
        <Button className="mt-6" onClick={() => void loadExams(true)}>
          <RefreshCw />
          Coba lagi
        </Button>
      </div>
    )
  }

  const getAttempt = (examId: string) =>
    exams.find((exam) => exam.id === examId)?.attempt ?? undefined
  const submittedCount = exams.filter(
    (exam) => exam.attempt?.status === 'submitted',
  ).length
  const activeCount = exams.filter((exam) => {
    const attempt = exam.attempt
    return attempt?.status === 'active' || attempt?.status === 'locked'
  }).length
  const notStartedCount = exams.filter((exam) => !exam.attempt).length
  const demoExam = exams.find((exam) => exam.isDemo)
  const demoAttempt = demoExam ? getAttempt(demoExam.id) : undefined
  const firstName = user.name.split(' ')[0]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="animate-fade-up">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 px-2.5 py-1">
                <CalendarDays className="size-3" />
                {todayLabel()}
              </Badge>
              <span className="text-[11px] font-medium text-muted-foreground">
                {user.className} · {user.major}
              </span>
            </div>
            <h1 className="text-balance text-2xl leading-tight font-bold tracking-[-0.03em] sm:text-[2rem]">
              {greeting()}, {firstName}.
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Siap mengerjakan ujian hari ini? Pastikan perangkat dan fokusmu siap.
            </p>
          </div>
          <ReadinessCard />
        </div>
      </header>

      <div className="mt-7 grid animate-fade-up grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            <ListChecks className="size-3.5" />
            <span className="hidden sm:inline">Belum dimulai</span>
            <span className="sm:hidden">Belum</span>
          </div>
          <p className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
            {notStartedCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            <Timer className="size-3.5" />
            <span className="hidden sm:inline">Sedang berlangsung</span>
            <span className="sm:hidden">Aktif</span>
          </div>
          <p className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
            {activeCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            <CheckCircle2 className="size-3.5" />
            <span className="hidden sm:inline">Sudah selesai</span>
            <span className="sm:hidden">Selesai</span>
          </div>
          <p className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
            {submittedCount}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold tracking-tight">Ujian kamu</h2>
            <span className="text-[11px] text-muted-foreground">
              {exams.length} ujian · {user.className}
            </span>
          </div>
          {exams.length === 0 ? (
            <Card className="border-dashed bg-muted/20 shadow-none">
              <CardContent className="flex flex-col items-center px-4 py-12 text-center">
                <FileText className="size-8 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-semibold">
                  Belum ada ujian untuk kelasmu
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Ujian akan muncul setelah administrator membukanya. Hubungi
                  pengawas bila jadwal seharusnya sudah dimulai.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {exams.map((exam, index) => (
                <div
                  key={exam.id}
                  className="animate-fade-up"
                  style={{ animationDelay: `${Math.min(index * 80, 240)}ms` }}
                >
                  <ExamCard
                    exam={exam}
                    attempt={getAttempt(exam.id)}
                    index={index}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4 self-start lg:sticky lg:top-24">
          <Card>
            <CardHeader className="pb-0">
              <CardTitle className="flex items-center gap-2 text-sm">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="size-3.5" />
                </span>
                Tata tertib singkat
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ul className="space-y-3">
                {[
                  'Masuk mode layar penuh sebelum soal ditampilkan.',
                  'Jangan berpindah tab, minimize, atau membuka aplikasi lain.',
                  'Keluar layar penuh dan pindah tab dicatat sebagai pelanggaran.',
                  'Tiga pelanggaran membuat ujian terkunci.',
                  'Soal tidak dapat disalin atau dicetak.',
                ].map((rule, index) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-bold text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="text-[11px] leading-relaxed text-muted-foreground">
                      {rule}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-warning/20 bg-warning/[0.05] p-3 text-[10px] leading-relaxed text-warning">
                <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
                Pelanggaran dikirim ke pengawas dan tidak dapat dihapus sendiri.
              </div>
            </CardContent>
          </Card>

          {demoExam && (
            <div className="brand-surface relative overflow-hidden rounded-2xl p-5 text-white shadow-sm">
              <div className="dotted-grid absolute inset-0 opacity-50" />
              <div className="relative">
                <Badge className="border border-white/15 bg-white/10 text-[9px] tracking-[0.12em] text-white/80 uppercase">
                  <Sparkles className="size-3" />
                  Coba tanpa risiko
                </Badge>
                <h3 className="mt-3 text-base font-bold tracking-tight">
                  Pertama kali di sini?
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-white/60">
                  Coba alur ujian lengkap dalam 5 menit.
                  {demoExam.token && (
                    <>
                      {' '}
                      Token{' '}
                      <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white/90">
                        {demoExam.token}
                      </code>
                    </>
                  )}
                </p>
                <Button
                  asChild
                  className="mt-4 w-full bg-white text-[#0b4f75] hover:bg-white/90"
                >
                  <Link to={attemptDestination(demoExam, demoAttempt)}>
                    {demoAttempt?.status === 'submitted'
                      ? 'Lihat status'
                      : demoAttempt?.status === 'locked'
                        ? 'Lihat status kunci'
                        : demoAttempt
                          ? 'Lanjutkan simulasi'
                          : 'Mulai simulasi'}
                    <Play className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          )}

          <Card className="border-dashed bg-muted/25 shadow-none">
            <CardContent className="flex items-start gap-3 p-4">
              <LifeBuoy className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Butuh bantuan? Angkat tangan atau panggil pengawas. Jangan
                meminjam perangkat atau akun milik siswa lain.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}
