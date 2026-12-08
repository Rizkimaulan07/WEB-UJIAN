import { ChevronDown, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/store/auth-store'
import { cn, initials } from '@/lib/utils'

const roleLabel = {
  siswa: 'Siswa',
  guru: 'Guru',
  admin: 'Administrator',
} as const

export function UserMenu() {
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const navigate = useNavigate()

  if (!user) return null

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
    toast.success('Kamu telah keluar dari ruang ujian.')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 gap-2.5 rounded-xl px-1.5 pr-2.5 hover:bg-accent"
          aria-label="Buka menu akun"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
            {initials(user.name)}
          </span>
          <span className="hidden max-w-36 flex-col items-start gap-0.5 sm:flex">
            <span className="max-w-36 truncate text-[13px] leading-none font-semibold">
              {user.name}
            </span>
            <span className="text-[10px] leading-none font-medium text-muted-foreground">
              {user.className ?? roleLabel[user.role]}
            </span>
          </span>
          <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <span className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-foreground">
              {user.name}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {user.role === 'siswa'
                ? `NIS ${user.nis ?? user.username}`
                : `@${user.username}`}
              {user.className ? ` · ${user.className}` : ''}
            </span>
            <span className="text-[10px] font-medium tracking-wide text-primary uppercase">
              {roleLabel[user.role]}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => void handleLogout()}
          className={cn(
            'text-destructive focus:bg-destructive/10 focus:text-destructive',
            '[&_svg]:text-destructive',
          )}
        >
          <LogOut />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
