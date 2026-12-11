export interface FormatINROptions {
  compact?: boolean
  decimals?: number
  showZeroSymbol?: boolean
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
})

/**
 * Formats a numeric amount in Indian Rupees (INR) using Indian Lakhs/Crores
 * notation when `compact` is enabled, or full Indian comma grouping otherwise.
 */
export function formatINR(
  value: number | null | undefined,
  options: FormatINROptions = {}
): string {
  const { compact = false, decimals = 2 } = options
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '₹0'
  }

  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)

  if (compact) {
    if (abs >= 1e7) {
      const cr = abs / 1e7
      const formatted = Number.isInteger(cr)
        ? cr.toString()
        : cr.toFixed(decimals).replace(/\.?0+$/, '')
      return `${sign}₹${formatted} Cr`
    }
    if (abs >= 1e5) {
      const lakhs = abs / 1e5
      const formatted = Number.isInteger(lakhs)
        ? lakhs.toString()
        : lakhs.toFixed(decimals).replace(/\.?0+$/, '')
      return `${sign}₹${formatted} L`
    }
    if (abs >= 1e3) {
      return `${sign}₹${inrFormatter.format(Math.round(abs))}`
    }
  }

  return `${sign}₹${inrFormatter.format(Math.round(abs))}`
}

export function formatINRCompact(value: number | null | undefined): string {
  return formatINR(value, { compact: true, decimals: 2 })
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '0%'
  }
  const pct = Math.abs(value) <= 1 && value !== 0 ? value * 100 : value
  return `${pct.toFixed(decimals).replace(/\.0+$/, '')}%`
}

export function formatDateIN(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
