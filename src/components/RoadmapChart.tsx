import { useMemo, useState, useEffect, useCallback, useRef } from 'react'
import type { Cert } from '../schema'
import { downloadRoadmapPng } from '../lib/exportImage'
import { formatHours } from '../lib/format'
import FilterBuilder, { QuickFilter } from './FilterBuilder'
import {
  EMPTY_FILTER,
  buildFields,
  describe,
  evaluate,
  newCondition,
  type FilterState,
} from '../lib/filterModel'

/** Where the visitor's selected certifications persist between visits. */
const OWNED_KEY = 'phk-owned-certs'

interface DomainMeta {
  id: string
  label: string
  blurb: string
  band: string
  bandLabel: string
}

interface Tier {
  id: string
  label: string
  min: number
  max: number
  blurb: string
}

interface Props {
  certs: Cert[]
  domains: DomainMeta[]
  tiers: Tier[]
}

const COL_W = 168
const COL_PAD = 4
/** Cells per column. Two keeps acronyms readable while doubling vertical density. */
const SLOTS = 2
const SLOT_GAP = 4
const CELL_W = (COL_W - COL_PAD * 2 - SLOT_GAP * (SLOTS - 1)) / SLOTS
const CELL_H = 26
const ROW_GAP = 4
const ROW_PITCH = CELL_H + ROW_GAP
/**
 * One row per level point, across the whole axis. This is what makes vertical
 * distance mean the same thing everywhere: a five-point gap is five rows in
 * Expert and five rows in Associate.
 */
const ROWS_PER_POINT = 1
/** A little headroom above the highest score and below the lowest. */
const AXIS_PAD = 2
/** Left gutter for the tier axis labels. Must clear the longest ("Professional"). */
const GUTTER = 98

/** Fields offered as one-click dropdowns, in the order people reach for them. */
const QUICK_FIELDS = ['vendor', 'domain', 'band', 'tier', 'examFormat'] as const

const BAND_VAR: Record<string, string> = {
  offensive: 'var(--color-band-offensive)',
  defensive: 'var(--color-band-defensive)',
  platform: 'var(--color-band-platform)',
  specialist: 'var(--color-band-specialist)',
  /*
   * Not a band in the taxonomy — the colour a `span: full` cert draws in. A
   * portfolio credential is assembled from the whole catalogue, so taking the
   * colour of its `domain` column said GSE was a security-engineering cert.
   */
  portfolio: 'var(--color-band-portfolio)',
}

function formatCost(cert: Cert): string {
  if (cert.cost.amount === null) return 'Price unlisted'
  if (cert.cost.amount === 0) return 'Free'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: cert.cost.currency || 'USD',
    maximumFractionDigits: 0,
  }).format(cert.cost.amount)
}

interface Placement {
  cert: Cert
  row: number
  slot: number
  start: number
  span: number
  /**
   * False for the cert's home cell; true for the copy drawn in another column
   * the exam also covers. GX-IH is examined on attacker technique and on
   * incident handling, so it appears under Penetration Testing and under
   * Incident Response, not just in whichever column holds the majority.
   */
  secondary: boolean
  /** How many columns this cert appears in, counting a wide cell as one. */
  copies: number
}

/**
 * Columns a cert is drawn in beyond its home cell: every adjacent domain the
 * home cell does not already cover.
 */
function extraColumns(cert: Cert, colIndex: Map<string, number>, home: { start: number; span: number }) {
  if (cert.span === 'full') return []
  return cert.adjacentDomains
    .map((d) => colIndex.get(d))
    .filter((i): i is number => i !== undefined && (i < home.start || i >= home.start + home.span))
}

interface Band extends Tier {
  startRow: number
  rows: number
}

/**
 * Where a cert's main cell sits horizontally.
 *
 * Every column a cert covers that sits next to its main column, directly or
 * through another covered column, is merged into one wide cell: GX-FA covers
 * Digital Forensics, Incident Response and Threat Intel side by side, so it is
 * drawn as one straight bar across all three rather than three boxes. Covered
 * columns separated from that run by an unrelated column get outlined copies
 * instead (see `extraColumns`), since a cell cannot straddle a gap.
 */
function spanFor(cert: Cert, colIndex: Map<string, number>, columns: number) {
  const home = colIndex.get(cert.domain)
  if (home === undefined) return null
  if (cert.span === 'full') return { start: 0, span: columns }

  const covered = new Set(
    cert.adjacentDomains.map((d) => colIndex.get(d)).filter((i): i is number => i !== undefined),
  )
  let start = home
  let end = home
  while (covered.has(start - 1)) start--
  while (covered.has(end + 1)) end++
  return { start, span: end - start + 1 }
}

/**
 * Lay the chart out top to bottom, one band of rows per level point.
 *
 * Each level gets at least one row, so an empty stretch of the scale still
 * takes up space and vertical distance stays roughly proportional. A level
 * with more cells than one row holds in some column gets extra rows, across
 * every column so the bands stay aligned. Cells are only ever placed inside
 * their own level's band, which guarantees the one thing the chart promises:
 * a higher score is never drawn below a lower one, in any column.
 *
 * This replaces a nudge-to-nearest-free-row scheme that, in crowded columns,
 * moved lower-scored cells up past higher ones (418 inversions once copies of
 * multi-column certs were drawn). Tier boundaries fall between level bands,
 * so a cell can no longer spill into a neighbouring tier either.
 */
function layoutGrid(
  certs: Cert[],
  colIndex: Map<string, number>,
  columns: number,
  tiers: Tier[],
  axis: { top: number; bottom: number },
) {
  const { top, bottom } = axis

  // Every cell to draw: each cert's main cell plus a copy in every covered
  // column that the main cell does not already span.
  type Job = { cert: Cert; start: number; width: number; secondary: boolean; copies: number }
  const byLevel = new Map<number, Job[]>()
  for (const cert of certs) {
    const where = spanFor(cert, colIndex, columns)
    if (!where) continue
    const more = extraColumns(cert, colIndex, where)
    const copies = 1 + more.length
    const lvl = Math.min(top, Math.max(bottom, cert.level))
    const list = byLevel.get(lvl) ?? []
    list.push({ cert, start: where.start, width: where.span, secondary: false, copies })
    for (const col of more) list.push({ cert, start: col, width: 1, secondary: true, copies })
    byLevel.set(lvl, list)
  }

  const placements: Placement[] = []
  const levelStart = new Map<number, number>()
  const levelRows = new Map<number, number>()
  let cursor = 0

  for (let lvl = top; lvl >= bottom; lvl--) {
    levelStart.set(lvl, cursor)
    const jobs = (byLevel.get(lvl) ?? []).sort(
      // Wide cells first (they need whole rows), then home cells before copies.
      (x, y) =>
        y.width - x.width ||
        Number(x.secondary) - Number(y.secondary) ||
        x.cert.name.localeCompare(y.cert.name),
    )
    // occupancy[r][col] = slots used in that row of this level's band
    const occ: number[][] = [new Array(columns).fill(0)]
    for (const job of jobs) {
      let r = 0
      const fits = (row: number) =>
        job.width > 1
          ? Array.from({ length: job.width }, (_, k) => occ[row][job.start + k] === 0).every(Boolean)
          : occ[row][job.start] < SLOTS
      while (r < occ.length && !fits(r)) r++
      if (r === occ.length) occ.push(new Array(columns).fill(0))
      let slot = 0
      if (job.width > 1) {
        for (let k = 0; k < job.width; k++) occ[r][job.start + k] = SLOTS
      } else {
        slot = occ[r][job.start]
        occ[r][job.start] += 1
      }
      placements.push({
        cert: job.cert,
        row: cursor + r,
        slot,
        start: job.start,
        span: job.width,
        secondary: job.secondary,
        copies: job.copies,
      })
    }
    const rowsHere = Math.max(1, occ.length)
    levelRows.set(lvl, rowsHere)
    cursor += rowsHere * ROWS_PER_POINT
  }

  const rows = Math.max(1, cursor)
  const firstRow = (lvl: number) => levelStart.get(Math.min(top, Math.max(bottom, lvl))) ?? 0
  const lastRow = (lvl: number) => {
    const l = Math.min(top, Math.max(bottom, lvl))
    return (levelStart.get(l) ?? 0) + (levelRows.get(l) ?? 1) - 1
  }

  const bands: Band[] = [...tiers]
    .sort((a, b) => b.max - a.max)
    .filter((t) => t.max >= bottom && t.min <= top)
    .map((t) => {
      const startRow = firstRow(Math.min(t.max, top))
      const endRow = lastRow(Math.max(t.min, bottom))
      return { ...t, startRow, rows: Math.max(1, endRow - startRow + 1) }
    })

  return { placements, bands, rows }
}

export default function RoadmapChart({ certs, domains, tiers }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER)
  const [editorOpen, setEditorOpen] = useState(false)
  const [showRetired, setShowRetired] = useState(false)
  /** Print each cert's level inside its cell, so the chart can be read without hovering. */
  const [showScores, setShowScores] = useState(true)
  const [selected, setSelected] = useState<Cert | null>(null)
  /**
   * Chart zoom. The chart is one artefact at every width — a phone gets the
   * same 13 columns as a desktop, because a separate mobile list was a
   * different product that happened to share a dataset: no tiers, no
   * proportional axis, no spanning cells, so the one thing the roadmap is for
   * (seeing where a credential sits against its peers) was missing exactly
   * where screen space was tightest. It scrolls horizontally instead, and
   * zoom makes the whole picture reachable.
   */
  const [zoom, setZoom] = useState(1)
  const [picking, setPicking] = useState(false)
  const [owned, setOwned] = useState<Set<string>>(new Set())
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const [hydrated, setHydrated] = useState(false)

  /*
   * The chart is its own scrolling viewport sized to the screen below the
   * sticky toolbar, so its column headers can stay pinned while the certs
   * scroll under them. The toolbar wraps on narrow screens, so its height is
   * measured rather than assumed.
   */
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [toolbarH, setToolbarH] = useState(72)
  useEffect(() => {
    const el = toolbarRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setToolbarH(el.getBoundingClientRect().height))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Restore after mount rather than in useState, so the server-rendered markup
  // and the first client render agree.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(OWNED_KEY)
      if (raw) setOwned(new Set(JSON.parse(raw) as string[]))
    } catch {
      /* corrupt or unavailable storage just means starting empty */
    }
    setHydrated(true)
  }, [])

  // Persist as an effect, and only once restore has run — writing during the
  // first render would clobber the stored selection with an empty set.
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(OWNED_KEY, JSON.stringify([...owned]))
    } catch {
      /* selection still works for this session */
    }
  }, [owned, hydrated])

  /**
   * Functional update, not `new Set(owned)`: several cells can be clicked
   * faster than React re-renders, and reading `owned` from the closure makes
   * every click in that window see the same stale set, so only the last sticks.
   */
  const toggleOwned = useCallback((id: string) => {
    setOwned((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }, [])

  /*
   * Open a narrow screen slightly zoomed out, but floored at 0.6.
   *
   * Not fit-to-width: on a 414px phone that computes to 0.17, which draws the
   * whole roadmap at once with 2px labels — the same view in the sense that a
   * thumbnail is the same view. 0.6 keeps acronyms legible and shows two or
   * three columns, which is enough to compare a cert against its neighbours,
   * and the chart pans for the rest. The Fit button still goes all the way out
   * when the shape is what you want rather than the names.
   */
  useEffect(() => {
    const full = GUTTER + domains.length * COL_W
    const fit = (window.innerWidth - 32) / full
    if (fit < 1) setZoom(Math.max(0.6, Math.round(fit * 20) / 20))
  }, [domains.length])

  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  const tierOf = useCallback(
    (level: number) => tiers.find((t) => level >= t.min && level <= t.max) ?? tiers[0],
    [tiers],
  )

  const filterCtx = useMemo(
    () => ({
      bandLabel: (domain: string) => domains.find((d) => d.id === domain)?.bandLabel ?? '',
      domainLabel: (domain: string) => domains.find((d) => d.id === domain)?.label ?? domain,
      tierLabel: (level: number) => tierOf(level).label,
      domainLabels: domains.map((d) => d.label),
      bandLabels: [...new Set(domains.map((d) => d.bandLabel))],
      tierLabels: [...tiers].sort((a, b) => b.max - a.max).map((t) => t.label),
    }),
    [domains, tiers, tierOf],
  )

  const fields = useMemo(() => buildFields(certs, filterCtx), [certs, filterCtx])

  const expression = useMemo(() => describe(filter, fields), [filter, fields])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return certs.filter((c) => {
      if (!showRetired && c.status === 'retired') return false
      if (!evaluate(c, filter, fields, filterCtx)) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        c.vendor.toLowerCase().includes(q) ||
        (c.examCode ?? '').toLowerCase().includes(q) ||
        (c.courseCode ?? '').toLowerCase().includes(q)
      )
    })
  }, [certs, query, filter, fields, filterCtx, showRetired])

  const byDomain = useMemo(() => {
    const m = new Map<string, Cert[]>()
    for (const d of domains) m.set(d.id, [])
    for (const c of visible) m.get(c.domain)?.push(c)
    for (const list of m.values()) list.sort((a, b) => b.level - a.level)
    return m
  }, [visible, domains])

  /** How many visible certs sit behind each dropdown option. */
  const optionCounts = useMemo(() => {
    const out = new Map<string, Map<string, number>>()
    for (const key of QUICK_FIELDS) {
      const f = fields.find((x) => x.key === key)
      if (!f) continue
      const m = new Map<string, number>()
      for (const c of visible) {
        const v = f.get(c, filterCtx)
        for (const one of Array.isArray(v) ? v : [v])
          if (typeof one === 'string' && one) m.set(one, (m.get(one) ?? 0) + 1)
      }
      out.set(key, m)
    }
    return out
  }, [fields, visible, filterCtx])

  const colIndex = useMemo(() => new Map(domains.map((d, i) => [d.id, i])), [domains])

  /**
   * Cells per column, counted off the layout itself so the header always
   * matches what is drawn: home cells, wide cells passing through, and copies
   * of certs that cover this column from elsewhere. `visiting` is the share of
   * those that are copies, for the tooltip.
   */
  const placementsForCounts = useMemo(
    () => layoutGrid(visible, colIndex, domains.length, tiers, { top: 100, bottom: 0 }).placements,
    [visible, colIndex, domains.length, tiers],
  )
  const { drawn, visiting } = useMemo(() => {
    const drawn = new Map<string, number>()
    const visiting = new Map<string, number>()
    for (const p of placementsForCounts) {
      for (let i = p.start; i < p.start + p.span; i++) {
        const id = domains[i]?.id
        if (!id) continue
        drawn.set(id, (drawn.get(id) ?? 0) + 1)
        if (p.secondary) visiting.set(id, (visiting.get(id) ?? 0) + 1)
      }
    }
    return { drawn, visiting }
  }, [placementsForCounts, domains])

  /**
   * The vertical axis spans the whole catalogue and never moves.
   *
   * It used to be derived from whatever was on screen, so filtering rescaled
   * it: narrow the chart to a single Associate credential and the page redrew
   * as one short Associate band, which answers "does this cert match" while
   * destroying the question people actually came with — where does it stand
   * against everything else. A filter should hide certs, not redraw the map.
   */
  const axis = useMemo(() => {
    const levels = certs.map((c) => c.level)
    return {
      top: Math.min(100, Math.max(...levels, 0) + AXIS_PAD),
      bottom: Math.max(0, Math.min(...levels, 100) - AXIS_PAD),
    }
  }, [certs])

  const { placements, bands: tierBands, rows } = useMemo(
    () => layoutGrid(visible, colIndex, domains.length, tiers, axis),
    [visible, colIndex, domains.length, tiers, axis],
  )

  const height = rows * ROW_PITCH + CELL_H

  const exportImage = useCallback(async () => {
    setExporting(true)
    try {
      // Export the whole roadmap rather than only the selected certs: the point
      // of the picture is showing where you sit on the map, which needs the map.
      const all = layoutGrid(
        certs.filter((c) => c.status !== 'retired' || owned.has(c.id)),
        colIndex,
        domains.length,
        tiers,
        axis,
      )
      await downloadRoadmapPng(
        {
          domains: domains.map((d) => ({
            id: d.id,
            label: d.label,
            band: d.band,
            bandLabel: d.bandLabel,
          })),
          bands: all.bands.map((b) => ({
            id: b.id,
            label: b.label,
            startRow: b.startRow,
            rows: b.rows,
          })),
          placements: all.placements.map((p) => ({
            id: p.cert.id,
            name: p.cert.name,
            domain: p.secondary ? (domains[p.start]?.id ?? p.cert.domain) : p.cert.domain,
            secondary: p.secondary,
            retired: p.cert.status === 'retired',
            row: p.row,
            slot: p.slot,
            start: p.start,
            span: p.span,
          })),
          owned,
          totalRows: all.rows,
          geometry: {
            colWidth: COL_W,
            colPad: COL_PAD,
            slots: SLOTS,
            slotGap: SLOT_GAP,
            cellWidth: CELL_W,
            cellHeight: CELL_H,
            rowPitch: ROW_PITCH,
            gutter: GUTTER,
          },
          siteLabel: 'certs.pyaeheinnkyaw.com',
        },
        `my-security-certifications-${new Date().toISOString().slice(0, 10)}.png`,
      )
    } catch (e) {
      console.error('export failed', e)
      setExportError('Could not generate the image in this browser.')
    } finally {
      setExporting(false)
    }
  }, [certs, colIndex, domains, tiers, owned, axis])

  const toggle = (set: Set<string>, key: string, apply: (s: Set<string>) => void) => {
    const next = new Set(set)
    next.has(key) ? next.delete(key) : next.add(key)
    apply(next)
  }

  const bands = useMemo(() => {
    const order: { id: string; label: string; count: number }[] = []
    for (const d of domains) {
      const found = order.find((b) => b.id === d.band)
      if (found) found.count++
      else order.push({ id: d.band, label: d.bandLabel, count: 1 })
    }
    return order
  }, [domains])

  const reset = () => {
    setQuery('')
    setFilter(EMPTY_FILTER)
    setShowRetired(false)
  }

  const filtersOn = query || filter.conditions.length > 0 || showRetired

  return (
    <div className="w-full">
      {/* ---- controls ---- */}
      {/* Base.astro's site header scrolls away like the blog's, so this sticks to the top. */}
      <div ref={toolbarRef} className="lg-toolbar sticky z-30">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-2.5">
          {/* Row one: finding things. Row two: narrowing them down.
              Wraps rather than overflowing: the same controls have to fit a
              phone, and the chart below is now the same chart at every width. */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search certs, vendors, course or exam codes…"
              aria-label="Search certifications"
              className="w-full min-w-[200px] flex-1 rounded-md border border-[var(--color-edge)] sm:w-auto bg-[var(--color-surface-2)] px-3 py-1.5 text-sm text-[var(--color-ink)] outline-none placeholder:text-[var(--color-ink-faint)] focus:border-[var(--color-ink-dim)]"
            />

            {QUICK_FIELDS.map((key) => {
              const f = fields.find((x) => x.key === key)
              return f ? (
                <QuickFilter
                  key={key}
                  field={f}
                  state={filter}
                  counts={optionCounts.get(key)}
                  onChange={setFilter}
                />
              ) : null
            })}

            <button
              onClick={() => setEditorOpen((o) => !o)}
              aria-expanded={editorOpen}
              className="whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={{
                borderColor: filter.conditions.length ? 'var(--pri-color)' : 'var(--color-edge)',
                background: filter.conditions.length
                  ? 'color-mix(in oklab, var(--pri-color) 15%, transparent)'
                  : 'transparent',
                color: filter.conditions.length ? 'var(--pri-color)' : 'var(--color-ink-dim)',
              }}
            >
              Filter editor
              {filter.conditions.length ? ` · ${filter.conditions.length}` : ''}{' '}
              <span aria-hidden="true" className="text-[9px]">
                {editorOpen ? '▲' : '▼'}
              </span>
            </button>

            <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-[var(--color-ink-dim)]">
              <input
                type="checkbox"
                checked={showRetired}
                onChange={(e) => setShowRetired(e.target.checked)}
                className="accent-[var(--pri-color)]"
              />
              Retired
            </label>

            <label className="flex items-center gap-1.5 whitespace-nowrap text-xs text-[var(--color-ink-dim)]">
              <input
                type="checkbox"
                checked={showScores}
                onChange={(e) => setShowScores(e.target.checked)}
                className="accent-[var(--pri-color)]"
              />
              Scores
            </label>

            <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => {
              setPicking((p) => !p)
              setExportError(null)
            }}
            aria-pressed={picking}
            className="rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
            style={{
              borderColor: picking ? 'var(--pri-color)' : 'var(--color-edge)',
              background: picking
                ? 'color-mix(in oklab, var(--pri-color) 15%, transparent)'
                : 'transparent',
              color: picking ? 'var(--pri-color)' : 'var(--color-ink-dim)',
            }}
          >
            {picking ? '✓ Selecting my certs' : 'Select my certs'}
          </button>

          {owned.size > 0 ? (
            <>
              <span className="text-xs font-medium tabular-nums text-[var(--pri-color)]">
                {owned.size} held
              </span>
              <button
                onClick={exportImage}
                disabled={exporting}
                className="rounded-md border border-[var(--pri-color)] bg-[var(--pri-color)] px-2.5 py-1.5 text-xs font-semibold text-white transition-opacity disabled:opacity-60"
              >
                {exporting ? 'Generating…' : 'Save as image'}
              </button>
              <button
                onClick={() => setOwned(new Set())}
                className="rounded-md border border-[var(--color-edge)] px-2.5 py-1.5 text-xs text-[var(--color-ink-dim)] hover:text-[var(--color-ink)]"
              >
                Clear
              </button>
            </>
          ) : null}
            </div>
          </div>
        </div>

        {/* Docked filter bar: the active expression, always visible, with the
            same enable / edit / clear controls Timeline Explorer puts there. */}
        {expression ? (
          <div className="mx-auto lg-panel mt-2 flex max-w-[1600px] items-center gap-2 rounded-md border border-[var(--color-edge)] bg-[var(--color-surface-2)] px-2.5 py-1.5">
            <input
              type="checkbox"
              checked={filter.enabled}
              onChange={(e) => setFilter({ ...filter, enabled: e.target.checked })}
              aria-label="Enable filter"
              title={filter.enabled ? 'Disable filter' : 'Enable filter'}
              className="accent-[var(--pri-color)]"
            />
            <code
              className="flex-1 truncate font-mono text-[11px]"
              title={expression}
              style={{
                color: filter.enabled ? 'var(--color-ink)' : 'var(--color-ink-faint)',
                textDecoration: filter.enabled ? undefined : 'line-through',
              }}
            >
              {expression}
            </code>
            <button
              onClick={() => setEditorOpen(true)}
              className="whitespace-nowrap text-[11px] text-[var(--pri-color)] hover:underline"
            >
              Edit filter
            </button>
            <button
              onClick={() => setFilter(EMPTY_FILTER)}
              aria-label="Clear filter"
              title="Clear filter"
              className="grid h-5 w-5 place-items-center rounded border border-[var(--color-edge)] text-[11px] text-[var(--color-ink-faint)] hover:border-[var(--pri-color)] hover:text-[var(--pri-color)]"
            >
              ✕
            </button>
          </div>
        ) : null}

        {editorOpen ? (
          <div className="mx-auto mt-2 max-w-[1600px]">
            <FilterBuilder state={filter} fields={fields} onChange={setFilter} />
            {!filter.conditions.length ? (
              <p className="mt-1.5 text-[11px] text-[var(--color-ink-faint)]">
                No conditions yet. Add one, or start from{' '}
                <button
                  className="text-[var(--pri-color)] hover:underline"
                  onClick={() => {
                    const vendor = fields.find((f) => f.key === 'vendor')!
                    setFilter({ ...filter, conditions: [newCondition(vendor)] })
                  }}
                >
                  issuing body
                </button>
                {' or '}
                <button
                  className="text-[var(--pri-color)] hover:underline"
                  onClick={() => {
                    const tier = fields.find((f) => f.key === 'tier')!
                    setFilter({ ...filter, conditions: [newCondition(tier)] })
                  }}
                >
                  tier
                </button>
                .
              </p>
            ) : null}
          </div>
        ) : null}

        {picking || exportError ? (
          <div className="mx-auto mt-2 max-w-[1600px] text-xs text-[var(--color-ink-faint)]">
            {exportError ? (
              <span className="text-[var(--pri-color)]">{exportError}</span>
            ) : (
              <>
                Click any certification to mark it as held, then choose{' '}
                <strong className="text-[var(--color-ink-dim)]">Save as image</strong>. Your
                selection stays in this browser — nothing is uploaded.
              </>
            )}
          </div>
        ) : null}
      </div>

      {certs.length === 0 ? (
        <div className="px-4 py-24 text-center text-sm text-[var(--color-ink-faint)]">
          {/* Visitor-facing, not developer-facing: whoever sees this is reading
              the published site, and there is nothing they can do about it. */}
          <p className="mb-1 text-[var(--color-ink-dim)]">The roadmap could not be loaded.</p>
          <p>Please try refreshing. If it keeps happening, the site is broken and not you.</p>
        </div>
      ) : visible.length === 0 ? (
        <p className="px-4 py-24 text-center text-sm text-[var(--color-ink-faint)]">
          No certifications match those filters.
        </p>
      ) : (
        <Chart
          zoom={zoom}
          onZoom={setZoom}
          domains={domains}
          byDomain={byDomain}
          placements={placements}
          tierBands={tierBands}
          visiting={visiting}
          drawn={drawn}
          height={height}
          viewportTop={toolbarH + 10}
          owned={owned}
          picking={picking}
          showScores={showScores}
          onSelect={(c) => (picking ? toggleOwned(c.id) : setSelected(c))}
        />
      )}

      {selected ? (
        <DetailPanel
          cert={selected}
          domains={domains}
          tier={tierOf(selected.level)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Chart({
  zoom,
  onZoom,
  domains,
  byDomain,
  placements,
  tierBands,
  visiting,
  drawn,
  height,
  viewportTop,
  owned,
  picking,
  showScores,
  onSelect,
}: {
  zoom: number
  onZoom: (z: number) => void
  domains: DomainMeta[]
  byDomain: Map<string, Cert[]>
  placements: Placement[]
  tierBands: Band[]
  visiting: Map<string, number>
  drawn: Map<string, number>
  height: number
  /** Pixels taken above the chart viewport by the sticky toolbar. */
  viewportTop: number
  owned: Set<string>
  picking: boolean
  showScores: boolean
  onSelect: (c: Cert) => void
}) {
  /**
   * Which cert the pointer is over. Every column a cert covers already holds a
   * copy of it; hovering any copy lights up the others and their column
   * headers, so the link between them is visible without reading tooltips.
   */
  const [hovered, setHovered] = useState<Cert | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [scrollX, setScrollX] = useState(0)
  const covered = new Set(hovered ? [hovered.domain, ...hovered.adjacentDomains] : [])

  const step = (d: number) => onZoom(Math.min(1.5, Math.max(0.25, Math.round((zoom + d) * 20) / 20)))
  const fitAll = () => {
    const full = GUTTER + domains.length * COL_W
    onZoom(Math.min(1.5, Math.max(0.25, Math.round(((window.innerWidth - 32) / full) * 20) / 20)))
  }

  return (
    <div className="pb-16 pt-4">
      {/* Zoom. Pinned to the viewport rather than the chart, so it stays put
          while the chart is panned. */}
      <div
        className="lg-zoom fixed bottom-4 right-4 z-30 flex items-center gap-0.5 rounded-full p-1"
        style={{ zoom: 'normal' }}
      >
        <button
          onClick={() => step(-0.1)}
          disabled={zoom <= 0.25}
          aria-label="Zoom out"
          className="grid h-8 w-8 place-items-center rounded-full text-base leading-none text-[var(--color-ink-dim)] hover:bg-[var(--color-surface-2)] disabled:opacity-30"
        >
          &#8722;
        </button>
        <button
          onClick={fitAll}
          className="min-w-[3.25rem] rounded-full px-2 py-1 text-[11px] font-medium tabular-nums text-[var(--color-ink-dim)] hover:bg-[var(--color-surface-2)]"
          title="Fit the whole chart to the screen"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={() => step(0.1)}
          disabled={zoom >= 1.5}
          aria-label="Zoom in"
          className="grid h-8 w-8 place-items-center rounded-full text-base leading-none text-[var(--color-ink-dim)] hover:bg-[var(--color-surface-2)] disabled:opacity-30"
        >
          +
        </button>
      </div>

      {/*
        `zoom`, not `transform: scale()`. A transform makes the scaled element the
        containing block for its descendants, which breaks the sticky column
        headers — and those headers are the only thing telling you which column
        you are looking at once the chart is wider than the screen.
      */}
      <div className="px-4">
      {/* Legend: what the cell styles mean. Kept outside the zoomed area so it
          stays readable at any zoom. */}
      <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--color-ink-dim)]">
        <li className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm border" style={{ background: 'color-mix(in oklab, var(--color-band-defensive) 14%, var(--color-surface-2))', borderColor: 'color-mix(in oklab, var(--color-band-defensive) 45%, var(--color-edge))' }} />
          Main column
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="relative inline-block h-3 w-6 rounded-sm" style={{ border: '1.5px solid color-mix(in oklab, var(--color-band-defensive) 60%, var(--color-edge))' }}>
            <span className="absolute right-[2px] top-[2px] h-[3px] w-[3px] rounded-full" style={{ background: 'var(--color-band-defensive)' }} />
          </span>
          Also covers this column; neighbouring columns merge into one wide cell
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm border border-dashed" style={{ borderColor: 'var(--color-ink-faint)' }} />
          Announced
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm" style={{ background: 'var(--color-band-defensive)' }} />
          Held (Select my certs)
        </li>
      </ul>

      </div>

      {/*
        Headers live outside the sideways-scrolling chart so they can stick to
        the screen while the page scrolls (an overflow container would trap
        them), and follow the chart's horizontal scroll by translation.
      */}
      <div
        className="sticky z-20 overflow-hidden px-4 pt-3"
        style={{
          top: viewportTop,
          background: 'color-mix(in oklab, var(--color-surface) 90%, transparent)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        }}
      >
        <div style={{ transform: `translateX(${-scrollX}px)` }}>
          <div className="mx-auto" style={{ width: 'max-content', minWidth: '100%', zoom }}>
        {/* band headers */}
        <div className="flex" style={{ marginLeft: GUTTER }}>
          {groupByBand(domains).map((g) => (
            <div
              key={g.band}
              className="lg-bandhead mb-1 border-b-2 px-2 py-1 text-[11px] font-semibold uppercase tracking-widest"
              style={{
                width: g.domains.length * COL_W,
                borderColor: BAND_VAR[g.band],
                color: BAND_VAR[g.band],
                background: `color-mix(in oklab, ${BAND_VAR[g.band]} 10%, transparent)`,
              }}
            >
              {g.bandLabel}
            </div>
          ))}
        </div>

        {/* column headers */}
        {/*
          `top-0`, not a viewport offset: the wrapper's `overflow-x: auto` makes
          it the sticky containing block, so any positive offset would push this
          row *down* over the top of the plot and bury the master-tier certs.
        */}
        <div className="lg-colhead flex" style={{ marginLeft: GUTTER }}>
          {domains.map((d) => (
            <div
              key={d.id}
              title={d.blurb}
              className="border-b px-2 py-2 text-[11px] font-semibold leading-tight transition-colors"
              style={{
                width: COL_W,
                borderColor: covered.has(d.id) ? BAND_VAR[d.band] : 'var(--color-edge)',
                background: covered.has(d.id)
                  ? `color-mix(in oklab, ${BAND_VAR[d.band]} 16%, transparent)`
                  : undefined,
                color: covered.has(d.id) ? BAND_VAR[d.band] : 'var(--color-ink-dim)',
              }}
            >
              {d.label}
              {/* The number of cells in this column — countable on screen. Certs
                  that cover the discipline from another column are named in the
                  tooltip rather than added in, so the figure stays checkable. */}
              <span
                className="ml-1 font-normal text-[var(--color-ink-faint)]"
                title={
                  visiting.get(d.id)
                    ? `${drawn.get(d.id) ?? 0} certifications shown in ${d.label}: ${(drawn.get(d.id) ?? 0) - (visiting.get(d.id) ?? 0)} based here, ${visiting.get(d.id)} also covering it from another column (outlined)`
                    : `${drawn.get(d.id) ?? 0} certifications shown in ${d.label}`
                }
              >
                {drawn.get(d.id) ?? 0}
              </span>
            </div>
          ))}
        </div>


          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="chart-scroll overflow-x-auto px-4"
        onScroll={(e) => setScrollX(e.currentTarget.scrollLeft)}
      >
        <div className="mx-auto" style={{ width: 'max-content', minWidth: '100%', zoom }}>
        {/* plot */}
        <div
          className="relative"
          style={{ height, marginLeft: GUTTER, width: domains.length * COL_W }}
        >
          {/* tier bands + axis labels */}
          {tierBands.map((t) => {
            const top = t.startRow * ROW_PITCH
            const h = t.rows * ROW_PITCH
            return (
              <div
                key={t.id}
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[var(--color-edge)]"
                style={{ top, height: h }}
              >
                <span
                  className="absolute -translate-x-full pr-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-faint)]"
                  style={{ top: 2 }}
                  title={t.blurb}
                >
                  {t.label}
                </span>
              </div>
            )
          })}

          {/* column rules, drawn under the cells */}
          {domains.map((d, ci) =>
            ci ? (
              <div
                key={d.id}
                className="pointer-events-none absolute top-0 bottom-0 border-l border-[var(--color-edge)]"
                style={{ left: ci * COL_W }}
              />
            ) : null,
          )}

          {placements.map((p) => (
            <CertCell
              key={`${p.cert.id}@${p.start}`}
              placement={p}
              band={
                p.cert.span === 'full'
                  ? 'portfolio'
                  : // A copy takes the colour of the column it sits in: GX-IH under
                    // Incident Response is part of that column, not a guest.
                    ((p.secondary ? domains[p.start] : domains.find((d) => d.id === p.cert.domain))?.band ?? 'offensive')
              }
              linked={hovered?.id === p.cert.id}
              owned={owned.has(p.cert.id)}
              picking={picking}
              showScores={showScores}
              onSelect={onSelect}
              onHover={setHovered}
            />
          ))}
        </div>
        </div>
      </div>
    </div>
  )
}

function CertCell({
  placement,
  band,
  owned,
  picking,
  showScores,
  onSelect,
  onHover,
  linked,
}: {
  placement: Placement
  band: string
  linked: boolean
  owned: boolean
  picking: boolean
  showScores: boolean
  onSelect: (c: Cert) => void
  onHover: (c: Cert | null) => void
}) {
  const { cert, row, slot, start, span, secondary, copies } = placement
  const retired = cert.status === 'retired'
  const announced = cert.status === 'announced'
  const spanning = span > 1

  const left = start * COL_W + COL_PAD + (spanning ? 0 : slot * (CELL_W + SLOT_GAP))
  const width = spanning ? span * COL_W - COL_PAD * 2 : CELL_W

  return (
    <button
      onClick={() => onSelect(cert)}
      onMouseEnter={() => onHover(cert)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(cert)}
      onBlur={() => onHover(null)}
      role={picking ? 'checkbox' : undefined}
      aria-checked={picking ? owned : undefined}
      title={
        picking
          ? `${owned ? 'Remove' : 'Mark as held'}: ${cert.fullName}`
          : `${cert.fullName} — ${cert.vendor} · level ${cert.level} · ${formatCost(cert)}` +
            (copies > 1 ? ` · shown in ${copies} columns${secondary ? ' (outlined copy; solid cell is its main column)' : ' (main column)'}` : '')
      }
      className="lg-cell absolute grid place-items-center overflow-hidden border px-1 text-center text-[10px] leading-tight transition-colors hover:z-10 hover:brightness-125"
      style={{
        top: row * ROW_PITCH,
        left,
        width,
        height: CELL_H,
        // A wide cell already says "this spans several columns"; tinting and
        // bolding it as well made breadth read as importance, which it is not.
        // Home cell: tinted fill. Copy in another covered column: outline only,
        // so a column's own certs still read first.
        borderColor: owned || linked
          ? BAND_VAR[band]
          : `color-mix(in oklab, ${BAND_VAR[band]} ${secondary ? 60 : 45}%, var(--color-edge))`,
        background: owned
          ? BAND_VAR[band]
          : secondary
            ? `color-mix(in oklab, ${BAND_VAR[band]} ${linked ? 18 : 3}%, var(--color-surface))`
            : `color-mix(in oklab, ${BAND_VAR[band]} ${linked ? 30 : 14}%, var(--color-surface-2))`,
        borderWidth: secondary && !owned ? 1.5 : 1,
        color: owned ? 'var(--color-owned-ink)' : retired ? 'var(--color-ink-faint)' : 'var(--color-ink)',
        textDecoration: retired ? 'line-through' : undefined,
        borderStyle: announced ? 'dashed' : 'solid',
        fontWeight: owned ? 600 : 400,
        // In picking mode, unheld cells recede so the selection is legible.
        opacity: retired && !owned ? 0.55 : picking && !owned ? 0.45 : 1,
        boxShadow: owned ? '0 0 0 1px var(--color-surface)' : undefined,
        cursor: picking ? 'pointer' : undefined,
      }}
    >
      <span className="flex w-full items-baseline justify-center gap-1 overflow-hidden">
        <span className="truncate">{cert.name}</span>
        {showScores ? (
          <span className="shrink-0 tabular-nums opacity-60" style={{ fontSize: '9px' }}>
            {cert.level}
          </span>
        ) : null}
      </span>
      {/* Marks a cert drawn in more than one column. */}
      {copies > 1 ? (
        <span
          aria-hidden
          className="absolute right-[3px] top-[3px] h-[4px] w-[4px] rounded-full"
          style={{ background: owned ? 'var(--color-owned-ink)' : BAND_VAR[band] }}
        />
      ) : null}
    </button>
  )
}

function DetailPanel({
  cert,
  domains,
  tier,
  onClose,
}: {
  cert: Cert
  domains: DomainMeta[]
  tier: Tier
  onClose: () => void
}) {
  const domain = domains.find((d) => d.id === cert.domain)
  const rows: [string, string][] = [
    ['Vendor', cert.vendor],
    ['Main column', domain?.label ?? cert.domain],
    [
      'Also shown in',
      cert.adjacentDomains.length
        ? cert.adjacentDomains.map((id) => domains.find((d) => d.id === id)?.label ?? id).join(', ')
        : '—',
    ],
    [
      'Level',
      `${cert.level} / 100 · ${tier.label}` +
        (cert.scoredBy ? ` (scored by ${cert.scoredBy})` : ''),
    ],
    ['Cost', formatCost(cert) + (cert.cost.note ? ` — ${cert.cost.note}` : '')],
    ['Course code', cert.courseCode ?? '—'],
    ['Exam code', cert.examCode ?? '—'],
    ['Format', cert.examFormat ?? '—'],
    ['Exam length', formatHours(cert.examHours)],
    ['Prerequisites', cert.prerequisites.length ? cert.prerequisites.join(', ') : 'None'],
    [
      'Renewal',
      cert.renewal.required
        ? `Every ${cert.renewal.years ?? '?'} years${
            cert.renewal.ceCredits ? ` · ${cert.renewal.ceCredits} CE credits` : ''
          }`
        : 'No renewal required',
    ],
    ['ANSI/ISO 17024', cert.accreditation.ansiIso17024 ? 'Accredited' : 'No'],
    [
      'DoD 8140',
      cert.accreditation.dod8140.length
        ? `${cert.accreditation.dod8140.length} work role${cert.accreditation.dod8140.length > 1 ? 's' : ''} (see full page)`
        : 'Not listed',
    ],
    ['Status', cert.status],
    ['Last verified', cert.lastVerified],
  ]

  return (
    <div
      className="lg-scrim fixed inset-0 z-50 flex justify-end"
      onClick={onClose}
      role="presentation"
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={cert.fullName}
        onClick={(e) => e.stopPropagation()}
        className="lg-drawer h-full w-full max-w-[430px] overflow-y-auto"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{cert.name}</h2>
            <p className="text-sm text-[var(--color-ink-dim)]">{cert.fullName}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="lg-btn px-2 py-1 text-sm"
          >
            ✕
          </button>
        </div>

        {cert.topics.length ? (
          <div className="lg-note mb-4">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-faint)]">
              What the exam tests
            </h3>
            <ul className="list-disc space-y-0.5 pl-4 text-[12.5px] leading-snug text-[var(--color-ink)]">
              {cert.topics.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {cert.domainNote ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--color-ink-dim)]">
                <strong className="text-[var(--color-ink)]">Placement:</strong> {cert.domainNote}
              </p>
            ) : null}
          </div>
        ) : null}

        {cert.coverage.length > 1 ? (
          <div className="mb-4 text-[12px]">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-faint)]">
              Why each column
            </h3>
            <ul className="space-y-1">
              {cert.coverage.map((cv) => (
                <li key={cv.domain}>
                  <strong>{domains.find((d) => d.id === cv.domain)?.label ?? cv.domain}</strong>
                  <span className="text-[var(--color-ink-dim)]">: {cv.objectives.join('; ')}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <dl className="mb-4 grid grid-cols-[125px_1fr] gap-x-3 gap-y-2 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[var(--color-ink-faint)]">{k}</dt>
              <dd className="text-[var(--color-ink)]">{v}</dd>
            </div>
          ))}
        </dl>

        {/* Sits directly under the score it explains — most people read a score
            here rather than on the cert's own page. */}
        {cert.levelNote ? (
          <p className="lg-note mb-5 text-xs leading-relaxed text-[var(--color-ink-dim)]">
            <strong className="text-[var(--color-ink)]">On this score:</strong> {cert.levelNote}
          </p>
        ) : null}

        <div className="mb-4 flex flex-wrap gap-2">
          <a href={`/cert/${cert.id}/`} className="lg-btn inline-block py-2 text-sm font-medium">
            Full details & next steps →
          </a>
          <a href={`/compare/?c=${cert.id}`} className="lg-btn inline-block py-2 text-sm">
            Compare
          </a>
          {cert.vendorUrl ? (
            <a
              href={cert.vendorUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="lg-btn inline-block py-2 text-sm"
            >
              Official page ↗
            </a>
          ) : null}
        </div>

        {cert.sources.length ? (
          <div className="border-t border-[var(--color-edge)] pt-3">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-faint)]">
              Sources
            </h3>
            <ul className="flex flex-col gap-1">
              {cert.sources.map((s) => (
                <li key={s}>
                  <a
                    href={s}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="break-all text-[11px] text-[var(--color-ink-faint)] underline hover:text-[var(--color-ink-dim)]"
                  >
                    {s}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>
    </div>
  )
}

function groupByBand(domains: DomainMeta[]) {
  const out: { band: string; bandLabel: string; domains: DomainMeta[] }[] = []
  for (const d of domains) {
    const last = out[out.length - 1]
    if (last && last.band === d.band) last.domains.push(d)
    else out.push({ band: d.band, bandLabel: d.bandLabel, domains: [d] })
  }
  return out
}
