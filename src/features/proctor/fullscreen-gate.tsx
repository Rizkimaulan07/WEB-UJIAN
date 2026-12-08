import { CheckCircle2, Maximize2, MonitorUp, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatClock } from '@/lib/utils'

interface FullscreenGateProps {
  examTitle: string
  examSubject: string
  remaining: number
  busy: boolean
  error: string
  onEnter: () => void
}

export function FullscreenGate({
  examTitle,
  examSubject,
  remaining,
  busy,
  error,
  onEnter,
}: FullscreenGateProps) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div className="paper-grid absolute inset-0 opacity-50 dark:opacity-20" />
      <div className="absolute -top-32 left-1/2 size-[28rem] -translate-x-1/2 rounded-full bg-primary/[0.055] blur-3xl" />

      <header className="relative flex items-center justify-between p-5 sm:p-6">
        <Logo />
        <Badge variant="secondary" className="gap-1.5 py-1 text-[10px] tracking-wide uppercase">
          <ShieldCheck className="size-3" />
          Mode ujian
        </Badge>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 pb-16">
        <Card className="w-full max-w-lg animate-fade-up border-primary/15 p-6 shadow-xl sm:p-8">
          <div className="flex justify-center">
            <span className="relative flex size-20 items-center justify-center rounded-3xl bg-primary/10 text-primary">
              <span className="absolute inset-0 animate-soft-ping rounded-3xl bg-primary/10" />
              <MonitorUp className="relative size-9" strokeWidth={1.7} />
            </span>
          </div>

          <div className="mt-6 text-center">
            <p className="text-[10px] font-bold tracking-[0.16em] text-primary uppercase">
              {examSubject}
            </p>
            <h1 className="mt-1.5 text-balance text-2xl font-bold tracking-[-0.03em]">
              Aktifkan layar penuh untuk melanjutkan
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
              Soal hanya ditampilkan dalam mode layar penuh. Ini membantu menjaga
              fokus dan mencatat jika kamu meninggalkan halaman ujian.
            </p>
          </div>

          <div className="mt-5 rounded-xl border border-border/80 bg-muted/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{examTitle}</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  Waktu tetap berjalan selama layar ini tampil
                </p>
              </div>
              <p className="shrink-0 font-mono text-lg font-bold tabular-nums">
                {formatClock(remaining)}
              </p>
            </div>
          </div>

          <ul className="mt-5 space-y-2.5">
            {[
              'Klik tombol di bawah, lalu setujui permintaan layar penuh dari browser.',
              'Jangan tekan Esc, pindah tab, atau membuka jendela lain.',
              'Jika keluar layar penuh, kamu akan mendapat peringatan dan pelanggaran.',
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-[11px] leading-relaxed text-muted-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                {item}
              </li>
            ))}
          </ul>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-destructive/20 bg-destructive/[0.06] p-3 text-[11px] leading-relaxed font-medium text-destructive"
            >
              {error}
            </div>
          )}

          <Button
            size="lg"
            className="mt-5 w-full"
            onClick={onEnter}
            disabled={busy}
          >
            <Maximize2 />
            {busy ? 'Mengaktifkan layar penuh...' : 'Masuk layar penuh'}
          </Button>

          <div className="mt-4 text-center">
            <Link
              to="/ujian"
              className="text-[10px] font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              Kembali ke daftar ujian
            </Link>
          </div>
        </Card>
      </main>
    </div>
  )
}
