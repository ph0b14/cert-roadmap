import { useRef, useState } from 'react'
import Sheet from './Sheet'
import { Chev, Tick, UpDown } from './icons'

export interface Option {
  value: string
  label: string
  /** Shown quietly at the end of the row: a range, a count. */
  hint?: string
  /** A heading drawn above this option, to group a long list. */
  group?: string
}

function Rows({
  label,
  options,
  value,
  onPick,
}: {
  label: string
  options: Option[]
  value: string
  onPick: (v: string) => void
}) {
  return (
    <div role="listbox" aria-label={label}>
      {options.map((o) => (
        <div key={o.value} role="presentation">
          {o.group ? <div className="ui-listhead">{o.group}</div> : null}
          <button type="button" role="option" aria-selected={o.value === value} className="ui-item" onClick={() => onPick(o.value)}>
            <Tick />
            <span>{o.label}</span>
            {o.hint ? <small>{o.hint}</small> : null}
          </button>
        </div>
      ))}
    </div>
  )
}

/**
 * Pick one of a list. The button names the current choice; the list is a menu
 * hanging from it on a desktop and a sheet on a phone, and closes on a choice.
 * `options[0]` is the neutral choice ("All domains"): while it is chosen the
 * button shows the field's name instead, and is not highlighted.
 */
export default function Choice({
  label,
  options,
  value,
  onChange,
  width = 300,
  lead,
}: {
  label: string
  options: Option[]
  value: string
  onChange: (v: string) => void
  width?: number
  /** A symbol at the start of the button. */
  lead?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const current = options.find((o) => o.value === value)
  const neutral = value === options[0]?.value

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`ui-popbtn${neutral ? '' : ' ui-popbtn--on'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={neutral || !current ? label : `${label}: ${current.label}`}
        onClick={() => setOpen(true)}
      >
        {lead}
        <span>{neutral ? label : (current?.label ?? label)}</span>
        <UpDown />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} kind="menu" anchor={btn} width={width}>
        <Rows
          label={label}
          options={options}
          value={value}
          onPick={(v) => {
            onChange(v)
            setOpen(false)
          }}
        />
      </Sheet>
    </>
  )
}

/** The same choice as a folding group, for a sheet that gathers several. */
export function ChoiceGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Option[]
  value: string
  onChange: (v: string) => void
}) {
  const current = options.find((o) => o.value === value)
  const neutral = value === options[0]?.value
  return (
    <details className="rm-fgroup">
      <summary>
        <span className="rm-fgroup__name">{label}</span>
        <span className="rm-fgroup__val" data-on={!neutral}>
          {current?.label ?? 'Custom'}
        </span>
        <Chev />
      </summary>
      <div className="rm-fgroup__body">
        <Rows label={label} options={options} value={value} onPick={onChange} />
      </div>
    </details>
  )
}
