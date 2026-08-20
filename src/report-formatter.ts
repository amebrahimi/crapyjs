import { byCrapDescending } from './metric-order.js'
import type { MethodMetric } from './crap-analyzer.js'

/** The metric columns the report prints. */
export type ReportRow = Pick<MethodMetric, 'name' | 'file' | 'complexity' | 'coveragePercent' | 'crapScore'>

interface Column {
  header: string
  width: number
  align: 'left' | 'right'
}

const COLUMNS: readonly Column[] = [
  { header: 'Function', width: 30, align: 'left' },
  { header: 'File', width: 40, align: 'left' },
  { header: 'CC', width: 4, align: 'right' },
  { header: 'Cov%', width: 7, align: 'right' },
  { header: 'CRAP', width: 8, align: 'right' }
]

/**
 * Renders metrics as a table, worst score first and unknown scores last.
 *
 * @param entries method metrics; the caller's array is left untouched
 * @returns the report, newline terminated
 */
export function formatReport (entries: readonly ReportRow[]): string {
  const header = row(COLUMNS.map((column) => column.header))
  const lines = ['CRAP Report', '===========', header, '-'.repeat(header.length)]

  for (const entry of [...entries].sort(byCrapDescending)) {
    lines.push(row([
      entry.name,
      entry.file,
      String(entry.complexity),
      formatCoverage(entry.coveragePercent),
      formatCrap(entry.crapScore)
    ]))
  }

  return lines.join('\n') + '\n'
}

function row (cells: readonly string[]): string {
  return cells
    .map((cell, index) => fit(cell, COLUMNS[index] as Column))
    .join(' ')
}

/** Pads to the column width; overlong names lose their tail and paths their head. */
function fit (text: string, column: Column): string {
  if (text.length <= column.width) {
    return column.align === 'left' ? text.padEnd(column.width) : text.padStart(column.width)
  }
  if (column.align === 'left' && column.header === 'File') {
    return '...' + text.slice(text.length - (column.width - 3))
  }
  return text.slice(0, column.width - 3) + '...'
}

function formatCoverage (coveragePercent: number | null | undefined): string {
  if (coveragePercent === null || coveragePercent === undefined) {
    return 'N/A'
  }
  return `${coveragePercent.toFixed(1)}%`
}

function formatCrap (crapScore: number | null | undefined): string {
  if (crapScore === null || crapScore === undefined) {
    return 'N/A'
  }
  return crapScore.toFixed(1)
}
