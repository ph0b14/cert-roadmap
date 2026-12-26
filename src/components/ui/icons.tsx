/** The kit's symbols. Outline for controls, filled for a phone's tab bar. */
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>
const line = (d: string, w = 2, box = 24) =>
  function Icon(p: P) {
    return (
      <svg viewBox={`0 0 ${box} ${box}`} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
        <path d={d} />
      </svg>
    )
  }

export const Chev = line('M2.5 4.5L6 8l3.5-3.5', 2, 12)
export const ChevRight = line('M4.5 2.5L8 6l-3.5 3.5', 2, 12)
/** Up-and-down chevrons: the mark of a control that opens a list of choices. */
export const UpDown = line('M3.5 4.5L6 2l2.5 2.5M3.5 7.5L6 10l2.5-2.5', 1.8, 12)
export const Tick = line('M5 12.5l4.5 4.5L19 7.5', 3)
export const Cross = line('M6 6l12 12M18 6L6 18', 2.4)
export const Plus = line('M12 5v14M5 12h14', 2.4)
export const Minus = line('M5 12h14', 2.4)
export const Filter = line('M4 7h16M7 12h10M10 17h4', 2.2)
export const Sort = line('M7 4v16m0 0l-3.5-3.5M7 20l3.5-3.5M17 20V4m0 0l-3.500 3.500M17 4l3.500 3.500', 2)
export const Download = line('M12 4v11m0 0l-4.5-4.500M12 15l4.500-4.500M5 19.500h14', 2.2)
export const External = line('M14 5h5v5M19 5l-8 8M11 6H7a2 2 0 00-2 2v9a2 2 0 002 2h9a2 2 0 002-2v-4', 2)
export const ArrowLeft = line('M19 12H5m0 0l6-6m-6 6l6 6', 2.2)
export const Info = line('M12 11v5.500M12 7.600v.1M21 12a9 9 0 11-18 0 9 9 0 0118 0z', 2)
export const Person = line('M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8c0-3.300 3.100-5.500 7-5.500s7 2.200 7 5.500', 2)
