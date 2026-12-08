import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Loader2,
  Send,
} from 'lucide-react'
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
import { summarizeAttempt } from '@/store/exam-store'
import type { Attempt, Exam } from '@/types'
import { cn } from '@/lib/utils'

interface SubmitDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  attempt: Attempt
  exam: Exam
  submitting: boolean
  onConfirm: () => void
}

export function SubmitDialog({
  open,
  onOpenChange,
  attempt,
  exam,
  submitting,
  onConfirm,
}: SubmitDialogProps) {
  const summary = summarizeAttempt(attempt)
  const blankNumbers = attempt.questionIds
    .map((questionId, index) => (attempt.answers[questionId]?.trim() ? null : index + 1))
    .filter((number): number is number => number !== null)
  const flaggedNumbers = attempt.questionIds
    .map((questionId, index) =>
      attempt.flagged.includes(questionId) ? index + 1 : null,
    )
    .filter((number): number is number => number !== null)
  const hasNotes = blankNumbers.length > 0 || flaggedNumbers.length > 0

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Send className="size-5" />
          </div>
          <AlertDialogTitle>Kumpulkan jawaban?</AlertDialogTitle>
          <AlertDialogDescription>
            Periksa ringkasan {exam.subject} sebelum mengumpulkan. Setelah
            dikumpulkan, jawaban tidak dapat diubah lagi.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-success/20 bg-success/[0.055] p-3 text-center">
            <p className="text-[10px] font-semibold tracking-wide text-success uppercase">
              Terjawab
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{summary.answered}</p>
          </div>
          <div className="rounded-xl border border-warning/25 bg-warning/[0.055] p-3 text-center">
            <p className="text-[10px] font-semibold tracking-wide text-warning uppercase">
              Ragu-ragu
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{summary.flagged}</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
            <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              Kosong
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{summary.blank}</p>
          </div>
        </div>

        {hasNotes ? (
          <div className="space-y-3 rounded-xl border border-warning/20 bg-warning/[0.045] p-3.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <p className="text-[11px] leading-relaxed font-medium text-warning">
                Masih ada soal yang perlu perhatian.
              </p>
            </div>
            {blankNumbers.length > 0 && (
              <NumberList label="Belum dijawab" numbers={blankNumbers} tone="muted" />
            )}
            {flaggedNumbers.length > 0 && (
              <NumberList label="Ditandai ragu-ragu" numbers={flaggedNumbers} tone="warning" />
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl border border-success/20 bg-success/[0.05] p-3.5 text-[11px] leading-relaxed font-medium text-success">
            <CheckCircle2 className="size-4 shrink-0" />
            Semua soal sudah terjawab. Kamu siap mengumpulkan.
          </div>
        )}

        <div className="flex items-start gap-2 text-[10px] leading-relaxed text-muted-foreground">
          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-muted">
            <Flag className="size-2.5" />
          </span>
          Pelanggaran yang tercatat: {summary.countedViolations}. Catatan ini
          tetap tersimpan untuk pengawas.
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Periksa lagi</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={submitting}
            className={cn(submitting && 'opacity-80')}
          >
            {submitting ? (
              <>
                <Loader2 className="animate-spin" />
                Mengumpulkan...
              </>
            ) : (
              <>
                Ya, kumpulkan
                <Send />
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function NumberList({
  label,
  numbers,
  tone,
}: {
  label: string
  numbers: number[]
  tone: 'muted' | 'warning'
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="w-28 shrink-0 text-[10px] font-semibold text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">
        {numbers.slice(0, 24).map((number) => (
          <span
            key={number}
            className={cn(
              'inline-flex size-5 items-center justify-center rounded-md border text-[9px] font-bold',
              tone === 'warning'
                ? 'border-warning/30 bg-warning/10 text-warning'
                : 'border-border bg-card text-muted-foreground',
            )}
          >
            {number}
          </span>
        ))}
        {numbers.length > 24 && (
          <span className="text-[9px] text-muted-foreground">
            +{numbers.length - 24} lagi
          </span>
        )}
      </div>
    </div>
  )
}
