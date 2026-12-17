import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Cert } from '../schema'
import { FORMAT_LABEL, formatCost, formatHours, formatRenewal } from '../lib/format'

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
          <strong className="tabular-nums">{c.level}</strong> · {tierOf(c.level, tiers)}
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
    { label: 'Passing score', get: (c) => (c.passingScore !== null ? `${c.passingScore}%` : '—') },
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
          <ul className="space-y-0.5 text-xs">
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
          <ul className="list-disc space-y-0.5 pl-4">
            {c.topics.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          '—'
        ),
    },
    { label: 'Last verified', get: (c) => c.lastVerified },
  ]

  return (
    <div>
      <div className="lg-toolbar relative mb-4 flex flex-wrap items-center gap-2">
        {picked.map((c) => (
          <span key={c.id} className="lg-btn inline-flex items-center gap-2 py-1.5 text-sm">
            {c.name}
            <button aria-label={`Remove ${c.name}`} onClick={() => remove(c.id)} className="text-[var(--color-ink-faint)]">
              ✕
            </button>
          </span>
        ))}
        {picked.length < MAX ? (
          <div className="relative min-w-[240px] flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches[0]) add(matches[0].id)
              }}
              placeholder={picked.length ? 'Add another cert…' : 'Search a cert to compare (e.g. OSCP, GCIH, CPTS)…'}
              aria-label="Add a certification to compare"
              className="w-full"
            />
            {matches.length ? (
              <ul className="lg-pop absolute left-0 right-0 top-full z-20 mt-1 max-h-80 overflow-y-auto">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => add(c.id)}
                      className="flex w-full justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-3)]"
                    >
                      <span>
                        <strong>{c.name}</strong>{' '}
                        <span className="text-[var(--color-ink-dim)]">{c.fullName}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--color-ink-faint)]">
                        {c.vendor} · {c.level}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-[var(--color-ink-faint)]">Up to {MAX} at a time.</span>
        )}
      </div>

      {picked.length === 0 ? (
        <p className="lg-note text-sm text-[var(--color-ink-dim)]">
          Pick two to four certifications. The comparison is saved in the address bar, so you can
          share the link.
        </p>
      ) : (
        <div className="lg-sheet overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--color-edge)]">
                <th className="w-40" />
                {picked.map((c) => (
                  <th key={c.id} scope="col" className="px-3 py-2 text-left align-bottom">
                    <a href={`/cert/${c.id}/`} className="text-base font-bold underline-offset-2 hover:underline">
                      {c.name}
                    </a>
                    <div className="text-xs font-normal text-[var(--color-ink-dim)]">{c.fullName}</div>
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
                  <tr key={r.label} className="border-b border-[var(--color-edge)] align-top">
                    <th scope="row" className="py-2.5 pr-3 text-left text-xs font-normal text-[var(--color-ink-faint)]">
                      {r.label}
                    </th>
                    {picked.map((c) => (
                      <td
                        key={c.id}
                        className="px-3 py-2.5"
                        style={bestId === c.id ? { fontWeight: 600 } : undefined}
                        title={bestId === c.id ? 'Lowest listed USD price' : undefined}
                      >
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
