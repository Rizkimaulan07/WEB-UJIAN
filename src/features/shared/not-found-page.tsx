import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { useAuthStore } from '@/store/auth-store'

export function NotFoundPage() {
  usePageTitle('Halaman tidak ditemukan')
  const user = useAuthStore((state) => state.user)

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 text-center">
      <div className="paper-grid absolute inset-0 opacity-40 dark:opacity-15" />
      <div className="relative">
        <Logo markSize={44} />
        <p className="mt-8 font-mono text-6xl font-extrabold tracking-tight text-primary/20">
          404
        </p>
        <h1 className="mt-2 text-xl font-bold tracking-tight">
          Halaman tidak ditemukan
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Tautan yang kamu buka mungkin salah, sudah dipindahkan, atau tidak
          tersedia lagi.
        </p>
        <Button asChild className="mt-6">
          <Link to={user ? '/ujian' : '/login'}>
            <ArrowLeft />
            {user ? 'Kembali ke ruang ujian' : 'Ke halaman masuk'}
          </Link>
        </Button>
      </div>
    </div>
  )
}
