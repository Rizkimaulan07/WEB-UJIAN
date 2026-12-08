import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  CloudOff,
  FileWarning,
  Flag,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { usePageTitle } from '@/hooks/use-page-title'
import { stopAlarm } from '@/lib/alarm'
import { apiErrorMessage } from '@/lib/api'
import { exitFullscreen } from '@/lib/fullscreen'
import { formatClock, formatDateTime } from '@/lib/utils'
import { useAuthStore } from '@/store/auth-store'
import { summarizeAttempt, useExamStore } from '@/store/exam-store'

type BootState = 'loading' | 'ready' | 'missing' | 'error'

export function ExamFinishedPage() {
  const { examId } = useParams<{ examId: string }>()
  const user = useAuthStore((state) => state.user)
  const navigate = useNavigate()
  const key = user && examId ? `${user.id}:${examId}` : ''
  const bundle = useExamStore((state) => (key ? state.bundles[key] : undefined))
  const loadAttempt = useExamStore((state) => state.loadAttempt)
  const resetDemoAttempt = useExamStore((state) => state.resetDemoAttempt)
  const pendingSubmit = useExamStore((state) =>
    key ? Boolean(state.pendingSubmits[key]) : false,
  )
  const syncState = useExamStore((state) =>
    key ? (state.syncStates[key] ?? 'saved') : 'saved',
  )

  const [bootState, setBootState] = useState<BootState>(
    bundle ? 'ready' : 'loading',
  )
  const [bootError, setBootError] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)
  const [retrying, setRetrying] = useState(false)

  usePageTitle(
    bundle?.exam ? `Selesai — ${bundle.exam.subject}` : 'Ujian selesai',
  )

  useEffect(() => {
    stopAlarm()
    void exitFullscreen()
  }, [])

  useEffect(() => {
    if (!key) return

    const existing = useExamStore.getState().bundles[key]
    if (existing) {
      setBootState('ready')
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
        className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center gap-3 px-4 text-center"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memuat hasil ujian dari server…
        </p>
      </div>
    )
  }

  if (bootState === 'error') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <FileWarning className="size-10 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-bold">Hasil ujian tidak dapat dimuat</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {bootError || 'Periksa koneksi internet lalu coba lagi.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => setReloadNonce((value) => value + 1)}>
            Coba lagi
          </Button>
          <Button asChild variant="outline">
            <Link to="/ujian">Daftar ujian</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (bootState === 'missing' || !bundle) {
    return <Navigate to={`/ujian/${examId}/mulai`} replace />
  }

  const exam = bundle.exam
  const attempt = bundle.attempt

  if (attempt.status !== 'submitted') {
    return <Navigate to={`/ujian/${examId}/kerjakan`} replace />
  }

  const summary = summarizeAttempt(attempt)
  const submittedAt = attempt.submittedAt ?? attempt.deadline
  const usedSeconds = Math.max(
    0,
    Math.round((submittedAt - attempt.startedAt) / 1000),
  )
  const sending = pendingSubmit || syncState === 'offline'
  const hasScore = attempt.graded && attempt.score !== undefined

  const handleRetry = async () => {
    if (retrying || pendingSubmit) return
    setRetrying(true)
    try {
      await resetDemoAttempt(attempt.key)
      toast.success('Simulasi diatur ulang. Kamu bisa mencoba lagi dari awal.')
      navigate(`/ujian/${exam.id}/mulai`)
    } catch (error) {
      toast.error(apiErrorMessage(error))
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="animate-fade-up text-center">
        <div className="relative mx-auto flex size-20 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-success/10" />
          <span className="absolute inset-2 rounded-full border border-success/20" />
          <span className="relative flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <Check className="size-7" strokeWidth={3} />
          </span>
          <Sparkles className="absolute -top-1 -right-1 size-5 text-gold" />
        </div>

        <div className="mt-5 flex justify-center">
          {attempt.autoSubmitted ? (
            <Badge variant="warning" className="gap-1.5 py-1">
              <Clock3 className="size-3" />
              Dikumpulkan otomatis
            </Badge>
          ) : (
            <Badge variant="success" className="gap-1.5 py-1">
              <CheckCircle2 className="size-3" />
              Jawaban tersimpan
            </Badge>
          )}
        </div>

        <h1 className="mt-3 text-balance text-2xl font-bold tracking-[-0.03em] sm:text-[2rem]">
          Ujian selesai. Terima kasih sudah jujur.
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          {attempt.autoSubmitted
            ? 'Waktu ujian telah habis, sehingga jawabanmu dikumpulkan secara otomatis oleh server.'
            : 'Jawabanmu sudah diterima server. Kamu bisa menutup halaman ini atau kembali ke daftar ujian.'}
        </p>
      </div>

      <Card className="mt-8 animate-fade-up overflow-hidden">
        <div className="border-b border-border/70 bg-muted/25 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-mono">
              {exam.subjectCode}
            </Badge>
            <Badge variant="outline">{exam.className}</Badge>
            {exam.isDemo && <Badge variant="gold">Uji coba</Badge>}
          </div>
          <h2 className="mt-2.5 text-lg font-bold tracking-tight">
            {exam.title} — {exam.subject}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {exam.teacher}
          </p>
        </div>

        <CardContent className="p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
            {[
              {
                icon: CheckCircle2,
                label: 'Terjawab',
                value: `${summary.answered}/${summary.total}`,
              },
              {
                icon: Clock3,
                label: 'Durasi',
                value: formatClock(usedSeconds),
              },
              {
                icon: Flag,
                label: 'Pelanggaran',
                value: `${summary.countedViolations}`,
              },
              {
                icon: ShieldCheck,
                label: 'Status',
                value: sending ? 'Menunggu' : 'Terkirim',
              },
            ].map((item) => (
              <div key={item.label} className="bg-card p-4">
                <item.icon className="size-4 text-primary/70" />
                <p className="mt-2 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {item.label}
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {sending && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning/20 bg-warning/[0.05] p-3.5 text-[11px] leading-relaxed text-warning"
            >
              <CloudOff className="mt-0.5 size-4 shrink-0" />
              <span>
                Jawabanmu masih tersimpan di perangkat ini dan akan dikirim
                otomatis saat koneksi pulih. Jangan hapus data peramban sebelum
                pengawas mengonfirmasi jawaban diterima.
              </span>
            </div>
          )}

          {hasScore ? (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/[0.045] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-[0.12em] text-primary uppercase">
                  Nilai pilihan ganda
                </p>
                <p className="mt-1 font-mono text-3xl leading-none font-bold tabular-nums">
                  {attempt.score}
                  <span className="text-sm font-medium text-muted-foreground">
                    {' '}
                    / {attempt.maxScore}
                  </span>
                </p>
              </div>
              <Badge variant="success" className="gap-1.5 self-start sm:self-auto">
                <CheckCircle2 className="size-3" />
                Dinilai otomatis
              </Badge>
            </div>
          ) : (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning/20 bg-warning/[0.05] p-3.5 text-[11px] leading-relaxed text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>
                Ada jawaban esai yang menunggu penilaian guru. Nilai akhir akan
                diumumkan setelah penilaian selesai.
              </span>
            </div>
          )}

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/20 p-3.5 text-[11px] leading-relaxed text-muted-foreground">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary/70" />
            <span>
              Dikumpulkan {formatDateTime(submittedAt)}. Catatan pelanggaran dan
              jawaban tersimpan pada server ujian.
            </span>
          </div>

          {summary.countedViolations > 0 && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-warning/20 bg-warning/[0.05] p-3.5 text-[11px] leading-relaxed text-warning">
              <Flag className="mt-0.5 size-4 shrink-0" />
              <span>
                Tercatat {summary.countedViolations} pelanggaran selama ujian.
                Pengawas dapat meninjau catatan ini setelah ujian berakhir.
              </span>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg" className="flex-1">
              <Link to="/ujian">
                Kembali ke daftar ujian
                <ArrowRight />
              </Link>
            </Button>
            {exam.isDemo && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => void handleRetry()}
                disabled={retrying || pendingSubmit}
                className="flex-1"
              >
                {retrying ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RotateCcw />
                )}
                {pendingSubmit ? 'Menunggu sinkronisasi' : 'Ulangi simulasi'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <p className="mt-6 text-center text-[10px] leading-relaxed text-muted-foreground">
        Simpan bukti bahwa ujian sudah selesai jika diperlukan. Hubungi pengawas
        apabila ada kendala.
      </p>
    </div>
  )
}
