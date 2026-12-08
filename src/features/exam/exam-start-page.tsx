import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  CircleAlert,
  Clock3,
  Copy,
  FileText,
  Headphones,
  KeyRound,
  Loader2,
  LockKeyhole,
  Maximize2,
  MonitorCheck,
  Save,
  ShieldAlert,
  ShieldCheck,
  Timer,
  UserRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { DeviceCheckButton } from '@/features/preflight/device-check-dialog'
import { useCountdown } from '@/hooks/use-countdown'
import { usePageTitle } from '@/hooks/use-page-title'
import { primeAlarm } from '@/lib/alarm'
import { apiErrorMessage, isApiError } from '@/lib/api'
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenErrorMessage,
  isFullscreenSupported,
} from '@/lib/fullscreen'
import { formatClock, formatDuration } from '@/lib/utils'
import { summarizeAttempt, useExamStore } from '@/store/exam-store'
import type { ExamDetail } from '@/types'

const startSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, 'Token ujian wajib diisi.')
    .max(32, 'Token terlalu panjang.'),
  agree: z.boolean().refine((value) => value, {
    message: 'Kamu harus menyetujui aturan sebelum memulai.',
  }),
})

type StartValues = z.infer<typeof startSchema>

const rules = [
  {
    icon: Maximize2,
    title: 'Layar penuh wajib aktif',
    description:
      'Soal baru muncul setelah layar penuh aktif. Jika keluar, soal diburamkan dan pelanggaran dicatat.',
  },
  {
    icon: ShieldAlert,
    title: 'Jangan meninggalkan halaman',
    description:
      'Berpindah tab, minimize, atau kehilangan fokus jendela dihitung sebagai pelanggaran.',
  },
  {
    icon: LockKeyhole,
    title: 'Maksimal 3 pelanggaran',
    description:
      'Ujian otomatis terkunci. Hanya pengawas yang dapat membuka kembali.',
  },
  {
    icon: Copy,
    title: 'Soal tidak dapat disalin',
    description:
      'Klik kanan, copy, paste, cetak, dan pintasan alat pengembang dinonaktifkan.',
  },
]

type LoadState = 'loading' | 'ready' | 'missing' | 'error'

export function ExamStartPage() {
  const { examId } = useParams<{ examId: string }>()
  const navigate = useNavigate()
  const loadExamDetail = useExamStore((state) => state.loadExamDetail)
  const startAttempt = useExamStore((state) => state.startAttempt)

  const [exam, setExam] = useState<ExamDetail | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [loadError, setLoadError] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)
  const [isStarting, setIsStarting] = useState(false)

  usePageTitle(exam ? `Persiapan ${exam.subject}` : 'Persiapan ujian')

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<StartValues>({
    resolver: zodResolver(startSchema),
    defaultValues: { token: '', agree: false },
  })

  useEffect(() => {
    if (!examId) {
      setLoadState('missing')
      return
    }

    let cancelled = false
    setLoadState('loading')
    setLoadError('')

    loadExamDetail(examId)
      .then((detail) => {
        if (cancelled) return
        setExam(detail)
        setLoadState('ready')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (isApiError(error) && error.status === 404) {
          setLoadState('missing')
          return
        }
        setLoadError(apiErrorMessage(error))
        setLoadState('error')
      })

    return () => {
      cancelled = true
    }
  }, [examId, loadExamDetail, reloadNonce])

  const attempt = exam?.attempt ?? null
  const remaining = useCountdown(attempt?.deadline ?? 0)

  if (loadState === 'loading') {
    return (
      <div
        className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-col items-center justify-center gap-3 px-4 text-center"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">
          Memuat detail ujian dari server…
        </p>
      </div>
    )
  }

  if (loadState === 'missing' || !exam) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <FileText className="size-6" />
        </span>
        <h1 className="mt-5 text-xl font-bold">Ujian tidak ditemukan</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tautan ujian mungkin salah, sudah ditutup, atau bukan untuk kelasmu.
        </p>
        <Button asChild className="mt-6">
          <Link to="/ujian">
            <ChevronLeft />
            Kembali ke daftar ujian
          </Link>
        </Button>
      </div>
    )
  }

  if (loadState === 'error') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <CircleAlert className="size-6" />
        </span>
        <h1 className="mt-5 text-xl font-bold">Tidak dapat memuat ujian</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {loadError}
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

  if (attempt?.status === 'submitted') {
    return <Navigate to={`/ujian/${exam.id}/selesai`} replace />
  }

  const copyToken = async () => {
    if (!exam.token) return
    try {
      await navigator.clipboard.writeText(exam.token)
      toast.success('Token simulasi disalin.')
    } catch {
      toast.error('Tidak dapat menyalin otomatis. Salin token secara manual.')
    }
  }

  const onSubmit = async (values: StartValues) => {
    clearErrors()

    if (!isFullscreenSupported()) {
      setError('root', {
        message:
          'Browser ini tidak mendukung mode layar penuh. Gunakan Chrome atau Edge versi terbaru.',
      })
      return
    }

    setIsStarting(true)
    // Panggil dari gestur pengguna agar browser mengizinkan audio alarm.
    void primeAlarm()

    try {
      await enterFullscreen()
    } catch (error) {
      setError('root', { message: fullscreenErrorMessage(error) })
      setIsStarting(false)
      return
    }

    try {
      await startAttempt(exam.id, values.token)
      navigate(`/ujian/${exam.id}/kerjakan`, { replace: true })
    } catch (error) {
      await exitFullscreen()

      if (isApiError(error) && error.code === 'already_submitted') {
        navigate(`/ujian/${exam.id}/selesai`, { replace: true })
        return
      }

      if (isApiError(error) && error.code === 'invalid_token') {
        setError('token', {
          message: 'Token tidak sesuai. Periksa kembali token dari pengawas.',
        })
      } else {
        setError('root', { message: apiErrorMessage(error) })
      }
      setIsStarting(false)
    }
  }

  if (attempt && (attempt.status === 'active' || attempt.status === 'locked')) {
    const isLocked = attempt.status === 'locked'
    const summary = summarizeAttempt(attempt)
    const progress = Math.round((summary.answered / Math.max(1, summary.total)) * 100)

    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          to="/ujian"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="size-3.5" />
          Ruang ujian
        </Link>

        <Card className="mt-5 animate-fade-up overflow-hidden">
          <div
            className={
              isLocked
                ? 'border-b border-destructive/15 bg-destructive/[0.05] p-5 sm:p-6'
                : 'border-b border-primary/10 bg-primary/[0.04] p-5 sm:p-6'
            }
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span
                  className={
                    isLocked
                      ? 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive'
                      : 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary'
                  }
                >
                  {isLocked ? (
                    <LockKeyhole className="size-5" />
                  ) : (
                    <Timer className="size-5" />
                  )}
                </span>
                <div>
                  <Badge variant={isLocked ? 'danger' : 'warning'}>
                    {isLocked ? 'Ujian terkunci' : 'Ujian sedang berlangsung'}
                  </Badge>
                  <h1 className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">
                    {exam.title}
                  </h1>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {exam.subject} · {exam.className}
                  </p>
                </div>
              </div>
              {!isLocked && (
                <div className="rounded-xl border border-border bg-card px-4 py-3 text-center sm:text-right">
                  <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Sisa waktu
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {formatClock(remaining)}
                  </p>
                </div>
              )}
            </div>
          </div>

          <CardContent className="p-5 sm:p-6">
            {isLocked ? (
              <>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Ujian ini terkunci karena melewati batas{' '}
                  <strong className="text-foreground">
                    {summary.countedViolations} pelanggaran
                  </strong>
                  . Panggil pengawas untuk membuka kunci. Hitungan pelanggaran
                  tetap tercatat pada laporan.
                </p>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <Button asChild>
                    <Link to={`/ujian/${exam.id}/kerjakan`}>
                      Buka halaman ujian
                      <ArrowRight />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/ujian">Kembali ke daftar ujian</Link>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">Progres jawaban</span>
                  <span className="text-muted-foreground">
                    {summary.answered} dari {summary.total} soal
                  </span>
                </div>
                <Progress value={progress} className="mt-2.5 h-2" />
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  Waktu terus berjalan selama ujian dimulai. Saat melanjutkan,
                  kamu akan diminta mengaktifkan layar penuh kembali.
                </p>
                <Button asChild className="mt-5 w-full sm:w-auto">
                  <Link to={`/ujian/${exam.id}/kerjakan`}>
                    Lanjutkan ujian
                    <ArrowRight />
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        to="/ujian"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-3.5" />
        Ruang ujian
      </Link>

      <div className="mt-4 max-w-2xl animate-fade-up">
        <p className="text-[10px] font-bold tracking-[0.16em] text-primary uppercase">
          Persiapan ujian
        </p>
        <h1 className="mt-2 text-balance text-2xl leading-tight font-bold tracking-[-0.03em] sm:text-[2rem]">
          Baca aturan sebelum memulai
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Luangkan satu menit untuk memastikan perangkatmu siap. Setelah dimulai,
          waktu ujian langsung berjalan.
        </p>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card className="animate-fade-up overflow-hidden">
            <div className="border-b border-border/70 bg-muted/25 p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="font-mono">
                  {exam.subjectCode}
                </Badge>
                <Badge variant="outline">{exam.className}</Badge>
                {exam.isDemo && <Badge variant="gold">Uji coba</Badge>}
              </div>
              <h2 className="mt-3 text-xl font-bold tracking-tight">
                {exam.title} — {exam.subject}
              </h2>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                {exam.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-px bg-border/70 sm:grid-cols-4">
              {[
                {
                  icon: UserRound,
                  label: 'Guru pengampu',
                  value: exam.teacher,
                },
                {
                  icon: CalendarDays,
                  label: 'Jadwal',
                  value: exam.scheduleLabel,
                },
                {
                  icon: Clock3,
                  label: 'Durasi',
                  value: formatDuration(exam.durationMinutes),
                },
                {
                  icon: FileText,
                  label: 'Jumlah soal',
                  value: `${exam.totalQuestions} soal · ${exam.totalPoints} poin`,
                },
              ].map((item) => (
                <div key={item.label} className="bg-card p-4">
                  <item.icon className="size-4 text-primary/70" />
                  <p className="mt-2 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug font-semibold">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="animate-fade-up" style={{ animationDelay: '80ms' }}>
            <CardContent className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h2 className="text-sm font-bold">Aturan selama ujian</h2>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {rules.map((rule) => (
                  <div key={rule.title} className="flex items-start gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.07] text-primary">
                      <rule.icon className="size-3.5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold">{rule.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {rule.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-warning/20 bg-warning/[0.05] p-3.5 text-[11px] leading-relaxed text-warning">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  Alarm akan berbunyi setiap ada pelanggaran. Ini adalah bukti
                  pendukung pengawasan, bukan satu-satunya penilaian.
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="animate-fade-up" style={{ animationDelay: '140ms' }}>
            <CardContent className="p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <MonitorCheck className="size-4 text-primary" />
                Pemeriksaan perangkat
              </h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {[
                  {
                    icon: Maximize2,
                    title: 'Layar penuh',
                    description: 'Diaktifkan saat mulai',
                  },
                  {
                    icon: Headphones,
                    title: 'Suara aktif',
                    description: 'Untuk alarm peringatan',
                  },
                  {
                    icon: Save,
                    title: 'Simpan otomatis',
                    description: 'Setiap perubahan jawaban',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-border/80 bg-muted/25 p-3"
                  >
                    <item.icon className="size-4 text-primary" />
                    <p className="mt-2 text-xs font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
                Gunakan Chrome/Edge terbaru di laptop lab. Pastikan volume
                perangkat tidak dalam mode senyap.
              </p>
            </CardContent>
          </Card>
        </div>

        <aside className="self-start lg:sticky lg:top-24">
          <Card className="animate-fade-up border-primary/20 shadow-sm">
            <CardContent className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <KeyRound className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold">Mulai ujian</h2>
                  <p className="text-[10px] text-muted-foreground">
                    Masukkan token dari pengawas
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleSubmit(onSubmit)}
                className="mt-5 space-y-4"
                noValidate
              >
                <div className="space-y-2">
                  <Label htmlFor="token">Token ujian</Label>
                  <Controller
                    control={control}
                    name="token"
                    render={({ field }) => (
                      <Input
                        id="token"
                        value={field.value}
                        onChange={(event) =>
                          field.onChange(event.target.value.toUpperCase())
                        }
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                        placeholder="Contoh: MTK2026"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        className="h-12 font-mono text-base font-bold tracking-[0.12em]"
                        aria-invalid={Boolean(errors.token)}
                      />
                    )}
                  />
                  {errors.token && (
                    <p className="text-[11px] font-medium text-destructive">
                      {errors.token.message}
                    </p>
                  )}
                </div>

                {exam.token && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gold/30 bg-gold/[0.06] px-3 py-2.5">
                    <div>
                      <p className="text-[9px] font-bold tracking-wide text-gold uppercase">
                        Token simulasi
                      </p>
                      <p className="font-mono text-xs font-bold">{exam.token}</p>
                      <p className="mt-0.5 text-[9px] text-muted-foreground">
                        Hanya ujian demo yang menampilkan token di halaman ini.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void copyToken()}
                      aria-label="Salin token simulasi"
                      className="shrink-0 text-gold hover:bg-gold/10 hover:text-gold"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                )}

                <Controller
                  control={control}
                  name="agree"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          id="agree"
                          checked={field.value}
                          onCheckedChange={(checked) =>
                            field.onChange(checked === true)
                          }
                          className="mt-0.5"
                          aria-invalid={Boolean(errors.agree)}
                        />
                        <Label
                          htmlFor="agree"
                          className="text-[11px] leading-relaxed font-medium text-muted-foreground"
                        >
                          Saya sudah membaca aturan dan akan mengerjakan ujian
                          secara jujur dan mandiri.
                        </Label>
                      </div>
                      {errors.agree && (
                        <p className="pl-7 text-[11px] font-medium text-destructive">
                          {errors.agree.message}
                        </p>
                      )}
                    </div>
                  )}
                />

                {errors.root?.message && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/[0.06] p-3 text-[11px] leading-relaxed font-medium text-destructive"
                  >
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    {errors.root.message}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isStarting}
                >
                  {isStarting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Menyiapkan layar penuh...
                    </>
                  ) : (
                    <>
                      Mulai ujian
                      <ArrowRight />
                    </>
                  )}
                </Button>

                <div className="flex items-start gap-2 text-[10px] leading-relaxed text-muted-foreground">
                  <LockKeyhole className="mt-0.5 size-3 shrink-0" />
                  Timer dimulai setelah layar penuh aktif. Token diverifikasi
                  server sebelum soal dikirim.
                </div>
              </form>

              <div className="mt-4 border-t border-border/70 pt-4">
                <DeviceCheckButton className="w-full" />
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}
