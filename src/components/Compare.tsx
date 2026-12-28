import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Cert } from '../schema'
import { FORMAT_LABEL, formatCost, formatHours, formatRenewal } from '../lib/format'
import { fmtDate } from '../lib/ui'
import { Cross } from './ui/icons'

interface DomainMeta {
  id: string
  label: string
}
interface Tier {
  id: string
  label: string
  min: number
  max: number
}

const MAX = 4

function tierOf(level: number, tiers: Tier[]) {
  return tiers.find((t) => level >= t.min && level <= t.max)?.label ?? '—'
}

/**
 * Side-by-side comparison of up to four certifications. The selection lives in
 * the URL (?c=id,id) so a comparison can be shared as a link.
 */
export default function Compare({
  certs,
  domains,
  tiers,
}: {
  certs: Cert[]
  domains: DomainMeta[]
  tiers: Tier[]
}) {
  const byId = useMemo(() => new Map(certs.map((c) => [c.id, c])), [certs])
  const [ids, setIds] = useState<string[]>([])
  const [query, setQuery] = useState('')

  useEffect(() => {
    const raw = new URLSearchParams(location.search).get('c') ?? ''
    setIds(
      raw
        .split(',')
        .filter((id) => byId.has(id))
        .slice(0, MAX),
    )
  }, [byId])

  useEffect(() => {
    const url = new URL(location.href)
    if (ids.length) url.searchParams.set('c', ids.join(','))
    else url.searchParams.delete('c')
    history.replaceState(null, '', url)
  }, [ids])

  const picked = ids.map((id) => byId.get(id)!).filter(Boolean)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return certs
      .filter(
        (c) =>
          !ids.includes(c.id) &&
          [c.name, c.fullName, c.vendor, c.courseCode ?? '', c.examCode ?? '']
            .join(' ')
            .toLowerCase()
            .includes(q),
      )
      .slice(0, 8)
  }, [query, certs, ids])

  const add = (id: string) => {
    setIds((cur) => (cur.length >= MAX || cur.includes(id) ? cur : [...cur, id]))
    setQuery('')
  }
  const remove = (id: string) => setIds((cur) => cur.filter((x) => x !== id))

  const domainLabel = (id: string) => domains.find((d) => d.id === id)?.label ?? id
  const name = (id: string) => byId.get(id)?.name ?? id

  const rows: { label: string; get: (c: Cert) => ReactNode; best?: 'min' | 'max'; num?: (c: Cert) => number | null }[] = [
    { label: 'Issuing body', get: (c) => c.vendor },
    { label: 'Main column', get: (c) => domainLabel(c.domain) },
    {
      label: 'Also shown in',
      get: (c) => (c.adjacentDomains.length ? c.adjacentDomains.map(domainLabel).join(', ') : '—'),
    },
    {
      label: 'Level',
      get: (c) => (
        <>
          <strong className="ui-num">{c.level}</strong> · {tierOf(c.level, tiers)}
        </>
      ),
    },
    {
      label: 'Cost',
      get: (c) => formatCost(c),
      num: (c) => (c.cost.currency === 'USD' ? c.cost.amount : null),
      best: 'min',
    },
    { label: 'Format', get: (c) => (c.examFormat ? FORMAT_LABEL[c.examFormat] : '—') },
    { label: 'Exam length', get: (c) => formatHours(c.examHours) },
    { label: 'Passing score', get: (c) => (c.passingScore !== null ? `${c.passingScore}%` : (c.passingNote ?? '—')) },
    { label: 'Course', get: (c) => c.courseCode ?? '—' },
    { label: 'Exam code', get: (c) => c.examCode ?? '—' },
    {
      label: 'Prerequisites',
      get: (c) => (c.prerequisites.length ? c.prerequisites.map(name).join(', ') : 'None'),
    },
    { label: 'Renewal', get: (c) => formatRenewal(c) },
    { label: 'ANSI/ISO 17024', get: (c) => (c.accreditation.ansiIso17024 ? 'Yes' : 'No') },
    {
      label: 'DoD 8140',
      get: (c) =>
        c.accreditation.dod8140.length ? (
          <ul className="rm-plain">
            {c.accreditation.dod8140.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
    {
      label: 'What the exam tests',
      get: (c) =>
        c.topics.length ? (
          <ul>
            {c.topics.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
    { label: 'Last verified', get: (c) => fmtDate(c.lastVerified) },
  ]

  return (
    <div>
      <div className="rm-toolbar rm-toolbar--page rm-toolbar--static ui-float">
        <div className="rm-toolbar__row">
          {picked.map((c) => (
            <span key={c.id} className="rm-chip">
              {c.name}
              <button type="button" aria-label={`Remove ${c.name}`} onClick={() => remove(c.id)}>
                <Cross />
              </button>
            </span>
          ))}
          {picked.length < MAX ? (
            <div className="rm-suggest">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches[0]) add(matches[0].id)
                  if (e.key === 'Escape') setQuery('')
                }}
                placeholder={picked.length ? 'Add another certification' : 'Search a certification to compare, such as OSCP, GCIH or CPTS'}
                aria-label="Add a certification to compare"
                autoComplete="off"
                className="ui-input ui-input--sm"
              />
              {matches.length ? (
                <ul className="rm-suggest__list">
                  {matches.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => add(c.id)} className="ui-item">
                        <span>
                          <b>{c.name}</b>
                          <span>{c.fullName}</span>
                        </span>
                        <small>
                          {c.vendor} · {c.level}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <span className="ui-quiet">Up to {MAX} at a time. Remove one to add another.</span>
          )}
        </div>
      </div>

      {picked.length === 0 ? (
        <p className="ui-note">
          Pick two to four certifications. The comparison is saved in the address bar, so you can
          share the link.
        </p>
      ) : (
        <div className="ui-card rm-comparecard" data-n={picked.length}>
          <table className="rm-cmp" style={{ ['--n' as string]: picked.length }}>
            <thead>
              <tr>
                <th />
                {picked.map((c) => (
                  <th key={c.id} scope="col">
                    <a href={`/cert/${c.id}/`}>{c.name}</a>
                    <small>{c.fullName}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                let bestId: string | null = null
                if (r.num && r.best && picked.length > 1) {
                  const vals = picked
                    .map((c) => ({ id: c.id, v: r.num!(c) }))
                    .filter((x): x is { id: string; v: number } => x.v !== null && x.v > 0)
                  if (vals.length > 1) {
                    vals.sort((a, b) => (r.best === 'min' ? a.v - b.v : b.v - a.v))
                    if (vals[0].v !== vals[1].v) bestId = vals[0].id
                  }
                }
                return (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    {picked.map((c) => (
                      <td key={c.id} data-best={bestId === c.id} title={bestId === c.id ? 'Lowest listed USD price' : undefined}>
                        {r.get(c)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
