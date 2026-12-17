import { useEffect, useMemo, useState } from 'react'
import type { Cert } from '../schema'
import { formatCost, formatHours } from '../lib/format'

interface DomainMeta {
  id: string
  label: string
  band: string
  bandLabel: string
}
interface Tier {
  id: string
  label: string
  min: number
  max: number
}

type SortKey = 'name' | 'vendor' | 'domain' | 'level' | 'price' | 'hours' | 'format' | 'verified'

const OWNED_KEY = 'phk-owned-certs'

/**
 * Every certification as one sortable, filterable table: the chart is the
 * overview, this is for answering "which practical web exams cost under $500".
 * Filter state is mirrored into the URL so a view can be shared.
 */
export default function CertTable({
  certs,
  domains,
  tiers,
}: {
  certs: Cert[]
  domains: DomainMeta[]
  tiers: Tier[]
}) {
  const [q, setQ] = useState('')
  const [domain, setDomain] = useState('')
  const [tier, setTier] = useState('')
  const [format, setFormat] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [showRetired, setShowRetired] = useState(false)
  const [hideOwned, setHideOwned] = useState(false)
  const [dodOnly, setDodOnly] = useState(false)
  const [owned, setOwned] = useState<Set<string>>(new Set())
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'level', dir: -1 })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const p = new URLSearchParams(location.search)
    setQ(p.get('q') ?? '')
    setDomain(p.get('domain') ?? '')
    setTier(p.get('tier') ?? '')
    setFormat(p.get('format') ?? '')
    setMaxPrice(p.get('max') ?? '')
    setShowRetired(p.get('retired') === '1')
    setDodOnly(p.get('dod') === '1')
    const s = p.get('sort')
    if (s) {
      const [key, dir] = s.split(':')
      setSort({ key: key as SortKey, dir: dir === 'asc' ? 1 : -1 })
    }
    try {
      setOwned(new Set(JSON.parse(localStorage.getItem(OWNED_KEY) ?? '[]')))
    } catch {
      /* nothing selected yet */
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (domain) p.set('domain', domain)
    if (tier) p.set('tier', tier)
    if (format) p.set('format', format)
    if (maxPrice) p.set('max', maxPrice)
    if (showRetired) p.set('retired', '1')
    if (dodOnly) p.set('dod', '1')
    if (!(sort.key === 'level' && sort.dir === -1)) p.set('sort', `${sort.key}:${sort.dir === 1 ? 'asc' : 'desc'}`)
    const qs = p.toString()
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname)
  }, [ready, q, domain, tier, format, maxPrice, showRetired, dodOnly, sort])

  const domainLabel = useMemo(() => new Map(domains.map((d) => [d.id, d.label])), [domains])
  const tierOf = (level: number) => tiers.find((t) => level >= t.min && level <= t.max)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const max = maxPrice ? Number(maxPrice) : null
    const t = tiers.find((x) => x.id === tier)
    const out = certs.filter((c) => {
      if (!showRetired && c.status !== 'active') return false
      if (hideOwned && owned.has(c.id)) return false
      if (dodOnly && !c.accreditation.dod8140.length) return false
      if (domain && c.domain !== domain && (c.span === 'full' || !c.adjacentDomains.includes(domain))) return false
      if (t && (c.level < t.min || c.level > t.max)) return false
      if (format && c.examFormat !== format) return false
      if (max !== null && (c.cost.amount === null || c.cost.amount > max)) return false
      if (needle) {
        const hay = [c.name, c.fullName, c.vendor, c.courseCode ?? '', c.examCode ?? '', ...c.topics, ...c.accreditation.dod8140]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
    const val = (c: Cert): string | number | null => {
      switch (sort.key) {
        case 'name': return c.name.toLowerCase()
        case 'vendor': return c.vendor.toLowerCase()
        case 'domain': return domainLabel.get(c.domain) ?? c.domain
        case 'level': return c.level
        case 'price': return c.cost.amount
        case 'hours': return c.examHours
        case 'format': return c.examFormat
        case 'verified': return c.lastVerified
      }
    }
    // Nulls always sink, whichever way the column is sorted.
    return out.sort((a, b) => {
      const x = val(a)
      const y = val(b)
      if (x === null && y === null) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || b.level - a.level
    })
  }, [certs, q, domain, tier, format, maxPrice, showRetired, hideOwned, dodOnly, owned, sort, tiers, domainLabel])

  const header = (key: SortKey, label: string, cls = '') => {
    const active = sort.key === key
    return (
      <th scope="col" className={`px-2 py-2 text-left font-semibold ${cls}`} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button
          className="inline-flex items-center gap-1 hover:text-[var(--color-ink)]"
          onClick={() =>
            setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : key === 'level' || key === 'verified' ? -1 : 1 }))
          }
        >
          {label}
          <span aria-hidden className="text-[10px] text-[var(--color-ink-faint)]">
            {active ? (sort.dir === 1 ? '▲' : '▼') : '↕'}
          </span>
        </button>
      </th>
    )
  }

  const downloadCsv = () => {
    const cols: [string, (c: Cert) => unknown][] = [
      ['id', (c) => c.id], ['name', (c) => c.name], ['fullName', (c) => c.fullName], ['vendor', (c) => c.vendor],
      ['domain', (c) => domainLabel.get(c.domain)], ['level', (c) => c.level], ['tier', (c) => tierOf(c.level)?.label],
      ['examFormat', (c) => c.examFormat], ['examHours', (c) => c.examHours], ['passingScore', (c) => c.passingScore],
      ['price', (c) => c.cost.amount], ['currency', (c) => c.cost.currency], ['status', (c) => c.status],
      ['topics', (c) => c.topics.join('; ')], ['dod8140', (c) => c.accreditation.dod8140.join('; ')], ['url', (c) => c.vendorUrl], ['lastVerified', (c) => c.lastVerified],
    ]
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const csv = [cols.map(([h]) => h).join(','), ...rows.map((c) => cols.map(([, f]) => esc(f(c))).join(','))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'security-certifications.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const reset = () => {
    setQ(''); setDomain(''); setTier(''); setFormat(''); setMaxPrice(''); setShowRetired(false); setHideOwned(false); setDodOnly(false)
  }

  return (
    <div>
      <div className="lg-toolbar mb-3 flex flex-wrap items-center gap-2 text-sm">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search names, vendors, codes, exam topics…"
          aria-label="Search certifications"
          className="min-w-[220px] flex-1"
        />
        <select value={domain} onChange={(e) => setDomain(e.target.value)} aria-label="Domain">
          <option value="">All domains</option>
          {domains.map((d) => (
            <option key={d.id} value={d.id}>{d.bandLabel}: {d.label}</option>
          ))}
        </select>
        <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Tier">
          <option value="">All tiers</option>
          {tiers.map((t) => (
            <option key={t.id} value={t.id}>{t.label} ({t.min}–{t.max})</option>
          ))}
        </select>
        <select value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Exam format">
          <option value="">Any format</option>
          <option value="practical">Practical</option>
          <option value="hybrid">Hybrid</option>
          <option value="multiple-choice">Multiple choice</option>
          <option value="portfolio">Portfolio</option>
        </select>
        <input
          type="number"
          min={0}
          step={50}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Max price"
          aria-label="Maximum price"
          className="w-28"
        />
        <label className="inline-flex items-center gap-1.5 text-xs" title="Only certs in the DoD 8140 qualification matrix">
          <input type="checkbox" checked={dodOnly} onChange={(e) => setDodOnly(e.target.checked)} /> DoD 8140
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} /> Retired
        </label>
        {owned.size ? (
          <label className="inline-flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={hideOwned} onChange={(e) => setHideOwned(e.target.checked)} /> Hide ones I hold
          </label>
        ) : null}
        <button onClick={reset} className="lg-btn px-2.5 py-1 text-xs">Reset</button>
        <button onClick={downloadCsv} className="lg-btn px-2.5 py-1 text-xs">Download CSV</button>
      </div>

      <p className="mb-2 text-xs text-[var(--color-ink-faint)]" aria-live="polite">
        {rows.length} {rows.length === 1 ? 'certification' : 'certifications'}
        {maxPrice ? ' · max price compares the listed amount in its own currency' : ''}
      </p>

      <div className="lg-sheet overflow-x-auto p-0">
        <table className="w-full min-w-[760px] border-collapse text-[13px]">
          <thead className="text-xs text-[var(--color-ink-dim)]">
            <tr className="border-b border-[var(--color-edge)]">
              {header('level', 'Level', 'w-20')}
              {header('name', 'Cert')}
              {header('vendor', 'Body')}
              {header('domain', 'Domain')}
              {header('format', 'Format')}
              {header('hours', 'Length')}
              {header('price', 'Price')}
              {header('verified', 'Verified')}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-[var(--color-edge)] align-top hover:bg-[var(--color-surface-3)]">
                <td className="px-2 py-2 tabular-nums">
                  <strong>{c.level}</strong>
                  <div className="text-[11px] text-[var(--color-ink-faint)]">{tierOf(c.level)?.label}</div>
                </td>
                <td className="px-2 py-2">
                  <a href={`/cert/${c.id}/`} className="font-semibold underline-offset-2 hover:underline">
                    {c.name}
                  </a>
                  {owned.has(c.id) ? <span className="ml-1.5 text-[11px] text-[var(--color-ink-faint)]">✓ held</span> : null}
                  {c.status !== 'active' ? <span className="ml-1.5 text-[11px] uppercase text-[var(--color-ink-faint)]">{c.status}</span> : null}
                  <div className="text-[11.5px] text-[var(--color-ink-dim)]">{c.fullName}</div>
                </td>
                <td className="px-2 py-2">{c.vendor}</td>
                <td className="px-2 py-2">
                  {domainLabel.get(c.domain)}
                  {c.adjacentDomains.length && c.span !== 'full' ? (
                    <div className="text-[11px] text-[var(--color-ink-faint)]">
                      also {c.adjacentDomains.map((d) => domainLabel.get(d)).join(', ')}
                    </div>
                  ) : null}
                </td>
                <td className="px-2 py-2">{c.examFormat ?? '—'}</td>
                <td className="px-2 py-2 whitespace-nowrap">{formatHours(c.examHours)}</td>
                <td className="px-2 py-2 whitespace-nowrap">{formatCost(c)}</td>
                <td className="px-2 py-2 whitespace-nowrap text-[var(--color-ink-faint)]">{c.lastVerified}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
