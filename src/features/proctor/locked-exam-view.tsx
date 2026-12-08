import { ArrowLeft, Clock3, LockKeyhole, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { SupervisorUnlockForm } from '@/features/proctor/supervisor-unlock-form'
import {
  summarizeAttempt,
} from '@/store/exam-store'
import type { Attempt, Exam } from '@/types'
import { formatClock, formatTime } from '@/lib/utils'

interface LockedExamViewProps {
  attempt: Attempt
  exam: Exam
  remaining: number
  onUnlock: (pin: string) => Promise<string | null>
}

export function LockedExamView({
  attempt,
  exam,
  remaining,
  onUnlock,
}: LockedExamViewProps) {
  const summary = summarizeAttempt(attempt)
  const recentViolations = attempt.violations.slice(-6).reverse()

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div className="paper-grid absolute inset-0 opacity-40 dark:opacity-15" />
      <div className="absolute -top-24 right-0 size-72 rounded-full bg-destructive/[0.06] blur-3xl" />

      <header className="relative flex items-center justify-between border-b border-border/70 bg-background/80 p-4 backdrop-blur-sm sm:p-5">
        <Logo />
        <Badge variant="danger" className="gap-1.5 py-1">
          <LockKeyhole className="size-3" />
          Sesi terkunci
        </Badge>
      </header>

      <main className="relative mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
        <Card className="animate-fade-up overflow-hidden border-destructive/20 shadow-lg">
          <div className="border-b border-destructive/15 bg-destructive/[0.05] p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                <LockKeyhole className="size-6" />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  Ujian terkunci
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {exam.title} · {exam.subject} · {exam.className}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Kamu telah mencapai batas{' '}
              <strong className="text-foreground">
                {summary.countedViolations} pelanggaran
              </strong>
              . Ujian tidak dapat dilanjutkan tanpa persetujuan pengawas.
              Tunjukkan layar ini kepada pengawas di ruang ujian.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-muted/25 p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <Clock3 className="size-3" />
                  Sisa waktu
                </p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                  {formatClock(remaining)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/25 p-3.5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <ShieldAlert className="size-3" />
                  Pelanggaran
                </p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-destructive">
                  {summary.countedViolations} / {attempt.maxViolations}
                </p>
              </div>
            </div>

            {recentViolations.length > 0 && (
              <div className="mt-5">
                <p className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                  Catatan pelanggaran
                </p>
                <ul className="mt-2 divide-y divide-border/70 overflow-hidden rounded-xl border border-border">
                  {recentViolations.map((violation) => (
                    <li
                      key={violation.id}
                      className="flex items-start justify-between gap-3 bg-card px-3.5 py-2.5"
                    >
                      <span className="text-[11px] leading-relaxed text-muted-foreground">
                        {violation.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {formatTime(violation.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 border-t border-border pt-5">
              <SupervisorUnlockForm onUnlock={onUnlock} tone="light" />
            </div>

            <div className="mt-4 rounded-xl border border-warning/20 bg-warning/[0.05] p-3 text-[10px] leading-relaxed text-warning">
              Ujian akan otomatis dikumpulkan saat waktu habis. Panggil pengawas
              sekarang agar sisa waktumu tidak terbuang.
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <Link
                to="/ujian"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                Daftar ujian
              </Link>
              <p className="text-[10px] text-muted-foreground">
                Tetap di halaman ini sampai pengawas datang.
              </p>
            </div>
          </div>
        </Card>
      </main>
    </div>
  )
}
