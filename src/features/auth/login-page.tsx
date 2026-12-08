import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  IdCard,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Timer,
  WifiOff,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Logo } from '@/components/brand/logo'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePageTitle } from '@/hooks/use-page-title'
import { apiErrorMessage, apiGet } from '@/lib/api'
import { useAuthStore, roleHome } from '@/store/auth-store'
import type { Role } from '@/types'

const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'NIS atau nama pengguna minimal 3 karakter.')
    .max(40, 'NIS atau nama pengguna terlalu panjang.')
    .regex(
      /^[A-Za-z0-9._-]+$/,
      'Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.',
    ),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
})

type LoginValues = z.infer<typeof loginSchema>

interface DemoAccount {
  username: string
  name: string
  role: Role
  password: string
}

const roleLabel: Record<Role, string> = {
  siswa: 'Siswa',
  guru: 'Guru',
  admin: 'Admin',
}

const features = [
  {
    icon: ShieldCheck,
    title: 'Layar penuh, fokus penuh',
    description: 'Pindah tab dan keluar layar penuh tercatat otomatis.',
  },
  {
    icon: Timer,
    title: 'Waktu berjalan adil',
    description: 'Timer tetap akurat meski halaman dimuat ulang.',
  },
  {
    icon: WifiOff,
    title: 'Jawaban tidak hilang',
    description: 'Jawaban disimpan di perangkat saat koneksi terputus.',
  },
]

export function LoginPage() {
  usePageTitle('Masuk')
  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)
  const [showPassword, setShowPassword] = useState(false)
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([])

  useEffect(() => {
    let cancelled = false
    apiGet<{ accounts: DemoAccount[] }>('/api/demo-accounts')
      .then((data) => {
        if (!cancelled) setDemoAccounts(data.accounts)
      })
      .catch(() => {
        // Petunjuk demo tidak wajib; login tetap dapat digunakan.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  })

  const onSubmit = async (values: LoginValues) => {
    try {
      const user = await login(values.username, values.password)
      toast.success(`Selamat datang, ${user.name.split(' ')[0]}.`)
      navigate(roleHome(user.role), { replace: true })
    } catch (error) {
      setError('root', { message: apiErrorMessage(error) })
    }
  }

  const fillDemoAccount = (account: DemoAccount) => {
    clearErrors()
    setValue('username', account.username, { shouldValidate: true })
    setValue('password', account.password, { shouldValidate: true })
    toast.info(`Akun demo ${roleLabel[account.role].toLowerCase()} sudah diisi.`)
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.05fr_1fr]">
      {/* Panel identitas sekolah */}
      <section className="brand-surface relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="dotted-grid absolute inset-0 opacity-70" />
        <div className="absolute -top-24 -right-24 size-72 rounded-full border border-white/10" />
        <div className="absolute -right-8 top-32 size-44 rounded-full border border-white/10" />
        <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-sky-300/10 blur-3xl" />

        <div className="relative">
          <Logo variant="light" markSize={42} />
        </div>

        <div className="relative max-w-xl py-12">
          <Badge className="mb-6 border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] tracking-[0.16em] text-white/80 uppercase backdrop-blur-sm">
            <Sparkles className="size-3" />
            Tahun ajaran 2026/2027
          </Badge>
          <h1 className="text-balance text-4xl leading-[1.08] font-bold tracking-[-0.035em] text-white xl:text-[3.4rem]">
            Ujian yang tenang,
            <br />
            hasil yang{' '}
            <span className="text-brand-yellow">jujur.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
            Ruang ujian digital SMK BPPI Baleendah. Lebih tertib, lebih adil,
            dan hasilnya dapat dipercaya.
          </p>

          <div className="mt-10 space-y-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.055] p-4 backdrop-blur-sm"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-yellow">
                  <feature.icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white/95">
                    {feature.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/50">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-3 border-t border-white/10 pt-5">
          <span className="flex size-8 items-center justify-center rounded-full bg-white/10">
            <ShieldCheck className="size-4 text-brand-yellow" />
          </span>
          <p className="max-w-sm text-[11px] leading-relaxed text-white/45">
            Satu akun untuk satu sesi. Pastikan kamu masuk dengan akun sendiri
            dan tidak meninggalkan perangkat selama ujian.
          </p>
        </div>
      </section>

      {/* Panel masuk */}
      <section className="relative flex min-h-dvh flex-col">
        <div className="paper-grid absolute inset-0 opacity-40 dark:opacity-20" />

        <div className="relative flex items-center justify-between p-5 sm:p-6">
          <div className="lg:hidden">
            <Logo markSize={34} />
          </div>
          <span className="hidden lg:block" />
          <ThemeToggle />
        </div>

        <div className="relative flex flex-1 items-center justify-center px-5 pb-10 sm:px-8 sm:pb-14">
          <div className="w-full max-w-[430px] animate-fade-up">
            <Badge
              variant="secondary"
              className="mb-4 gap-1.5 px-2.5 py-1 text-[10px] tracking-[0.14em] uppercase"
            >
              <span className="size-1.5 rounded-full bg-primary" />
              Portal ujian BPPI
            </Badge>

            <h2 className="text-[1.85rem] leading-tight font-bold tracking-[-0.03em] text-foreground sm:text-[2.1rem]">
              Masuk ke ruang ujian
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Siswa memakai NIS, guru dan admin memakai nama pengguna. Kata sandi
              diberikan oleh pengawas atau administrator.
            </p>

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="mt-7 space-y-5"
              noValidate
            >
              <div className="space-y-2">
                <Label htmlFor="username">NIS / nama pengguna</Label>
                <div className="relative">
                  <IdCard className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Contoh: 2025001 atau dedi"
                    className="pl-10"
                    aria-invalid={Boolean(errors.username)}
                    autoFocus
                    {...register('username')}
                  />
                </div>
                {errors.username && (
                  <p className="text-xs font-medium text-destructive">
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="password">Kata sandi</Label>
                  <span className="text-[11px] text-muted-foreground">
                    Huruf besar & kecil dibedakan
                  </span>
                </div>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    className="pr-11 pl-10"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={
                      showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs font-medium text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>

              {errors.root?.message && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/[0.08] p-3 text-xs leading-relaxed font-medium text-destructive"
                >
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  {errors.root.message}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Memeriksa akun...' : 'Masuk ke ruang ujian'}
                {!isSubmitting && <ArrowRight className="size-4" />}
              </Button>
            </form>

            {demoAccounts.length > 0 && (
              <Card className="mt-6 gap-0 border-dashed bg-muted/35 p-4 shadow-none">
                <div className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Sparkles className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                      Akun demo
                    </p>
                    <div className="mt-2 grid gap-1.5">
                      {demoAccounts.map((account) => (
                        <button
                          key={account.username}
                          type="button"
                          onClick={() => fillDemoAccount(account)}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-left text-[11px] transition-colors hover:border-primary/30 hover:bg-primary/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          aria-label={`Isi akun demo ${roleLabel[account.role]} ${account.username}`}
                        >
                          <span className="min-w-0 truncate">
                            <span className="font-semibold">
                              {roleLabel[account.role]}
                            </span>
                            <span className="text-muted-foreground">
                              {' '}
                              · {account.username}
                            </span>
                          </span>
                          <code className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {account.password}
                          </code>
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                      Klik akun untuk mengisi otomatis. Hanya tampil saat mode demo
                      aktif.
                    </p>
                  </div>
                </div>
              </Card>
            )}

            <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground">
              Kesulitan masuk? Hubungi pengawas di ruang ujian.
              <br />
              <span className="opacity-70">
                Fase 2 · sesi aman dan waktu ujian dikendalikan server.
              </span>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
