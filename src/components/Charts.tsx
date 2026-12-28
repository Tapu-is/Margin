import type { CSSProperties, ReactNode } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import type {
  AccuracySeriesPoint,
  ScoreSeriesPoint,
  SubjectProgressionPoint,
  SubjectProgressionSeries,
} from '../lib/metrics'

const AXIS_TICK = { fill: '#A7B8BE', fontSize: 12 }
const GRID_STROKE = '#2A4450'

export interface ChartTable {
  columns: string[]
  rows: Array<Array<string | number>>
}

interface ChartFrameProps {
  title: string
  subtitle?: string
  legend?: ReactNode
  table?: ChartTable
  note?: string
  children: ReactNode
}

export function ChartFrame({ title, subtitle, legend, table, note, children }: ChartFrameProps) {
  return (
    <section className="panel chart-frame" aria-label={title}>
      <div className="panel-head" style={legend ? { marginBottom: 10 } : undefined}>
        <div>
          <h2 className="panel-title">{title}</h2>
          {subtitle && <p className="panel-sub">{subtitle}</p>}
        </div>
      </div>
      {legend && <div className="chart-legend">{legend}</div>}
      {children}
      {note && <p className="chart-note">{note}</p>}
      {table && table.rows.length > 0 && (
        <details className="chart-data">
          <summary>View chart data</summary>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {table.columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  )
}

interface LineTooltipEntry {
  name?: string
  value?: number | string | null
  color?: string
  payload?: {
    title?: string
    label?: string
  }
}

function ScoreTooltip({ active, payload }: { active?: boolean; payload?: LineTooltipEntry[] }) {
  if (!active || !payload || payload.length === 0) return null
  const title = payload[0]?.payload?.title ?? payload[0]?.payload?.label ?? ''
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{title}</div>
      {payload.map((entry) => (
        <div className="chart-tooltip-row" key={entry.name}>
          <span>
            <span className="chart-tooltip-swatch" style={{ background: entry.color ?? '#7AA7FF' }} />
            {entry.name}
          </span>
          <strong>{typeof entry.value === 'number' ? `${entry.value.toFixed(1)}%` : '—'}</strong>
        </div>
      ))}
    </div>
  )
}

interface ScoreChartProps {
  data: ScoreSeriesPoint[]
  showRolling?: boolean
}

/** Percentage line for each paper, with an optional rolling three-paper average. */
export function ScoreChart({ data, showRolling = true }: ScoreChartProps) {
  if (data.length === 0) return null
  const first = data[0]
  const last = data[data.length - 1]
  return (
    <div
      className="chart-box"
      role="img"
      aria-label={`Line chart of paper scores from ${first?.label ?? ''} to ${last?.label ?? ''}${showRolling ? ', with a three-paper rolling average' : ''}. Use “View chart data” for the table.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 14, bottom: 2, left: -16 }}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 5" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            tick={AXIS_TICK}
            tickMargin={8}
            minTickGap={18}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(value) => `${Number(value)}%`}
            width={46}
          />
          <Tooltip
            content={<ScoreTooltip />}
            cursor={{ stroke: '#3B5B69', strokeWidth: 1, strokeDasharray: '3 4' }}
          />
          <Line
            type="monotone"
            dataKey="pct"
            name="Paper score"
            stroke="#7AA7FF"
            strokeWidth={2.6}
            dot={{ r: 3.5, fill: '#7AA7FF', stroke: '#0F2029', strokeWidth: 2 }}
            activeDot={{ r: 5, fill: '#7AA7FF', stroke: '#0C1820', strokeWidth: 2 }}
            isAnimationActive={false}
          />
          {showRolling && (
            <Line
              type="monotone"
              dataKey="rolling"
              name="3-paper average"
              stroke="#F4D35E"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, fill: '#F4D35E', stroke: '#0C1820', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

interface SubjectChartProps {
  series: SubjectProgressionSeries[]
  data: SubjectProgressionPoint[]
}

/** One line per subject; a paper only plots a subject if that paper had a section for it. */
export function SubjectProgressionChart({ series, data }: SubjectChartProps) {
  if (series.length === 0 || data.length === 0) return null
  return (
    <div
      className="chart-box"
      role="img"
      aria-label={`Line chart of subject percentages across ${data.length} papers. Use “View chart data” for the table.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 14, bottom: 2, left: -16 }}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 5" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            tick={AXIS_TICK}
            tickMargin={8}
            minTickGap={18}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(value) => `${Number(value)}%`}
            width={46}
          />
          <Tooltip
            content={<ScoreTooltip />}
            cursor={{ stroke: '#3B5B69', strokeWidth: 1, strokeDasharray: '3 4' }}
          />
          {series.map((entry) => (
            <Line
              key={entry.key}
              type="monotone"
              dataKey={entry.key}
              name={entry.label}
              stroke={entry.color}
              strokeWidth={2.2}
              connectNulls={false}
              dot={{ r: 2.5, fill: entry.color, stroke: '#0F2029', strokeWidth: 1.5 }}
              activeDot={{ r: 4.5, fill: entry.color, stroke: '#0C1820', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

interface AccuracyTooltipEntry {
  payload?: AccuracySeriesPoint
}

function AccuracyTooltip({ active, payload }: { active?: boolean; payload?: AccuracyTooltipEntry[] }) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{point.title}</div>
      <div className="chart-tooltip-row">
        <span>Accuracy</span>
        <strong>{point.accuracy.toFixed(1)}%</strong>
      </div>
      <div className="chart-tooltip-row">
        <span>Attempt rate</span>
        <strong>{point.attemptRate.toFixed(1)}%</strong>
      </div>
      <div className="chart-tooltip-row">
        <span>Attempted</span>
        <strong>
          {point.attempted} of {point.questions}
        </strong>
      </div>
      <div className="chart-tooltip-row">
        <span>Correct</span>
        <strong>{point.correct}</strong>
      </div>
    </div>
  )
}

/** Each point is one paper: x = share of questions attempted, y = accuracy on attempted questions. */
export function AccuracyScatter({ data }: { data: AccuracySeriesPoint[] }) {
  if (data.length === 0) return null
  return (
    <div
      className="chart-box chart-box--short"
      role="img"
      aria-label={`Scatter plot of accuracy against attempt rate for ${data.length} papers with question counts. Use “View chart data” for the table.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 16, bottom: 10, left: -16 }}>
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="2 5" />
          <XAxis
            type="number"
            dataKey="attemptRate"
            name="Attempt rate"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            tick={AXIS_TICK}
            tickMargin={8}
            tickFormatter={(value) => `${Number(value)}%`}
          />
          <YAxis
            type="number"
            dataKey="accuracy"
            name="Accuracy"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(value) => `${Number(value)}%`}
            width={46}
          />
          <ZAxis range={[78, 78]} />
          <ReferenceLine x={70} stroke="#3B5B69" strokeDasharray="4 4" />
          <ReferenceLine y={75} stroke="#3B5B69" strokeDasharray="4 4" />
          <Tooltip
            content={<AccuracyTooltip />}
            cursor={{ strokeDasharray: '3 3', stroke: '#3B5B69' }}
          />
          <Scatter
            name="Paper"
            data={data}
            fill="#F4D35E"
            stroke="#0C1820"
            strokeWidth={1.5}
            isAnimationActive={false}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components
export function legendDotStyle(color: string): CSSProperties {
  return { '--lc': color } as CSSProperties
}
