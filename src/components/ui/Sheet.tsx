import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { makeSheet, phone, type SheetApi } from '../../lib/ui'
import { Cross } from './icons'

/**
 * A sheet on a phone, a floating panel on a desktop (see lib/ui makeSheet).
 *
 *   kind="menu"  a list of choices: hangs from `anchor` on a desktop
 *   kind="side"  a panel docked to the right edge on a desktop; the page
 *                behind it stays usable
 *   default      a centred panel on a desktop
 *
 * The contents stay mounted until the sheet has finished leaving, so it never
 * empties on the way out.
 */
export default function Sheet({
  open,
  onClose,
  title,
  sub,
  tools,
  foot,
  children,
  kind,
  anchor,
  width,
  tall,
  label,
  bodyRole,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  sub?: ReactNode
  /** Fixed above the scrolling part: a search field. */
  tools?: ReactNode
  /** Fixed below the scrolling part: the sheet's buttons. */
  foot?: ReactNode
  children: ReactNode
  kind?: 'menu' | 'side'
  /** The control this opens from. A desktop menu grows out of it. */
  anchor?: RefObject<HTMLElement | null>
  width?: number
  /** Full height on a phone, so a text field clears the keyboard. */
  tall?: boolean
  label?: string
  bodyRole?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const api = useRef<SheetApi | null>(null)
  const [mounted, setMounted] = useState(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const side = useRef(kind === 'side')
  useEffect(() => {
    api.current = makeSheet(ref.current!, {
      // A docked panel leaves the page usable on a desktop; everything else blocks it.
      modal: () => !side.current || phone(),
      onClose: () => {
        setMounted(false)
        onCloseRef.current()
      },
    })
  }, [])

  useEffect(() => {
    if (open) setMounted(true)
    else api.current?.close()
  }, [open])

  // Open once the contents exist, so the sheet knows its own height before it moves.
  useLayoutEffect(() => {
    if (open && mounted && !ref.current!.open) api.current?.open(anchor?.current ?? null)
  }, [open, mounted, anchor])

  return (
    <dialog
      ref={ref}
      className={`ui-modal${kind === 'menu' ? ' ui-modal--menu' : ''}${kind === 'side' ? ' ui-modal--side' : ''}${tall ? ' ui-modal--tall' : ''}`}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      data-width={width}
    >
      <span className="ui-modal__grab" />
      <div className="ui-modal__head">
        <div>
          <h2>{title}</h2>
          {sub ? <p className="ui-quiet">{sub}</p> : null}
        </div>
        <button className="ui-x" type="button" data-close aria-label="Close">
          <Cross />
        </button>
      </div>
      {tools ? <div className="ui-modal__tools">{tools}</div> : null}
      <div className="ui-modal__body" role={bodyRole}>
        {mounted ? children : null}
      </div>
      {foot ? <div className="ui-modal__foot">{foot}</div> : null}
    </dialog>
  )
}

/** Is the screen a phone's? Re-renders when it changes (rotation, resize). */
export function usePhone() {
  const [is, setIs] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 759px)')
    const on = () => setIs(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return is
}

/**
 * Has a `position: sticky` bar reached its resting place? True while it is
 * held there, so the page behind it can be frosted only then.
 */
export function useStuck(ref: RefObject<HTMLElement | null>) {
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let io: IntersectionObserver | null = null
    const make = () => {
      io?.disconnect()
      const top = parseFloat(getComputedStyle(el).top) || 0
      // One pixel of the bar counts as outside the screen exactly when it is stuck.
      io = new IntersectionObserver(([e]) => setStuck(e.intersectionRatio < 1 && e.boundingClientRect.top <= top + 1), {
        rootMargin: `${-(top + 1)}px 0px 0px 0px`,
        threshold: [1],
      })
      io.observe(el)
    }
    make()
    const mq = window.matchMedia('(min-width: 1000px)')
    mq.addEventListener('change', make)
    return () => {
      io?.disconnect()
      mq.removeEventListener('change', make)
    }
  }, [ref])
  return stuck
}
