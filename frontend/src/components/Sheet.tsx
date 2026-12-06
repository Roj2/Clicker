import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, type ReactNode } from 'react'
import { onBack } from '../lib/back'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
}

export function Sheet({ open, onOpenChange, title, description, children }: Props) {
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    return onBack(() => {
      onOpenChange(false)
      return true
    })
  }, [open, onOpenChange])

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Dialog.Content
          // Radix only returns focus to its own Trigger, and these sheets are opened from state.
          onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null }}
          onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus({ preventScroll: true }) }}
          className="sheet-content fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[var(--radius-xl)] bg-bg px-5 pt-3 pb-[max(var(--safe-bottom),1.5rem)] shadow-[var(--sheet-shadow)] outline-none"
        >
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-separator" aria-hidden />
          <Dialog.Title className="text-center text-[20px] font-semibold">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mx-auto mt-1.5 max-w-xs text-center text-[15px] text-muted">{description}</Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">{title}</Dialog.Description>
          )}
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
