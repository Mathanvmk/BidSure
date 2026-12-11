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
import { Card, CardHeader, CardTitle, CardContent } from './ui/primitives'

export function CashFlowChart({
  data,
  ccOdHeadroom,
}: {
  data: WeeklyCashPoint[]
  ccOdHeadroom: number
}) {
  if (!data || data.length === 0) return null

  const lowestPoint = data.reduce(
    (min, cur) => (cur.with_project_cash < min.with_project_cash ? cur : min),
    data[0]
  )
  const ccOdLine = data[0]?.cc_od_limit_line ?? -ccOdHeadroom
  const lowNearRight = lowestPoint.week >= 10

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>13-Week Cash Position</CardTitle>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            See how your cash position changes over the next 13 weeks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--chart-baseline)]" />
            Current portfolio
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
            With new project
          </span>
          <span className="flex items-center gap-1.5 text-[var(--status-defer)]">
            <span className="h-0.5 w-4 bg-[var(--status-defer)]" />
            CC/OD floor ({formatINRCompact(ccOdLine)})
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 24, right: 32, left: 8, bottom: 10 }}>
              <defs>
                <linearGradient id="withProjectFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="var(--text-muted)"
                tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                axisLine={{ stroke: 'var(--border-subtle)' }}
              />
              <YAxis
                stroke="var(--text-muted)"
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                tickFormatter={(v: number) => formatINRCompact(v)}
                axisLine={{ stroke: 'var(--border-subtle)' }}
                width={76}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  borderRadius: '12px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  boxShadow: 'var(--shadow-card)',
                }}
                formatter={(value: number, name: string) => [
                  formatINRCompact(value),
                  name === 'baseline_cash'
                    ? 'Current portfolio'
                    : name === 'with_project_cash'
                      ? 'With new project'
                      : name,
                ]}
              />
              <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.35} />
              <ReferenceLine
                y={ccOdLine}
                stroke="var(--status-defer)"
                strokeDasharray="6 4"
                strokeWidth={1.75}
                label={{
                  value: `CC/OD Floor (${formatINRCompact(ccOdLine)})`,
                  fill: 'var(--status-defer)',
                  fontSize: 11,
                  position: 'insideBottomLeft',
                  dy: -4,
                }}
              />
              <Area
                type="monotone"
                dataKey="with_project_cash"
                stroke="var(--accent)"
                strokeWidth={2.5}
                fill="url(#withProjectFill)"
              />
              <Line
                type="monotone"
                dataKey="baseline_cash"
                stroke="var(--chart-baseline)"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={false}
              />
              <ReferenceDot
                x={lowestPoint.label}
                y={lowestPoint.with_project_cash}
                r={5.5}
                fill="var(--status-defer)"
                stroke="var(--bg-surface)"
                strokeWidth={2}
                label={{
                  value: `Low: ${formatINRCompact(lowestPoint.with_project_cash)} (${lowestPoint.label})`,
                  position: lowNearRight ? 'top' : 'top',
                  dx: lowNearRight ? -38 : 0,
                  dy: -6,
                  fill: 'var(--status-reassess)',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
