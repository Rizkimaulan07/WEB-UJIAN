import {
  Activity,
  BookOpenCheck,
  CheckCircle2,
  Database,
  FileKey2,
  GraduationCap,
  HardDrive,
  Loader2,
  LockKeyhole,
  Pencil,
  RefreshCw,
  RotateCcw,
  Server,
  Settings2,
  ShieldCheck,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/use-page-title'
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api'
import { cn, formatDateTime } from '@/lib/utils'
import type { AdminOverview, AdminUser, Exam, ExamStatus } from '@/types'

const roleVariant = {
  siswa: 'secondary',
  guru: 'warning',
  admin: 'default',
} as const

const statusVariant = {
  open: 'success',
  draft: 'secondary',
  closed: 'danger',
} as const

const statusLabel = {
  open: 'Dibuka',
  draft: 'Draf',
  closed: 'Ditutup',
} as const

function formatUptime(seconds: number) {
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days} hari ${hours} jam`
  if (hours > 0) return `${hours} jam ${minutes} menit`
  return `${minutes} menit`
}

export function AdminPage() {
  usePageTitle('Admin Sistem')
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Exam | null>(null)
  const [form, setForm] = useState({
    token: '',
    scheduleLabel: '',
    status: 'open' as ExamStatus,
  })
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetText, setResetText] = useState('')
  const [resetting, setResetting] = useState(false)

  const load = useCallback(async () => {
    try {
      const [overviewData, usersData, examsData] = await Promise.all([
        apiGet<AdminOverview>('/api/admin/overview'),
        apiGet<{ users: AdminUser[] }>('/api/admin/users'),
        apiGet<{ exams: Exam[] }>('/api/admin/exams'),
      ])
      setOverview(overviewData)
      setUsers(usersData.users)
      setExams(examsData.exams)
      setError('')
    } catch (loadError) {
      setError(apiErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openEdit = (exam: Exam) => {
    setEditing(exam)
    setForm({
      token: exam.token ?? '',
      scheduleLabel: exam.scheduleLabel,
      status: exam.status ?? 'open',
    })
  }

  const saveExam = async () => {
    if (!editing) return
    const token = form.token.trim().toUpperCase()
    if (!/^[A-Z0-9]{4,32}$/.test(token)) {
      toast.error('Token harus 4–32 karakter huruf atau angka.')
      return
    }
    if (!form.scheduleLabel.trim()) {
      toast.error('Label jadwal wajib diisi.')
      return
    }

    setSaving(true)
    try {
      await apiPatch(`/api/admin/exams/${encodeURIComponent(editing.id)}`, {
        token,
        scheduleLabel: form.scheduleLabel.trim(),
        status: form.status,
      })
      toast.success('Pengaturan ujian disimpan.', {
        description: `${editing.title} — ${editing.subject}`,
      })
      setEditing(null)
      await load()
    } catch (saveError) {
      toast.error(apiErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  const resetDemo = async () => {
    if (resetText !== 'RESET') return
    setResetting(true)
    try {
      const result = await apiPost<{
        deletedAttempts: number
        deletedViolations: number
      }>('/api/admin/reset-demo', { confirm: 'RESET' })
      toast.success('Data demo direset.', {
        description: `${result.deletedAttempts} sesi dan ${result.deletedViolations} pelanggaran dihapus.`,
      })
      setResetOpen(false)
      setResetText('')
      await load()
    } catch (resetError) {
      toast.error(apiErrorMessage(resetError))
    } finally {
      setResetting(false)
    }
  }

  const counts = overview?.counts

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-9">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Badge variant="secondary" className="gap-1.5">
            <Settings2 className="size-3" />
            Administrasi sistem
          </Badge>
          <h1 className="mt-2 text-2xl font-bold tracking-[-0.03em] sm:text-[2rem]">
            Panel admin
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Kelola akun, token ujian, status pelaksanaan, dan data demo. Tindakan
            admin tercatat pada audit log server.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
          Muat ulang
        </Button>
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

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            icon: Users,
            label: 'Siswa',
            value: counts?.students ?? 0,
            tone: 'bg-primary/10 text-primary',
          },
          {
            icon: Activity,
            label: 'Sesi aktif',
            value: counts?.active ?? 0,
            tone: 'bg-warning/10 text-warning',
          },
          {
            icon: LockKeyhole,
            label: 'Terkunci',
            value: counts?.locked ?? 0,
            tone: 'bg-destructive/10 text-destructive',
          },
          {
            icon: CheckCircle2,
            label: 'Selesai',
            value: counts?.submitted ?? 0,
            tone: 'bg-success/10 text-success',
          },
        ].map((item) => (
          <Card key={item.label} className="gap-0 py-0">
            <CardContent className="flex items-center gap-3 p-4">
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  item.tone,
                )}
              >
                <item.icon className="size-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {item.label}
                </p>
                <p className="text-xl font-bold tabular-nums">{item.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="gap-0 py-0 lg:col-span-2">
          <CardHeader className="border-b border-border/70 py-4">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Server className="size-4 text-primary" />
              Status server
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
            {[
              {
                icon: Database,
                label: 'Basis data',
                value: 'PostgreSQL · pg',
              },
              {
                icon: ShieldCheck,
                label: 'Versi aplikasi',
                value: overview?.server.version ?? '—',
              },
              {
                icon: HardDrive,
                label: 'Memori proses',
                value:
                  overview?.server.memoryMb !== undefined
                    ? `${overview.server.memoryMb} MB`
                    : '—',
              },
              {
                icon: Activity,
                label: 'Waktu aktif',
                value: overview
                  ? formatUptime(overview.server.uptimeSeconds)
                  : '—',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/20 p-3"
              >
                <item.icon className="mt-0.5 size-4 shrink-0 text-primary/70" />
                <div>
                  <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold">{item.value}</p>
                </div>
              </div>
            ))}
            <p className="text-[10px] leading-relaxed text-muted-foreground sm:col-span-2">
              Runtime {overview?.server.node ?? '—'} · jam server{' '}
              {overview ? formatDateTime(overview.serverTime) : '—'} · sesi
              autentikasi memakai cookie HttpOnly.
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 border-destructive/20 py-0">
          <CardHeader className="border-b border-destructive/15 py-4">
            <CardTitle className="flex items-center gap-2 text-sm text-destructive">
              <RotateCcw className="size-4" />
              Zona berbahaya
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Hapus seluruh sesi ujian, jawaban, nilai, dan catatan pelanggaran.
              Akun serta bank soal tetap tersimpan. Gunakan hanya sebelum ujian
              baru atau setelah demo.
            </p>
            <Button
              variant="destructive"
              className="mt-4 w-full"
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw />
              Reset data demo
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5 gap-0 py-0">
        <CardHeader className="border-b border-border/70 py-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <BookOpenCheck className="size-4 text-primary" />
            Pengaturan ujian
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat ujian…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border/70 bg-muted/30 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <th className="px-4 py-2.5">Ujian</th>
                    <th className="px-4 py-2.5">Token</th>
                    <th className="px-4 py-2.5">Jadwal</th>
                    <th className="px-4 py-2.5">Soal</th>
                    <th className="px-4 py-2.5">Sesi</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.map((exam) => (
                    <tr
                      key={exam.id}
                      className="border-b border-border/60 text-xs last:border-0 hover:bg-muted/20"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{exam.title}</p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {exam.subject} · {exam.className}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                          {exam.token ?? '—'}
                        </code>
                      </td>
                      <td className="max-w-48 px-4 py-3 text-[10px] text-muted-foreground">
                        {exam.scheduleLabel}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[11px]">
                          {exam.totalQuestions ?? 0} soal
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {exam.totalPoints ?? 0} poin
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[11px] tabular-nums">
                        {exam.attemptCount ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={statusVariant[exam.status ?? 'open']}
                        >
                          {statusLabel[exam.status ?? 'open']}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(exam)}
                        >
                          <Pencil />
                          Ubah
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-5 gap-0 py-0">
        <CardHeader className="border-b border-border/70 py-4">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Users className="size-4 text-primary" />
            Akun pengguna
            <span className="text-[11px] font-normal text-muted-foreground">
              ({users.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border/70 bg-muted/30 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <th className="px-4 py-2.5">Nama</th>
                  <th className="px-4 py-2.5">Username / NIS</th>
                  <th className="px-4 py-2.5">Kelas / Mapel</th>
                  <th className="px-4 py-2.5">Peran</th>
                  <th className="px-4 py-2.5">Sesi</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-border/60 text-xs last:border-0 hover:bg-muted/20"
                  >
                    <td className="px-4 py-3 font-semibold">{user.name}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {user.username}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-muted-foreground">
                      {user.className ?? user.major ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={roleVariant[user.role]}>
                        {user.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {user.attemptCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pengaturan ujian</DialogTitle>
            <DialogDescription>
              {editing
                ? `${editing.title} — ${editing.subject} (${editing.className})`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="exam-token">Token ujian</Label>
              <Input
                id="exam-token"
                value={form.token}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    token: event.target.value.toUpperCase(),
                  }))
                }
                className="font-mono font-bold tracking-wider"
                autoComplete="off"
                spellCheck={false}
              />
              <p className="text-[10px] text-muted-foreground">
                4–32 karakter huruf/angka. Bagikan hanya kepada pengawas saat
                ujian dimulai.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="exam-schedule">Label jadwal</Label>
              <Input
                id="exam-schedule"
                value={form.scheduleLabel}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    scheduleLabel: event.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="exam-status">Status pelaksanaan</Label>
              <select
                id="exam-status"
                value={form.status}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    status: event.target.value as ExamStatus,
                  }))
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <option value="open">Dibuka</option>
                <option value="draft">Draf</option>
                <option value="closed">Ditutup</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditing(null)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button onClick={() => void saveExam()} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              Simpan perubahan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus seluruh data ujian?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua sesi, jawaban, nilai, dan pelanggaran akan dihapus permanen.
              Akun dan bank soal tidak berubah. Ketik{' '}
              <strong className="text-foreground">RESET</strong> untuk
              mengonfirmasi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={resetText}
            onChange={(event) => setResetText(event.target.value)}
            placeholder="Ketik RESET"
            className="font-mono font-bold tracking-wider"
            aria-label="Konfirmasi reset"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetting}>Batal</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={resetText !== 'RESET' || resetting}
              onClick={() => void resetDemo()}
            >
              {resetting && <Loader2 className="size-4 animate-spin" />}
              Hapus data ujian
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <FileKey2 className="size-3" />
          Token asli tidak pernah dikirim ke siswa.
        </span>
        <span className="flex items-center gap-1.5">
          <GraduationCap className="size-3" />
          Kunci jawaban hanya tersedia untuk staf.
        </span>
      </div>
    </div>
  )
}
