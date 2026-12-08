import { Flag, Send } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import type { Attempt, AttemptSummary } from '@/types'
import { cn } from '@/lib/utils'

interface QuestionNavigatorProps {
  attempt: Attempt
  summary: AttemptSummary
  onSelect: (index: number) => void
  onOpenSubmit: () => void
  gridClassName?: string
  showHeader?: boolean
}

export function QuestionNavigator({
  attempt,
  summary,
  onSelect,
  onOpenSubmit,
  gridClassName,
  showHeader = true,
}: QuestionNavigatorProps) {
  return (
    <div>
      {showHeader && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold tracking-tight">Nomor soal</h2>
          <span className="text-[10px] font-medium text-muted-foreground">
            {summary.answered}/{summary.total} terjawab
          </span>
        </div>
      )}

      <div
        className={cn(
          'mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6',
          gridClassName,
        )}
      >
        {attempt.questionIds.map((questionId, index) => {
          const answered = Boolean(attempt.answers[questionId]?.trim())
          const flagged = attempt.flagged.includes(questionId)
          const current = attempt.currentIndex === index

          return (
            <button
              key={questionId}
              type="button"
              onClick={() => onSelect(index)}
              aria-current={current ? 'true' : undefined}
              aria-label={`Soal ${index + 1}${answered ? ', sudah dijawab' : ', belum dijawab'}${flagged ? ', ragu-ragu' : ''}`}
              className={cn(
                'relative flex h-10 items-center justify-center rounded-lg border text-[11px] font-bold tabular-nums transition-[background-color,border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none',
                answered
                  ? 'border-primary/25 bg-primary/10 text-primary hover:bg-primary/15'
                  : 'border-border bg-muted/25 text-muted-foreground hover:border-primary/25 hover:bg-muted/50',
                flagged &&
                  'border-warning/40 bg-warning/10 text-warning hover:bg-warning/15',
                current &&
                  'border-primary ring-2 ring-primary ring-offset-2 ring-offset-card',
              )}
            >
              {index + 1}
              {answered && flagged && (
                <span className="absolute right-1 bottom-1 size-1.5 rounded-full bg-success" />
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
        <LegendItem className="bg-primary/15 border-primary/30" label="Terjawab" />
        <LegendItem
          className="bg-warning/15 border-warning/40"
          label="Ragu-ragu"
          icon={<Flag className="size-2.5 text-warning" />}
        />
        <LegendItem className="bg-muted/40 border-border" label="Belum dijawab" />
        <LegendItem
          className="bg-transparent border-primary ring-1 ring-primary/50"
          label="Soal aktif"
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-2 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Flag className="size-3 text-warning" />
          {summary.flagged} ragu-ragu
        </span>
        <span>{summary.blank} belum dijawab</span>
      </div>

      <Button className="mt-3 w-full" onClick={onOpenSubmit}>
        <Send />
        Kumpulkan jawaban
      </Button>
    </div>
  )
}

function LegendItem({
  className,
  label,
  icon,
}: {
  className: string
  label: string
  icon?: ReactNode
}) {
  return (
    <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
      <span
        className={cn(
          'flex size-3.5 items-center justify-center rounded border',
          className,
        )}
      >
        {icon}
      </span>
      {label}
    </span>
  )
}
