import { Check, CheckCircle2, Info, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { QUESTION_TYPE_LABEL } from '@/lib/labels'
import { cn } from '@/lib/utils'
import type { Question } from '@/types'

interface QuestionCardProps {
  question: Question
  number: number
  total: number
  selectedOption?: string
  optionOrder?: string[]
  onSelectOption: (value: string) => void
  onCommitEssay: (value: string) => void
}

function EssayAnswer({
  questionId,
  initialValue,
  onCommit,
}: {
  questionId: string
  initialValue: string
  onCommit: (value: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  const [pending, setPending] = useState(false)
  const valueRef = useRef(initialValue)
  const dirtyRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const commitRef = useRef(onCommit)

  useEffect(() => {
    commitRef.current = onCommit
  }, [onCommit])

  const flush = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (!dirtyRef.current) return
    dirtyRef.current = false
    setPending(false)
    commitRef.current(valueRef.current)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (dirtyRef.current) commitRef.current(valueRef.current)
    }
  }, [])

  const handleChange = (next: string) => {
    setValue(next)
    valueRef.current = next
    dirtyRef.current = true
    setPending(true)

    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      dirtyRef.current = false
      setPending(false)
      commitRef.current(valueRef.current)
      timerRef.current = null
    }, 650)
  }

  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <Label
          htmlFor={`essay-${questionId}`}
          className="text-xs text-muted-foreground"
        >
          Jawabanmu
        </Label>
        <span className="font-mono text-[10px] text-muted-foreground">
          {value.length}/6000
        </span>
      </div>
      <textarea
        id={`essay-${questionId}`}
        value={value}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={flush}
        placeholder="Tulis jawabanmu di sini dengan jelas..."
        maxLength={6000}
        rows={7}
        className="min-h-40 w-full resize-y rounded-xl border border-input bg-card px-4 py-3 text-sm leading-relaxed shadow-xs transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/12"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] leading-relaxed text-muted-foreground">
          <Info className="size-3 shrink-0" />
          Jawaban esai akan dinilai oleh guru.
        </p>
        <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
          {pending ? (
            <>
              <Loader2 className="size-3 animate-spin" />
              Menyimpan...
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3 text-success" />
              Tersimpan otomatis
            </>
          )}
        </span>
      </div>
    </div>
  )
}

export function QuestionCard({
  question,
  number,
  total,
  selectedOption,
  optionOrder,
  onSelectOption,
  onCommitEssay,
}: QuestionCardProps) {
  const optionMap = new Map(
    (question.options ?? []).map((option) => [option.id, option]),
  )
  const options = (optionOrder ?? question.options?.map((option) => option.id) ?? [])
    .map((id) => optionMap.get(id))
    .filter((option) => option !== undefined)

  return (
    <Card className="animate-fade-in overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/25 px-5 py-3.5 sm:px-7">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Soal {number}
          </span>
          <span className="text-[10px] text-muted-foreground">dari {total}</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{QUESTION_TYPE_LABEL[question.type]}</Badge>
          <span className="text-[10px] font-semibold text-muted-foreground">
            {question.points} poin
          </span>
        </div>
      </div>

      <CardContent className="p-5 sm:p-7">
        <div className="space-y-3 text-[15px] leading-relaxed font-medium text-foreground sm:text-[16.5px]">
          {question.prompt.split('\n\n').map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
        </div>

        {question.imageUrl && (
          <div className="mt-5 overflow-hidden rounded-xl border border-border/80 bg-muted/20 p-3">
            <img
              src={question.imageUrl}
              alt={question.imageAlt ?? 'Ilustrasi soal'}
              className="mx-auto max-h-64 w-auto max-w-full object-contain"
            />
          </div>
        )}

        {question.type === 'essay' ? (
          <EssayAnswer
            key={question.id}
            questionId={question.id}
            initialValue={selectedOption ?? ''}
            onCommit={onCommitEssay}
          />
        ) : (
          <RadioGroup
            value={selectedOption ?? ''}
            onValueChange={onSelectOption}
            className={cn(
              'mt-5 gap-2.5',
              question.type === 'true_false' && 'sm:grid sm:grid-cols-2',
            )}
            aria-label="Pilih satu jawaban"
          >
            {options.map((option, index) => {
              const isSelected = selectedOption === option.id
              const letter = String.fromCharCode(65 + index)

              return (
                <label
                  key={option.id}
                  htmlFor={`option-${question.id}-${option.id}`}
                  className={cn(
                    'group flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-[border-color,background-color,box-shadow] duration-150',
                    'focus-within:ring-2 focus-within:ring-primary/25 focus-within:ring-offset-2 focus-within:ring-offset-card',
                    isSelected
                      ? 'border-primary bg-primary/[0.045] shadow-xs'
                      : 'border-border bg-card hover:border-primary/25 hover:bg-accent/35',
                  )}
                >
                  <RadioGroupItem
                    id={`option-${question.id}-${option.id}`}
                    value={option.id}
                    className="sr-only"
                  />
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition-colors',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-muted-foreground group-hover:border-primary/25 group-hover:text-primary',
                    )}
                  >
                    {letter}
                  </span>
                  <span className="flex-1 pt-0.5 text-[13px] leading-relaxed font-medium text-foreground sm:text-sm">
                    {option.text}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-all',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-transparent',
                    )}
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                </label>
              )
            })}
          </RadioGroup>
        )}
      </CardContent>
    </Card>
  )
}
