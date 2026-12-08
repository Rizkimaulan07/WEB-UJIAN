import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Filter,
  Flag,
  Loader2,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { useCountdown } from '@/hooks/use-countdown'
import { usePageTitle } from '@/hooks/use-page-title'
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api'
import { cn, formatClock, formatDateTime, formatTime } from '@/lib/utils'
import type { StaffAttempt, StaffOverview } from '@/types'

type AttemptAction = 'unlock' | 'submit'

interface PendingAction {
  type: AttemptAction
  attempt: StaffAttempt
}

function StatusBadge({ attempt }: { attempt: StaffAttempt }) {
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
      <Activity />
      Mengerjakan
    </Badge>
  )
}

function RemainingTime({ attempt }: { attempt: StaffAttempt }) {
  const remaining = useCountdown(attempt.deadline)
  if (attempt.status === 'submitted') {
    return (
      <span className="text-[11px] text-muted-foreground">
        {attempt.submittedAt ? formatTime(attempt.submittedAt) : '—'}
      </span>
    )
  }
  return (
    <span
      className={cn(
        'font-mono text-[11px] font-semibold tabular-nums',
        remaining <= 300 ? 'text-destructive' : 'text-foreground',
      )}
    >
      {formatClock(remaining)}
    </span>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: typeof Activity
  label: string
  value: number | string
  detail: string
  tone: 'primary' | 'success' | 'warning' | 'danger'
}) {
  const tones = {
    primary: 'bg-primary/10 text-primary',
    success: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    danger: 'bg-destructive/10 text-destructive',
  }
  return (
    <Card className="gap-0 py-0">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {label}
            </p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
              {value}
            </p>
          </div>
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              tones[tone],
            )}
          >
            <Icon className="size-4" />
          </span>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          {detail}
        </p>
      </CardContent>
    </Card>
  )
}

export function StaffDashboardPage() {
  usePageTitle('Monitoring Ujian')
  const [data, setData] = useState<StaffOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastSync, setLastSync] = useState<number | null>(null)
  const [examFilter, setExamFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [query, setQuery] = useState('')
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const [acting, setActing] = useState(false)

  const load = useCallback(async (silent = false) => {
    try {
      const overview = await apiGet<StaffOverview>('/api/staff/overview')
      setData(overview)
      setLastSync(Date.now())
      setError('')
    } catch (loadError) {
      setError(apiErrorMessage(loadError))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const interval = window.setInterval(() => void load(true), 10_000)
    return () => window.clearInterval(interval)
  }, [load])

  const runAction = async () => {
    if (!pendingAction) return
    setActing(true)
    try {
      const base = `/api/staff/attempts/${encodeURIComponent(pendingAction.attempt.key)}`
      if (pendingAction.type === 'unlock') {
        await apiPost(`${base}/unlock`)
        toast.success('Kunci ujian dibuka.', {
          description: `${pendingAction.attempt.student.name} dapat melanjutkan ujian.`,
        })
      } else {
        await apiPost(`${base}/submit`, { autoSubmitted: false })
        toast.success('Jawaban dikumpulkan oleh pengawas.', {
          description: pendingAction.attempt.student.name,
        })
      }
      setPendingAction(null)
      await load(true)
    } catch (actionError) {
      toast.error(apiErrorMessage(actionError))
    } finally {
      setActing(false)
    }
  }

  const attempts = (data?.attempts ?? []).filter((attempt) => {
    if (examFilter && attempt.examId !== examFilter) return false
    if (statusFilter && attempt.status !== statusFilter) return false
    if (query) {
      const haystack =
        `${attempt.student.name} ${attempt.student.username} ${attempt.student.className ?? ''}`.toLowerCase()
      if (!haystack.includes(query.toLowerCase())) return false
    }
    return true
  })

  const counts = data?.counts
  const lockedCount = data?.attempts.filter(
    (attempt) => attempt.status === 'locked',
  ).length

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1.5">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-50" />
                <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
              </span>
              Live monitoring
            </Badge>
            {lastSync && (
              <span className="text-[10px] text-muted-foreground">
                Diperbarui {formatTime(lastSync)}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.03em] sm:text-[2rem]">
            Pengawasan ujian
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Pantau progres siswa, tangani pelanggaran, dan buka kunci sesi yang
            terhenti. Data diperbarui otomatis setiap 10 detik.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Muat ulang
          </Button>
          <Button asChild>
            <Link to="/guru/hasil">
              Lihat rekap hasil
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.06] p-3 text-xs leading-relaxed text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            {error}
            {data
              ? ' Menampilkan data terakhir yang berhasil dimuat.'
              : ''}
          </span>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={Activity}
          label="Sedang mengerjakan"
          value={counts?.active ?? 0}
          detail="Sesi aktif yang terhubung ke server"
          tone="warning"
        />
        <StatCard
          icon={LockKeyhole}
          label="Terkunci"
          value={lockedCount ?? counts?.locked ?? 0}
          detail="Menunggu tindakan pengawas"
          tone="danger"
        />
        <StatCard
          icon={CheckCircle2}
          label="Selesai"
          value={counts?.submitted ?? 0}
          detail="Jawaban sudah dikumpulkan"
          tone="success"
        />
        <StatCard
          icon={Flag}
          label="Pelanggaran"
          value={counts?.violations ?? 0}
          detail={`${counts?.students ?? 0} siswa · ${counts?.openExams ?? 0} ujian dibuka`}
          tone="primary"
        />
      </div>

      <Card className="mt-5 gap-0 py-0">
        <CardHeader className="border-b border-border/70 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="size-4 text-primary" />
              Sesi ujian
              <span className="text-[11px] font-normal text-muted-foreground">
                ({attempts.length})
              </span>
            </CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari nama, NIS, kelas…"
                  className="h-9 w-full pl-9 text-xs sm:w-56"
                  aria-label="Cari sesi ujian"
                />
              </div>
              <label className="relative">
                <Filter className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <select
                  value={examFilter}
                  onChange={(event) => setExamFilter(event.target.value)}
                  className="h-9 w-full appearance-none rounded-lg border border-input bg-background pr-8 pl-9 text-xs font-medium shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:w-52"
                  aria-label="Filter ujian"
                >
                  <option value="">Semua ujian</option>
                  {(data?.exams ?? []).map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.subject} — {exam.className}
                    </option>
                  ))}
                </select>
              </label>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Filter status"
              >
                <option value="">Semua status</option>
                <option value="active">Mengerjakan</option>
                <option value="locked">Terkunci</option>
                <option value="submitted">Selesai</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat sesi ujian…
            </div>
          ) : attempts.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
              <Users className="size-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-semibold">Belum ada sesi yang cocok</p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                Sesi muncul setelah siswa memulai ujian. Ubah filter atau minta
                siswa masuk dengan akun masing-masing.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/30 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2.5">Siswa</th>
                    <th className="px-4 py-2.5">Ujian</th>
                    <th className="px-4 py-2.5">Progres</th>
                    <th className="px-4 py-2.5">Pelanggaran</th>
                    <th className="px-4 py-2.5">Sisa waktu</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((attempt) => {
                    const progress =
                      attempt.total > 0
                        ? Math.round((attempt.answered / attempt.total) * 100)
                        : 0
                    return (
                      <tr
                        key={attempt.key}
                        className="border-b border-border/60 text-xs last:border-0 hover:bg-muted/20"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">
                            {attempt.student.name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {attempt.student.username}
                            {attempt.student.className
                              ? ` · ${attempt.student.className}`
                              : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{attempt.exam.title}</p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {attempt.exam.subject}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Progress value={progress} className="h-1.5 w-20" />
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                              {attempt.answered}/{attempt.total}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {attempt.violationCount > 0 ? (
                            <Badge
                              variant={
                                attempt.violationCount >= attempt.maxViolations
                                  ? 'danger'
                                  : 'warning'
                              }
                              className="gap-1"
                            >
                              <ShieldAlert className="size-3" />
                              {attempt.violationCount}
                            </Badge>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Bersih
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <RemainingTime attempt={attempt} />
                          <p
                            className="mt-0.5 text-[9px] text-muted-foreground"
                            title={formatDateTime(attempt.updatedAt ?? attempt.lastSeenAt ?? attempt.startedAt)}
                          >
                            Aktif {formatTime(attempt.updatedAt ?? attempt.lastSeenAt ?? attempt.startedAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge attempt={attempt} />
                          {attempt.status === 'submitted' &&
                            attempt.score !== undefined && (
                              <p className="mt-1 text-[10px] text-muted-foreground">
                                Nilai {attempt.score}/{attempt.maxScore}
                                {attempt.graded ? '' : ' · esai belum dinilai'}
                              </p>
                            )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {attempt.status === 'locked' ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                setPendingAction({ type: 'unlock', attempt })
                              }
                            >
                              <LockKeyhole />
                              Buka kunci
                            </Button>
                          ) : attempt.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPendingAction({ type: 'submit', attempt })
                              }
                            >
                              <Clock3 />
                              Kumpulkan
                            </Button>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              Selesai
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        Membuka kunci tidak menghapus catatan pelanggaran. Waktu ujian tetap
        berjalan dan pelanggaran berikutnya dapat mengunci ulang sesi.
      </p>

      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open && !acting) setPendingAction(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingAction?.type === 'unlock'
                ? 'Buka kunci sesi ujian?'
                : 'Kumpulkan jawaban siswa?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.type === 'unlock'
                ? `Sesi ${pendingAction?.attempt.student.name} akan dapat dilanjutkan. Catatan pelanggaran tetap tersimpan.`
                : `Jawaban ${pendingAction?.attempt.student.name} akan langsung dikumpulkan dan tidak dapat diubah lagi.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={acting}
              onClick={(event) => {
                event.preventDefault()
                void runAction()
              }}
            >
              {acting && <Loader2 className="size-4 animate-spin" />}
              {pendingAction?.type === 'unlock'
                ? 'Ya, buka kunci'
                : 'Ya, kumpulkan'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
