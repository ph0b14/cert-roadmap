/**
 * Behaviour that goes with the interface kit (styles/ui.css): sheets that move
 * like objects, the sliding lens of a segmented control, and confirmations
 * that live in the page. Plain DOM, so both Astro pages and React use it.
 */

export const phone = () => window.matchMedia('(max-width: 759px)').matches
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* -------------------------------------------------------------------------
 * A spring, so anything dragged can be let go at any speed, caught mid-flight
 * and thrown back without a seam. damping 1 = no overshoot.
 * ------------------------------------------------------------------------- */
export function spring(o: {
  from: number
  to: number
  velocity?: number
  damping?: number
  response?: number
  onUpdate: (v: number) => void
  onRest?: () => void
}) {
  let x = o.from
  let v = o.velocity ?? 0
  const zeta = o.damping ?? 1
  const resp = o.response ?? 0.35
  const k = ((2 * Math.PI) / resp) ** 2
  const c = (4 * Math.PI * zeta) / resp
  let raf = 0
  let last = performance.now()
  const step = (now: number) => {
    const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000))
    last = now
    const n = Math.ceil(dt / 0.004)
    const h = dt / n
    for (let i = 0; i < n; i++) {
      v += (-k * (x - o.to) - c * v) * h
      x += v * h
    }
    if (Math.abs(x - o.to) < 0.4 && Math.abs(v) < 4) {
      o.onUpdate(o.to)
      o.onRest?.()
      return
    }
    o.onUpdate(x)
    raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  return { stop: () => cancelAnimationFrame(raf) }
}
/** Where a flick would come to rest, the way scrolling decelerates. */
const project = (velocity: number, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate)
/** Past an edge, follow the finger less and less instead of stopping dead. */
const rubberband = (over: number, dim: number, k = 0.55) => (over * dim * k) / (dim + k * Math.abs(over))

export interface SheetApi {
  open: (trigger?: HTMLElement | null) => void
  close: (velocity?: number) => void
  el: HTMLDialogElement
}

/**
 * A <dialog> that is a sheet on a phone and a floating panel on a desktop.
 *
 * Phone: slides up from the bottom and leaves the same way. The header can be
 * dragged: the sheet tracks the finger 1:1, resists when pulled past its top,
 * and on release goes wherever the flick was heading. Any animation can be
 * grabbed mid-flight.
 * Desktop: grows out of the control that opened it, or docks to the side.
 *
 * `modal` decides whether the rest of the page is blocked while it is open. A
 * docked panel on a desktop is not: the page behind it stays usable.
 * `sheet` decides, on a phone, whether a panel opened from a control is a
 * sheet. A short menu is not: it hangs from its control as it does on a desktop.
 */
export function makeSheet(
  d: HTMLDialogElement,
  opts: { modal?: () => boolean; onClose?: () => void; sheet?: () => boolean } = {},
): SheetApi {
  let y = 0
  // On a phone a panel is a bottom sheet, unless the page says this one is short enough to hang from its control.
  let sheet = false
  let anim: { stop: () => void } | null = null
  let closing = 0
  let drag: { id: number; startY: number; base: number; hist: [number, number][] } | null = null
  const H = () => d.offsetHeight || 1
  const set = (v: number) => {
    y = v
    d.style.transform = `translate3d(0,${v.toFixed(1)}px,0)`
    d.style.setProperty('--p', (1 - Math.min(1, Math.max(0, v / H()))).toFixed(3))
  }
  const clear = () => {
    d.style.transform = ''
    d.style.removeProperty('--p')
  }
  const onKey = (e: KeyboardEvent) => {
    // A panel that does not block the page gets no Escape from the browser.
    if (e.key === 'Escape' && d.open && !d.matches(':modal')) close()
  }
  const finish = () => {
    closing = 0
    d.classList.remove('is-open')
    if (d.open) d.close()
    clear()
    y = 0
    document.removeEventListener('keydown', onKey)
    opts.onClose?.()
  }

  function anchor(trigger: HTMLElement) {
    const r = trigger.getBoundingClientRect()
    const w = Math.min(Number(d.dataset.width) || 440, window.innerWidth - 24)
    // Hang from the control's left edge, or from its right edge when that would run off the screen.
    const left = r.left + w > window.innerWidth - 12 ? Math.max(12, r.right - w) : Math.max(12, r.left)
    const top = Math.max(12, Math.min(r.bottom + 10, window.innerHeight - 360))
    d.classList.add('is-anchored')
    Object.assign(d.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${w}px`,
      maxHeight: `${window.innerHeight - top - 16}px`,
      transformOrigin: `${Math.min(w - 16, Math.max(16, r.left - left + r.width / 2))}px 0px`,
    })
  }

  function open(trigger?: HTMLElement | null) {
    anim?.stop()
    window.clearTimeout(closing)
    closing = 0
    sheet = phone() && (!trigger || (opts.sheet ? opts.sheet() : true))
    const hangs = !sheet && !!trigger && !d.classList.contains('ui-modal--side')
    if (!d.open) {
      d.classList.remove('is-anchored')
      for (const k of ['left', 'top', 'width', 'maxHeight', 'transformOrigin'] as const) d.style[k] = ''
      // A panel that hangs from its control is placed before it is shown, so it grows out of
      // the control and never travels in from where a sheet or a centred panel would start.
      if (hangs) {
        clear()
        anchor(trigger!)
      }
      if (opts.modal ? opts.modal() : true) d.showModal()
      else d.show()
      document.addEventListener('keydown', onKey)
    }
    if (sheet) {
      d.classList.add('is-open')
      if (reduced()) return set(0)
      const from = y > 0 ? y : H()
      set(from)
      anim = spring({ from, to: 0, response: 0.38, onUpdate: set })
    } else {
      clear()
      if (hangs) anchor(trigger!)
      requestAnimationFrame(() => d.classList.add('is-open'))
    }
  }
  function close(velocity = 0) {
    if (!d.open || closing) return
    anim?.stop()
    if (sheet && !reduced()) {
      closing = -1
      anim = spring({ from: y, to: H() + 24, velocity, response: 0.3, onUpdate: set, onRest: finish })
    } else {
      d.classList.remove('is-open')
      closing = window.setTimeout(finish, 200)
    }
  }

  d.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    if (t === d || t.closest?.('[data-close]')) close()
  })
  d.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })

  const zone = d.querySelector<HTMLElement>('.ui-modal__head')
  if (zone) {
    zone.addEventListener('pointerdown', (e) => {
      if (!sheet || (e.target as HTMLElement).closest?.('button, input, a')) return
      anim?.stop()
      closing = 0
      try {
        zone.setPointerCapture(e.pointerId)
      } catch {
        /* the pointer is already gone; tracking still works while it stays over the header */
      }
      drag = { id: e.pointerId, startY: e.clientY, base: y, hist: [[e.timeStamp, e.clientY]] }
    })
    zone.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return
      let v = drag.base + (e.clientY - drag.startY)
      if (v < 0) v = -Math.min(36, rubberband(-v, H()))
      set(v)
      drag.hist.push([e.timeStamp, e.clientY])
      if (drag.hist.length > 6) drag.hist.shift()
    })
    const end = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const h = drag.hist
      const [t0, y0] = h[0]
      const [t1, y1] = h[h.length - 1]
      const vel = t1 > t0 ? ((y1 - y0) / (t1 - t0)) * 1000 : 0
      drag = null
      if (y + project(vel) > H() * 0.45) close(vel)
      else anim = spring({ from: y, to: 0, velocity: vel, damping: Math.abs(vel) > 300 ? 0.8 : 1, response: 0.3, onUpdate: set })
    }
    zone.addEventListener('pointerup', end)
    zone.addEventListener('pointercancel', end)
  }
  return { open, close, el: d }
}

/**
 * Slide the lens of a segmented control under its selected button.
 * Controls are often redrawn, so the last position is remembered by the
 * control's id: a new lens starts where the old one was and slides from there.
 */
const lensAt = new Map<string, { x: number; w: number }>()
export function placeLens(seg: HTMLElement | null) {
  if (!seg) return
  const on = seg.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"]')
  const lens = seg.querySelector<HTMLElement>('.ui-lens')
  if (!on || !lens) return
  const key = seg.id || seg.dataset.lens || ''
  const to = { x: on.offsetLeft, w: on.offsetWidth }
  const apply = (p: { x: number; w: number }) => {
    lens.style.width = `${p.w}px`
    lens.style.transform = `translateX(${p.x}px)`
  }
  const from = key ? lensAt.get(key) : undefined
  if (from && !lens.style.width) {
    lens.style.transition = 'none'
    apply(from)
    void lens.offsetWidth
    lens.style.transition = ''
  }
  apply(to)
  if (key) lensAt.set(key, to)
}

/**
 * Confirmation that lives in the interface, with an Undo, never an alert.
 * Shown in the browser's top layer where it can be, so it is not hidden behind
 * an open sheet: marking a cert from the detail sheet must still offer Undo.
 */
let toastTimer = 0
let toastGone = 0
export function toast(msg: string, undo?: () => void) {
  let el = document.getElementById('ui-toast')
  if (!el) {
    el = document.createElement('div')
    el.id = 'ui-toast'
    el.className = 'ui-toast'
    el.setAttribute('role', 'status')
    if ('popover' in el) el.setAttribute('popover', 'manual')
    document.body.appendChild(el)
  }
  const box = el
  const hide = () => {
    box.classList.remove('is-on')
    window.clearTimeout(toastGone)
    toastGone = window.setTimeout(() => {
      try {
        if (box.matches(':popover-open')) box.hidePopover()
      } catch {
        /* no popover support: the class alone hides it */
      }
    }, 260)
  }
  box.textContent = ''
  const text = document.createElement('span')
  text.textContent = msg
  box.appendChild(text)
  if (undo) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = 'Undo'
    b.addEventListener('click', () => {
      undo()
      hide()
    })
    box.appendChild(b)
  }
  window.clearTimeout(toastGone)
  try {
    if (box.matches(':popover-open')) box.hidePopover()
  } catch {
    /* no popover support */
  }
  // While a sheet blocks the page, everything outside it cannot be pressed. So the
  // message goes inside the open sheet, and the top layer still draws it over everything.
  const sheets = document.querySelectorAll('dialog:modal')
  const host = sheets.length ? sheets[sheets.length - 1] : document.body
  if (box.parentElement !== host) host.appendChild(box)
  try {
    box.showPopover()
  } catch {
    /* no popover support: it still shows, under any open sheet */
  }
  requestAnimationFrame(() => box.classList.add('is-on'))
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(hide, 4200)
}

/** Day, short month, year: 16 Dec 2026. */
export const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
