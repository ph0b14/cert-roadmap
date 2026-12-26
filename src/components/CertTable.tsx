import { useEffect, useMemo, useRef, useState } from 'react'
import type { Cert } from '../schema'
import { formatCost, formatHours } from '../lib/format'
import { fmtDate } from '../lib/ui'
import Sheet, { usePhone, useStuck } from './ui/Sheet'
import Choice, { ChoiceGroup, type Option } from './ui/Choice'
import { Chev, Download, Filter, Sort, UpDown } from './ui/icons'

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
      <th scope="col" className={cls} aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          className="rm-th"
          data-on={active}
          onClick={() =>
            setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : key === 'level' || key === 'verified' ? -1 : 1 }))
          }
        >
          {label}
          {active ? <Chev style={{ transform: sort.dir === 1 ? 'rotate(180deg)' : undefined }} /> : <UpDown />}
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

  const isPhone = usePhone()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreBtn = useRef<HTMLButtonElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const stuck = useStuck(barRef)

  const domainOptions: Option[] = [
    { value: '', label: 'All domains' },
    ...domains.map((d, i) => ({
      value: d.id,
      label: d.label,
      group: i === 0 || domains[i - 1].band !== d.band ? d.bandLabel : undefined,
    })),
  ]
  const tierOptions: Option[] = [
    { value: '', label: 'All tiers' },
    ...[...tiers].sort((a, b) => b.max - a.max).map((t) => ({ value: t.id, label: t.label, hint: `${t.min} to ${t.max}` })),
  ]
  const formatOptions: Option[] = [
    { value: '', label: 'Any format' },
    { value: 'practical', label: 'Practical' },
    { value: 'hybrid', label: 'Hybrid' },
    { value: 'multiple-choice', label: 'Multiple choice' },
    { value: 'portfolio', label: 'Portfolio' },
  ]
  /** One list in place of the column headings a phone has no room for. */
  const sortOptions: Option[] = [
    { value: 'level:desc', label: 'Level, highest first' },
    { value: 'level:asc', label: 'Level, lowest first' },
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'vendor:asc', label: 'Issuing body, A to Z' },
    { value: 'domain:asc', label: 'Domain, A to Z' },
    { value: 'price:asc', label: 'Price, lowest first' },
    { value: 'price:desc', label: 'Price, highest first' },
    { value: 'hours:asc', label: 'Exam length, shortest first' },
    { value: 'verified:desc', label: 'Verified, newest first' },
  ]
  const sortValue = `${sort.key}:${sort.dir === 1 ? 'asc' : 'desc'}`
  const setSortValue = (v: string) => {
    const [key, dir] = v.split(':')
    setSort({ key: key as SortKey, dir: dir === 'asc' ? 1 : -1 })
  }

  const moreOn = Number(dodOnly) + Number(showRetired) + Number(hideOwned)
  const filterCount = Number(Boolean(domain)) + Number(Boolean(tier)) + Number(Boolean(format)) + Number(Boolean(maxPrice)) + moreOn
  const anyOn = Boolean(q) || filterCount > 0

  const price = (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      step={50}
      value={maxPrice}
      onChange={(e) => setMaxPrice(e.target.value)}
      placeholder="Max price"
      aria-label="Maximum price"
      className="ui-field rm-price"
    />
  )
  const switches = (
    <>
      <label className="ui-setting">
        <span>
          DoD 8140 only
          <small>Certifications in the DoD 8140 qualification matrix</small>
        </span>
        <input type="checkbox" className="ui-switch" checked={dodOnly} onChange={(e) => setDodOnly(e.target.checked)} />
      </label>
      <label className="ui-setting">
        <span>
          Show retired
          <small>Certifications no longer offered</small>
        </span>
        <input type="checkbox" className="ui-switch" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} />
      </label>
      {owned.size ? (
        <label className="ui-setting">
          <span>
            Hide ones I hold
            <small>The {owned.size} you marked on the roadmap</small>
          </span>
          <input type="checkbox" className="ui-switch" checked={hideOwned} onChange={(e) => setHideOwned(e.target.checked)} />
        </label>
      ) : null}
    </>
  )

  return (
    <div className={`rm-tablewrap${stuck ? ' is-stuck' : ''}`}>
      {/* Frosts the page behind the bar once it has stuck. Takes no room of its own. */}
      <div className="rm-edge rm-edge--page" aria-hidden="true" />
      <div ref={barRef} className="rm-toolbar rm-toolbar--page ui-float">
        <div className="rm-toolbar__row">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isPhone ? 'Search certifications' : 'Search names, issuing bodies, codes, exam topics'}
            aria-label="Search certifications"
            autoComplete="off"
            className="ui-input ui-input--sm rm-search"
          />
          <div className="rm-filters">
            {/* Between a phone and a desktop the rows are stacked, so sorting needs a button of its own. */}
            <span className="rm-sortbtn">
              <Choice label="Sort" options={sortOptions} value={sortOptions.some((o) => o.value === sortValue) ? sortValue : ''} onChange={setSortValue} width={300} lead={<Sort />} />
            </span>
            <Choice label="Domain" options={domainOptions} value={domain} onChange={setDomain} width={320} />
            <Choice label="Tier" options={tierOptions} value={tier} onChange={setTier} width={280} />
            <Choice label="Format" options={formatOptions} value={format} onChange={setFormat} width={260} />
            {price}
            <button
              ref={moreBtn}
              type="button"
              className={`ui-popbtn${moreOn ? ' ui-popbtn--on' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
            >
              <span>More</span>
              {moreOn ? <small>{moreOn}</small> : null}
              <UpDown />
            </button>
            <button type="button" onClick={downloadCsv} className="ui-popbtn" title="Download these rows as a CSV file">
              <Download />
              <span>CSV</span>
            </button>
          </div>
          <button
            type="button"
            className={`ui-popbtn rm-filterbtn${filterCount ? ' ui-popbtn--on' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
          >
            <Filter />
            <span>Filters</span>
            {filterCount ? <small>{filterCount}</small> : null}
          </button>
        </div>
      </div>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More filters" kind="menu" anchor={moreBtn} width={380}>
        {switches}
      </Sheet>

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Sort and filter"
        sub={`${rows.length} ${rows.length === 1 ? 'certification' : 'certifications'}`}
        tall
        foot={
          <>
            <button type="button" className="ui-link" onClick={reset} hidden={!anyOn}>
              Reset
            </button>
            <button type="button" className="ui-pill ui-pill--key" data-close>
              Show {rows.length}
            </button>
          </>
        }
      >
        <ChoiceGroup label="Sort by" options={sortOptions} value={sortOptions.some((o) => o.value === sortValue) ? sortValue : ''} onChange={setSortValue} />
        <ChoiceGroup label="Domain" options={domainOptions} value={domain} onChange={setDomain} />
        <ChoiceGroup label="Tier" options={tierOptions} value={tier} onChange={setTier} />
        <ChoiceGroup label="Format" options={formatOptions} value={format} onChange={setFormat} />
        <div className="rm-fsettings">
          <label className="ui-setting">
            <span>
              Maximum price
              <small>Compares the listed amount in its own currency</small>
            </span>
            {price}
          </label>
          {switches}
        </div>
        <p className="rm-gap">
          <button type="button" onClick={downloadCsv} className="ui-tagbtn">
            <Download />
            Download these rows as CSV
          </button>
        </p>
      </Sheet>

      <p className="rm-count ui-quiet" aria-live="polite">
        <span>
          <b className="ui-strong ui-num">{rows.length}</b> {rows.length === 1 ? 'certification' : 'certifications'}
          {maxPrice ? '. Max price compares the listed amount in its own currency.' : ''}
        </span>
        {anyOn ? (
          <button type="button" className="ui-link" onClick={reset}>
            Reset
          </button>
        ) : null}
      </p>

      {rows.length === 0 ? (
        <div className="ui-card ui-card--pad rm-none">
          <p className="ui-strong">No certifications match.</p>
          <p>
            <button type="button" className="ui-pill ui-pill--sm" onClick={reset}>
              Clear search and filters
            </button>
          </p>
        </div>
      ) : (
        <div className="ui-card rm-tablecard">
          <table className="rm-table">
            <thead>
              <tr>
                {header('level', 'Level', 'rm-c-level')}
                {header('name', 'Certification', 'rm-c-cert')}
                {header('vendor', 'Issuing body', 'rm-c-wide')}
                {header('domain', 'Domain', 'rm-c-wide')}
                {header('format', 'Format', 'rm-c-wide')}
                {header('hours', 'Length', 'rm-c-wide')}
                {header('price', 'Price', 'rm-c-price')}
                {header('verified', 'Verified', 'rm-c-wide')}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="rm-c-level">
                    <b className="ui-num">{c.level}</b>
                    <small>{tierOf(c.level)?.label}</small>
                  </td>
                  <td className="rm-c-cert">
                    <a href={`/cert/${c.id}/`}>{c.name}</a>
                    {owned.has(c.id) ? <span className="ui-tag ui-tag--acc">Held</span> : null}
                    {c.status !== 'active' ? <span className="ui-tag ui-tag--warn">{c.status}</span> : null}
                    <small>{c.fullName}</small>
                    {/* A phone has no room for the columns, so the same facts follow the name as one line. */}
                    <small className="rm-c-meta">
                      {[
                        c.vendor,
                        domainLabel.get(c.domain),
                        c.examFormat,
                        c.examHours !== null ? formatHours(c.examHours) : null,
                        c.cost.amount === null ? 'price unlisted' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </td>
                  <td className="rm-c-wide">{c.vendor}</td>
                  <td className="rm-c-wide">
                    {domainLabel.get(c.domain)}
                    {c.adjacentDomains.length && c.span !== 'full' ? (
                      <small>also {c.adjacentDomains.map((d) => domainLabel.get(d)).join(', ')}</small>
                    ) : null}
                  </td>
                  <td className="rm-c-wide">{c.examFormat ?? '—'}</td>
                  <td className="rm-c-wide rm-nowrap">{formatHours(c.examHours)}</td>
                  <td className="rm-c-price rm-nowrap ui-num" data-none={c.cost.amount === null}>
                    {formatCost(c)}
                  </td>
                  <td className="rm-c-wide rm-nowrap rm-dim">{fmtDate(c.lastVerified)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
