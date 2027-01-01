import { useEffect, useRef, type ReactNode } from 'react'

export function Dialog({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`framed m-auto max-h-[92dvh] w-[min(92vw,26rem)] overflow-y-auto p-8 ${wide ? 'md:w-[min(92vw,54rem)]' : ''}`}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <h2 className="mb-5 font-title text-3xl text-gold">{title}</h2>
      {children}
    </dialog>
  )
}
