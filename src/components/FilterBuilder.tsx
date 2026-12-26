import { useMemo, useRef, useState } from 'react'
import {
  OPS_FOR,
  OP_LABEL,
  newCondition,
  type Condition,
  type FieldDef,
  type FilterState,
  type Op,
} from '../lib/filterModel'
import Sheet from './ui/Sheet'
import { Chev, Cross, Plus, Tick, UpDown } from './ui/icons'

const match = (options: string[], q: string) => {
  const needle = q.trim().toLowerCase()
  return needle ? options.filter((o) => o.toLowerCase().includes(needle)) : options
}
const toggled = (selected: string[], o: string) =>
  selected.includes(o) ? selected.filter((s) => s !== o) : [...selected, o]

/** Checkable rows: a tick when chosen, the name, how many certs it matches. */
function OptionRows({
  label,
  options,
  counts,
  selected,
  onChange,
}: {
  label: string
  options: string[]
  counts?: Map<string, number>
  selected: string[]
  onChange: (v: string[]) => void
}) {
  return (
    <div role="listbox" aria-multiselectable="true" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="option"
          aria-selected={selected.includes(o)}
          className={`ui-item${counts && !counts.get(o) && !selected.includes(o) ? ' is-empty' : ''}`}
          onClick={() => onChange(toggled(selected, o))}
        >
          <Tick />
          <span>{o}</span>
          {counts ? <small>{counts.get(o) ?? 0}</small> : null}
        </button>
      ))}
      {!options.length ? <p className="ui-quiet rm-nomatch">No matches.</p> : null}
    </div>
  )
}

/**
 * A button that names a field and opens its values: a menu hanging from the
 * button on a desktop, a sheet on a phone. Long lists (34 issuing bodies) get
 * a search box, because they are unusable without one.
 */
function Picker({
  label,
  summary,
  options,
  counts,
  selected,
  onChange,
  wide,
}: {
  label: string
  /** What the button says. Defaults to the label and how many are chosen. */
  summary?: string
  options: string[]
  counts?: Map<string, number>
  selected: string[]
  onChange: (v: string[]) => void
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const btn = useRef<HTMLButtonElement>(null)
  const on = selected.length > 0

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`ui-popbtn${on ? ' ui-popbtn--on' : ''}${wide ? ' rm-wide' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span>{summary ?? label}</span>
        {on && !summary ? <small>{selected.length}</small> : null}
        <UpDown />
      </button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false)
          setQ('')
        }}
        title={label}
        kind="menu"
        anchor={btn}
        width={320}
        tall={options.length > 8}
        tools={
          options.length > 8 ? (
            <input
              className="ui-input ui-input--sm"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              autoComplete="off"
            />
          ) : undefined
        }
        foot={
          <>
            <button type="button" className="ui-link" onClick={() => onChange([])} disabled={!on} hidden={!on}>
              Clear
            </button>
            <button type="button" className="ui-pill ui-pill--sm" data-close>
              Done
            </button>
          </>
        }
      >
        <OptionRows label={label} options={match(options, q)} counts={counts} selected={selected} onChange={onChange} />
      </Sheet>
    </>
  )
}

/** Read and write the one `anyOf` condition a quick filter stands for. */
function useQuick(field: FieldDef, state: FilterState, onChange: (s: FilterState) => void) {
  const existing = state.conditions.find((c) => c.field === field.key && c.op === 'anyOf')
  const selected = existing?.values ?? []
  const apply = (values: string[]) => {
    if (!values.length) {
      onChange({ ...state, conditions: state.conditions.filter((c) => c !== existing) })
      return
    }
    if (existing) {
      onChange({
        ...state,
        conditions: state.conditions.map((c) => (c === existing ? { ...c, values } : c)),
      })
      return
    }
    const c = newCondition(field)
    onChange({ ...state, conditions: [...state.conditions, { ...c, op: 'anyOf', values }] })
  }
  return { selected, apply }
}

/**
 * One-click filter for a common field. It is not a parallel filtering system:
 * it reads and writes the same `anyOf` condition the builder would create, so
 * picking two vendors here shows up as a condition in the editor and in the
 * expression bar, and edits made there flow back to it.
 */
export function QuickFilter({
  field,
  state,
  counts,
  onChange,
}: {
  field: FieldDef
  state: FilterState
  /** How many currently-visible certs each option matches. */
  counts?: Map<string, number>
  onChange: (s: FilterState) => void
}) {
  const { selected, apply } = useQuick(field, state, onChange)
  return <Picker label={field.label} options={field.options ?? []} counts={counts} selected={selected} onChange={apply} />
}

/**
 * The same quick filter as a folding group, for the one Filters sheet a phone
 * gets in place of a row of buttons.
 */
export function QuickGroup({
  field,
  state,
  counts,
  onChange,
}: {
  field: FieldDef
  state: FilterState
  counts?: Map<string, number>
  onChange: (s: FilterState) => void
}) {
  const { selected, apply } = useQuick(field, state, onChange)
  const [q, setQ] = useState('')
  const options = field.options ?? []
  const summary = selected.length ? (selected.length <= 2 ? selected.join(', ') : `${selected.length} chosen`) : 'Any'

  return (
    <details className="rm-fgroup">
      <summary>
        <span className="rm-fgroup__name">{field.label}</span>
        <span className="rm-fgroup__val" data-on={selected.length > 0}>
          {summary}
        </span>
        <Chev />
      </summary>
      <div className="rm-fgroup__body">
        {options.length > 8 ? (
          <input
            className="ui-input ui-input--sm"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${field.label.toLowerCase()}`}
            aria-label={`Search ${field.label.toLowerCase()}`}
            autoComplete="off"
          />
        ) : null}
        <OptionRows label={field.label} options={match(options, q)} counts={counts} selected={selected} onChange={apply} />
      </div>
    </details>
  )
}

function ConditionRow({
  condition,
  fields,
  onChange,
  onRemove,
}: {
  condition: Condition
  fields: FieldDef[]
  onChange: (c: Condition) => void
  onRemove: () => void
}) {
  const field = fields.find((f) => f.key === condition.field) ?? fields[0]
  const ops = OPS_FOR[field.type]
  const needsValue = !['blank', 'notBlank', 'isTrue', 'isFalse'].includes(condition.op)
  const isMulti = condition.op === 'anyOf' || condition.op === 'noneOf'

  return (
    <div className="rm-cond">
      <select
        value={condition.field}
        onChange={(e) => {
          const next = fields.find((f) => f.key === e.target.value)!
          // Operators are type-specific, so switching field resets the operator
          // rather than leaving "is greater than" on a text field.
          onChange({ ...condition, field: next.key, op: OPS_FOR[next.type][0], value: '', values: [] })
        }}
        className="ui-field"
        aria-label="Field"
      >
        {fields.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>

      <select
        value={condition.op}
        onChange={(e) => onChange({ ...condition, op: e.target.value as Op })}
        className="ui-field"
        aria-label="Operator"
      >
        {ops.map((o) => (
          <option key={o} value={o}>
            {OP_LABEL[o]}
          </option>
        ))}
      </select>

      {needsValue && isMulti && field.options ? (
        <Picker
          label={field.label}
          summary={
            condition.values.length
              ? condition.values.length <= 2
                ? condition.values.join(', ')
                : `${condition.values.length} chosen`
              : 'Choose values'
          }
          options={field.options}
          selected={condition.values}
          onChange={(values) => onChange({ ...condition, values })}
          wide
        />
      ) : needsValue && field.type === 'enum' && field.options ? (
        <select
          value={condition.value}
          onChange={(e) => onChange({ ...condition, value: e.target.value })}
          className="ui-field"
          aria-label="Value"
        >
          <option value="">Choose</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : needsValue ? (
        <>
          <input
            type={field.type === 'number' ? 'number' : 'text'}
            value={condition.value}
            onChange={(e) => onChange({ ...condition, value: e.target.value })}
            placeholder="Value"
            aria-label="Value"
            className="ui-field rm-cond__val"
          />
          {condition.op === 'between' ? (
            <>
              <span className="ui-quiet">and</span>
              <input
                type="number"
                value={condition.value2}
                onChange={(e) => onChange({ ...condition, value2: e.target.value })}
                placeholder="Value"
                aria-label="Upper bound"
                className="ui-field rm-cond__val"
              />
            </>
          ) : null}
        </>
      ) : null}

      <button type="button" onClick={onRemove} aria-label="Remove condition" title="Remove condition" className="ui-iconbtn">
        <Cross />
      </button>
    </div>
  )
}

export default function FilterBuilder({
  state,
  fields,
  onChange,
}: {
  state: FilterState
  fields: FieldDef[]
  onChange: (s: FilterState) => void
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...state, ...patch })

  return (
    <div className="rm-builder">
      <label className="rm-builder__match">
        <span>Match</span>
        <select
          value={state.match}
          onChange={(e) => set({ match: e.target.value as 'all' | 'any' })}
          className="ui-field"
          aria-label="Match all or any condition"
        >
          <option value="all">all conditions (And)</option>
          <option value="any">any condition (Or)</option>
        </select>
      </label>

      {state.conditions.map((c) => (
        <ConditionRow
          key={c.id}
          condition={c}
          fields={fields}
          onChange={(next) => set({ conditions: state.conditions.map((x) => (x.id === c.id ? next : x)) })}
          onRemove={() => set({ conditions: state.conditions.filter((x) => x.id !== c.id) })}
        />
      ))}

      <div className="ui-flow">
        <button
          type="button"
          onClick={() => set({ conditions: [...state.conditions, newCondition(fields[0])] })}
          className="ui-tagbtn"
        >
          <Plus />
          Add condition
        </button>
        {state.conditions.length ? (
          <button type="button" onClick={() => set({ conditions: [] })} className="ui-link">
            Remove all
          </button>
        ) : null}
      </div>
    </div>
  )
}
