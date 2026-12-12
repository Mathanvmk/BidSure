import type { ReactNode } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceDot,
} from 'recharts'
import { WeeklyCashPoint } from '@/types/bidsure'
import { formatINRCompact } from '@/lib/format'
import { Card } from './ui/primitives'

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
      {swatch}
      {label}
    </span>
  )
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ dataKey: string; value: number }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const get = (k: string) => payload.find((p) => p.dataKey === k)?.value
  const withProject = get('with_project_cash')
  const baseline = get('baseline_cash')
  return (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-[var(--text-primary)]">Week {label?.replace('W', '')}</p>
      {withProject !== undefined && (
        <p className="flex justify-between gap-6 text-[var(--text-secondary)]">
          <span>With new project</span>
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {formatINRCompact(withProject)}
          </span>
        </p>
      )}
      {baseline !== undefined && (
        <p className="flex justify-between gap-6 text-[var(--text-secondary)]">
          <span>Without it</span>
          <span className="tabular-nums">{formatINRCompact(baseline)}</span>
        </p>
      )}
    </div>
  )
}

/** Round axis ticks (e.g. ₹1 Cr steps) instead of awkward values like ₹59.51 L. */
export function niceTicks(min: number, max: number, target = 5): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; ticks.length === 0 || ticks[ticks.length - 1] < max; v += step) {
    ticks.push(Math.round(v))
  }
  return ticks
}

/**
 * 13-week cash position. The chart is the core evidence of the decision, so it shows
 * exactly three things: cash with the project, cash without it, and the two bank lines
 * (the hard CC/OD limit and the 80% "comfort" line used by the safety-buffer rule).
 */
export function CashFlowChart({
  data,
  ccOdHeadroom,
  toolbar,
  title = '13-week cash position',
  subtitle = 'Negative values are funded from your CC/OD line. Stay above the amber line to keep a 20% safety buffer.',
}: {
  data: WeeklyCashPoint[]
  ccOdHeadroom: number
  toolbar?: ReactNode
  title?: string
  subtitle?: string
}) {
  if (!data || data.length === 0) return null

  const lowestPoint = data.reduce(
    (min, cur) => (cur.with_project_cash < min.with_project_cash ? cur : min),
    data[0]
  )
  const ccOdLine = data[0]?.cc_od_limit_line ?? -ccOdHeadroom
  const comfortLine = data[0]?.comfortable_limit_line ?? ccOdLine * 0.8
  const showBankLines = ccOdHeadroom > 0

  const values = data.flatMap((d) => [d.with_project_cash, d.baseline_cash])
  if (showBankLines) values.push(ccOdLine)
  const minVal = Math.min(0, ...values)
  const maxVal = Math.max(0, ...values)
  const pad = (maxVal - minVal) * 0.06 || 1
  const ticks = niceTicks(minVal - pad, maxVal + pad)
  const domain: [number, number] = [ticks[0], ticks[ticks.length - 1]]

  return (
    <Card className="p-5 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
          <p className="mt-0.5 max-w-xl text-xs text-[var(--text-muted)]">{subtitle}</p>
        </div>
        {toolbar}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <LegendItem
          swatch={<span className="h-[3px] w-4 rounded-full bg-[var(--chart-project)]" />}
          label="With new project"
        />
        <LegendItem
          swatch={<span className="w-4 border-t-2 border-dashed border-[var(--chart-baseline)]" />}
          label="Without it"
        />
        {showBankLines && (
          <>
            <LegendItem
              swatch={<span className="w-4 border-t-2 border-dashed border-[var(--status-reassess)]" />}
              label={`Safety line (${formatINRCompact(comfortLine)})`}
            />
            <LegendItem
              swatch={<span className="w-4 border-t-2 border-[var(--status-defer)]" />}
              label={`CC/OD limit (${formatINRCompact(ccOdLine)})`}
            />
          </>
        )}
      </div>

      <div className="mt-3 h-80 w-full" data-testid="cash-flow-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="withProjectFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-project)" stopOpacity={0.16} />
                <stop offset="100%" stopColor="var(--chart-project)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border-subtle)' }}
              tickMargin={8}
            />
            <YAxis
              domain={domain}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              tickFormatter={(v: number) => formatINRCompact(v)}
              tickLine={false}
              axisLine={false}
              width={72}
              ticks={ticks}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: 'var(--border-strong)', strokeDasharray: '3 3' }}
            />
            <ReferenceLine y={0} stroke="var(--border-strong)" />
            {showBankLines && (
              <ReferenceLine
                y={comfortLine}
                stroke="var(--status-reassess)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
              />
            )}
            {showBankLines && (
              <ReferenceLine y={ccOdLine} stroke="var(--status-defer)" strokeWidth={1.5} />
            )}
            <Area
              type="monotone"
              dataKey="with_project_cash"
              stroke="var(--chart-project)"
              strokeWidth={2.5}
              fill="url(#withProjectFill)"
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
            <Line
              type="monotone"
              dataKey="baseline_cash"
              stroke="var(--chart-baseline)"
              strokeWidth={1.75}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
            />
            <ReferenceDot
              x={lowestPoint.label}
              y={lowestPoint.with_project_cash}
              r={5}
              fill="var(--chart-project)"
              stroke="var(--bg-surface)"
              strokeWidth={2}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
