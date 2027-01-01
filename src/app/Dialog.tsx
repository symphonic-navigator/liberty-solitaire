import { useEffect, useRef, type ReactNode } from 'react'

/** Inside, `data-focus` marks what has the focus first. */
export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean | 'very'; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`framed m-auto max-h-[92dvh] overflow-y-auto p-6 sm:p-8 ${wide === 'very' ? 'w-[min(94vw,28rem)] md:w-[min(94vw,54rem)]' : wide ? 'w-[min(94vw,36rem)]' : 'w-[min(92vw,28rem)]'}`}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <h2 className="mb-5 font-title text-3xl text-gold">{title}</h2>
      {children}
    </dialog>
  )
}
