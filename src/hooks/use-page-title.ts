import { useEffect } from 'react'

const DEFAULT_TITLE = 'Sistem Ujian — SMK BPPI Baleendah'

export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} — SMK BPPI Baleendah` : DEFAULT_TITLE
    return () => {
      document.title = DEFAULT_TITLE
    }
  }, [title])
}
