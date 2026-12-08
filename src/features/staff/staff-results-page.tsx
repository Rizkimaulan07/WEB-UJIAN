import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Flag,
  GraduationCap,
  Loader2,
  Search,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { apiErrorMessage, apiGet } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'
import type { StaffResult } from '@/types'

export function StaffResultsPage() {
  usePageTitle('Rekap Hasil Ujian')
  const [results, setResults] = useState<StaffResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [examFilter, setExamFilter] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const data = await apiGet<{ results: StaffResult[] }>('/api/staff/results')
        if (!cancelled) setResults(data.results)
      } catch (loadError) {
        if (!cancelled) setError(apiErrorMessage(loadError))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const exams = Array.from(
    new Map(results.map((result) => [result.examId, result])).values(),
  )
  const filtered = results.filter((result) => {
    if (examFilter && result.examId !== examFilter) return false
    if (query) {
      const haystack =
        `${result.studentName} ${result.studentUsername} ${result.studentClass} ${result.examTitle} ${result.examSubject}`.toLowerCase()
      if (!haystack.includes(query.toLowerCase())) return false
    }
    return true
  })
  const pendingEssay = results.filter((result) => !result.graded).length
  const gradedScores = results
    .filter((result) => result.graded && result.score !== undefined)
    .map((result) => (result.score ?? 0) / Math.max(1, result.maxScore ?? 0))
  const averagePercent =
    gradedScores.length > 0
      ? Math.round(
          (gradedScores.reduce((total, value) => total + value, 0) /
            gradedScores.length) *
            100,
        )
      : null

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Badge variant="secondary" className="gap-1.5">
            <FileSpreadsheet className="size-3" />
            Rekap nilai
          </Badge>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.03em] sm:text-[2rem]">
            Hasil ujian
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Nilai pilihan ganda dihitung otomatis oleh server. Soal esai ditandai
            menunggu penilaian guru.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/guru">Kembali ke monitoring</Link>
          </Button>
          <Button asChild>
            <a href="/api/staff/results.csv" download>
              <Download />
              Unduh CSV
            </a>
          </Button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.06] p-3 text-xs leading-relaxed text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Card className="gap-0 py-0">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                Sesi selesai
              </p>
              <p className="text-xl font-bold tabular-nums">{results.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-0">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-9 items-center justify-center rounded-xl bg-warning/10 text-warning">
              <ShieldAlert className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                Menunggu esai
              </p>
              <p className="text-xl font-bold tabular-nums">{pendingEssay}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-0">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-9 items-center justify-center rounded-xl bg-success/10 text-success">
              <CheckCircle2 className="size-4" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                Rata-rata nilai PG
              </p>
              <p className="text-xl font-bold tabular-nums">
                {averagePercent === null ? '—' : `${averagePercent}%`}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5 gap-0 py-0">
        <CardHeader className="border-b border-border/70 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-sm">
              Daftar hasil
              <span className="ml-2 text-[11px] font-normal text-muted-foreground">
                ({filtered.length})
              </span>
            </CardTitle>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari nama, NIS, ujian…"
                  className="h-9 w-full pl-9 text-xs sm:w-56"
                  aria-label="Cari hasil"
                />
              </div>
              <select
                value={examFilter}
                onChange={(event) => setExamFilter(event.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Filter ujian"
              >
                <option value="">Semua ujian</option>
                {exams.map((result) => (
                  <option key={result.examId} value={result.examId}>
                    {result.examTitle} — {result.examSubject}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat hasil…
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
              <GraduationCap className="size-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-semibold">Belum ada hasil</p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                Hasil muncul setelah siswa mengumpulkan jawaban. Sesi yang masih
                berjalan dapat dipantau di halaman monitoring.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/30 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2.5">Siswa</th>
                    <th className="px-4 py-2.5">Ujian</th>
                    <th className="px-4 py-2.5">Nilai</th>
                    <th className="px-4 py-2.5">Penilaian</th>
                    <th className="px-4 py-2.5">Pelanggaran</th>
                    <th className="px-4 py-2.5">Dikumpulkan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((result) => (
                    <tr
                      key={result.key}
                      className="border-b border-border/60 text-xs last:border-0 hover:bg-muted/20"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{result.studentName}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {result.studentUsername} · {result.studentClass}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{result.examTitle}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {result.examSubject}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-sm font-bold tabular-nums">
                          {result.score ?? 0}
                          <span className="text-[10px] font-normal text-muted-foreground">
                            {' '}
                            / {result.maxScore}
                          </span>
                        </p>
                        {result.autoSubmitted && (
                          <Badge variant="warning" className="mt-1 text-[9px]">
                            Otomatis
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {result.graded ? (
                          <Badge variant="success">
                            <CheckCircle2 />
                            Lengkap
                          </Badge>
                        ) : (
                          <Badge variant="warning">Esai belum dinilai</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {result.violationCount > 0 ? (
                          <Badge variant="warning" className="gap-1">
                            <Flag className="size-3" />
                            {result.violationCount}
                          </Badge>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">
                            Bersih
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[10px] text-muted-foreground">
                        {result.submittedAt
                          ? formatDateTime(result.submittedAt)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
        CSV memakai pemisah koma dan disertai BOM UTF-8 agar aman dibuka di
        Microsoft Excel. Nilai esai perlu ditinjau guru sebelum diumumkan.
      </p>
    </div>
  )
}
