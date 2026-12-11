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

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>13-Week Cumulative Cash Flow Forecast</CardTitle>
          <p className="mt-0.5 text-xs text-[#9AA6D1]">
            Baseline ongoing projects vs. with new tender, plotted against unused CC/OD limit
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-[#9AA6D1]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22D3EE]" />
            Baseline
          </span>
          <span className="flex items-center gap-1.5 text-[#E8ECFF]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F7B04A]" />
            With New Project
          </span>
          <span className="flex items-center gap-1.5 text-[#F87171]">
            <span className="h-0.5 w-4 bg-[#F87171]" />
            CC/OD Limit ({formatINRCompact(ccOdLine)})
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 16, right: 18, left: 6, bottom: 4 }}>
              <defs>
                <linearGradient id="withProjectFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F7B04A" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#F7B04A" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#26305A" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#9AA6D1"
                tick={{ fill: '#9AA6D1', fontSize: 12 }}
                axisLine={{ stroke: '#26305A' }}
              />
              <YAxis
                stroke="#9AA6D1"
                tick={{ fill: '#9AA6D1', fontSize: 11 }}
                tickFormatter={(v: number) => formatINRCompact(v)}
                axisLine={{ stroke: '#26305A' }}
                width={74}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B1026',
                  borderColor: '#26305A',
                  borderRadius: '10px',
                  color: '#E8ECFF',
                  fontSize: '12px',
                }}
                formatter={(value: number, name: string) => [
                  formatINRCompact(value),
                  name === 'baseline_cash'
                    ? 'Baseline Cash'
                    : name === 'with_project_cash'
                      ? 'With New Project'
                      : name,
                ]}
              />
              <ReferenceLine y={0} stroke="#9AA6D1" strokeOpacity={0.45} />
              <ReferenceLine
                y={ccOdLine}
                stroke="#F87171"
                strokeDasharray="6 4"
                strokeWidth={1.75}
                label={{
                  value: `CC/OD Floor (${formatINRCompact(ccOdLine)})`,
                  fill: '#F87171',
                  fontSize: 11,
                  position: 'insideBottomRight',
                }}
              />
              <Area
                type="monotone"
                dataKey="with_project_cash"
                stroke="#F7B04A"
                strokeWidth={2.5}
                fill="url(#withProjectFill)"
              />
              <Line
                type="monotone"
                dataKey="baseline_cash"
                stroke="#22D3EE"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={false}
              />
              <ReferenceDot
                x={lowestPoint.label}
                y={lowestPoint.with_project_cash}
                r={6}
                fill="#F87171"
                stroke="#0B1026"
                strokeWidth={2}
                label={{
                  value: `Low: ${formatINRCompact(lowestPoint.with_project_cash)} (${lowestPoint.label})`,
                  position: 'top',
                  fill: '#FBBF24',
                  fontSize: 11,
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
