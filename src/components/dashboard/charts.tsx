'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const AXIS_STYLE = { fontSize: 11, fill: 'rgb(var(--muted-foreground))' }
const tooltipStyle = {
  background: 'rgb(var(--card))',
  border: '1px solid rgb(var(--border) / 0.16)',
  borderRadius: '12px',
  fontSize: '12px',
  color: 'rgb(var(--foreground))',
  boxShadow: '0 18px 40px -24px rgb(0 0 0 / 0.8)',
}

export function WeeklyProductivityChart({ data }: { data: { label: string; completed: number; created: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="completedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity={0.45} />
            <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent-2))" stopOpacity={0.3} />
            <stop offset="100%" stopColor="rgb(var(--accent-2))" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border) / 0.12)" vertical={false} />
        <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} allowDecimals={false} width={34} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'rgb(var(--border) / 0.2)' }} />
        <Area type="monotone" dataKey="completed" name="Completed" stroke="rgb(var(--accent))" strokeWidth={2} fill="url(#completedFill)" />
        <Area type="monotone" dataKey="created" name="Created" stroke="rgb(var(--accent-2))" strokeWidth={1.6} fill="url(#createdFill)" strokeDasharray="4 3" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function CompletionRing({
  value,
  completed,
  total,
  label = 'completed',
  size = 148,
}: {
  value: number
  completed: number
  total: number
  label?: string
  size?: number
}) {
  const radius = (size - 18) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="rgb(var(--muted))" strokeWidth={9} fill="none" />
        <defs>
          <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgb(var(--accent))" />
            <stop offset="100%" stopColor="rgb(var(--accent-2))" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#ringGradient)"
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{value}%</span>
        <span className="text-[10.5px] text-[rgb(var(--muted-foreground))]">
          {completed}/{total} {label}
        </span>
      </div>
    </div>
  )
}

export function PriorityBarChart({ data }: { data: { priority: string; total: number; completed: number }[] }) {
  const order = ['URGENT', 'HIGH', 'MEDIUM', 'LOW']
  const sorted = [...data].sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority))
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={sorted} margin={{ top: 8, right: 6, left: -20, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border) / 0.12)" vertical={false} />
        <XAxis dataKey="priority" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} allowDecimals={false} width={34} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgb(var(--muted) / 0.4)' }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="total" name="Total" fill="rgb(var(--accent) / 0.45)" radius={[6, 6, 0, 0]} />
        <Bar dataKey="completed" name="Completed" fill="rgb(var(--accent))" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

const PIE_COLORS = ['rgb(var(--accent))', 'rgb(var(--accent-2))', 'rgb(var(--success))', 'rgb(var(--warning))', 'rgb(var(--error))', 'rgb(56 189 248)', 'rgb(244 114 182)']

export function CategoryDonut({ data }: { data: { name: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function TrendLineChart({ data }: { data: { label: string; completed: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border) / 0.12)" vertical={false} />
        <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} allowDecimals={false} width={34} />
        <Tooltip contentStyle={tooltipStyle} />
        <Line type="monotone" dataKey="completed" name="Completed" stroke="rgb(var(--accent))" strokeWidth={2.4} dot={{ r: 3, fill: 'rgb(var(--accent))' }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}
