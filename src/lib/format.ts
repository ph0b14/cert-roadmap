import type { Cert } from '../schema'

/** Shared display helpers, so the chart drawer, cert pages, table and compare view agree. */

export function formatCost(cert: Pick<Cert, 'cost'>): string {
  const { amount, currency } = cert.cost
  if (amount === null) return 'Price unlisted'
  if (amount === 0) return 'Free'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  }).format(amount)
}

/**
 * Multi-day lab windows read as nonsense in hours: "168 hours" is a seven-day
 * exam. Fractional hours come from minute-based exams (170 min = 2.83 h), so
 * show those as hours and minutes.
 */
export function formatHours(hours: number | null): string {
  if (hours === null) return '—'
  if (hours >= 48) {
    const days = hours / 24
    return Number.isInteger(days) ? `${days} days` : `~${Math.round(days)} days`
  }
  const whole = Math.floor(hours)
  const mins = Math.round((hours - whole) * 60)
  if (!mins) return `${whole} ${whole === 1 ? 'hour' : 'hours'}`
  if (!whole) return `${mins} min`
  return `${whole} h ${mins} min`
}

export function formatRenewal(cert: Pick<Cert, 'renewal'>): string {
  const r = cert.renewal
  if (!r.required) return 'None required'
  return `Every ${r.years ?? '?'} years${r.ceCredits ? ` · ${r.ceCredits} CE credits` : ''}`
}

export const FORMAT_LABEL: Record<string, string> = {
  practical: 'Practical (hands-on)',
  'multiple-choice': 'Multiple choice',
  hybrid: 'Hybrid (MCQ + hands-on)',
  oral: 'Oral',
  portfolio: 'Portfolio',
}

/**
 * Where to go after this cert: same discipline, a meaningful step harder, not
 * so far ahead that it is a different career stage. Certs that name this
 * domain as adjacent count too, ranked after the column's own.
 */
export function nextSteps(cert: Cert, all: Cert[], limit = 5): Cert[] {
  const lo = cert.level + 4
  const hi = cert.level + 22
  return all
    .filter(
      (c) =>
        c.id !== cert.id &&
        c.status === 'active' &&
        c.span !== 'full' &&
        c.level >= lo &&
        c.level <= hi &&
        (c.domain === cert.domain || c.adjacentDomains.includes(cert.domain)),
    )
    .sort(
      (a, b) =>
        Number(b.domain === cert.domain) - Number(a.domain === cert.domain) ||
        a.level - b.level,
    )
    .slice(0, limit)
}

/** Comparable credentials from other bodies: same column, similar depth. */
export function alternatives(cert: Cert, all: Cert[], limit = 6): Cert[] {
  return all
    .filter(
      (c) =>
        c.id !== cert.id &&
        c.status === 'active' &&
        c.vendor !== cert.vendor &&
        c.domain === cert.domain &&
        Math.abs(c.level - cert.level) <= 6,
    )
    .sort((a, b) => Math.abs(a.level - cert.level) - Math.abs(b.level - cert.level))
    .slice(0, limit)
}
