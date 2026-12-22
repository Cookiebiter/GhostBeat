import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ArrowLeft, Check, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { keyName } from '../game/profile'

export type Panel = 'settings' | 'help' | 'menu' | 'history' | 'themes' | 'achievements' | 'mode' | 'difficulty'
export type OpenPanel = (panel: Panel | null) => void

export function Dialog({ title, children, close, back, wide = false, badge }: {
  title: string; children: ReactNode; close: () => void; back?: () => void; wide?: boolean; badge?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const d = ref.current!
    const last = document.activeElement
    d.showModal()
    d.scrollTop = 0
    return () => {
      d.close()
      if (last instanceof HTMLElement && last.isConnected) last.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} className={wide ? 'dialog wide' : 'dialog'} aria-labelledby={heading}
    onCancel={e => { e.preventDefault(); (back ?? close)() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
      <header className="flex items-center gap-3">
        {back && <button className="icon-btn" aria-label="Back" onClick={back}><ArrowLeft /></button>}
        <h2 id={heading} className="grow">{title}</h2>{badge}
        <button aria-label="Close" className="icon-btn" onClick={close}><X /></button>
      </header>
      <div className="dialog-body">{children}</div>
    </motion.div>
  </dialog>
}

export function Switch({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <button role="switch" className="switch" aria-label={label} aria-checked={value}
    onClick={() => onChange(!value)}><span>{value && <Check size={12} strokeWidth={4} />}</span></button>
}

export function Keycaps({ keys }: { keys: string[] }) {
  return <span className="inline-flex items-center gap-1.5">
    {keys.map(key => <kbd key={key}>{keyName(key)}</kbd>)}
  </span>
}
