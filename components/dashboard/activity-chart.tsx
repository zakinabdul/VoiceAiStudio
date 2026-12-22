'use client';
import type { DashboardData } from '@/lib/dashboard/data';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
export default function ActivityChart({
  activity,
}: {
  activity: DashboardData['activity'];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={activity}
        margin={{ top: 12, right: 8, left: -20, bottom: 0 }}
      >
        <defs>
          <linearGradient id="incomingFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6454df" stopOpacity={0.17} />
            <stop offset="100%" stopColor="#6454df" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="#edf0ee"
          strokeDasharray="3 5"
        />
        <XAxis
          dataKey="day"
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#929b98', fontSize: 11 }}
          dy={10}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          tick={{ fill: '#929b98', fontSize: 11 }}
        />
        <Tooltip
          contentStyle={{
            border: '1px solid #e8edeb',
            borderRadius: 9,
            boxShadow: '0 5px 18px #102b2414',
            fontSize: 12,
          }}
        />
        <Area
          isAnimationActive={false}
          type="monotone"
          dataKey="incoming"
          name="Total calls"
          stroke="#6454df"
          strokeWidth={2.4}
          fill="url(#incomingFill)"
          activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
        />
        <Area
          isAnimationActive={false}
          type="monotone"
          dataKey="answered"
          name="Answered"
          stroke="#20aa99"
          strokeWidth={1.8}
          fill="transparent"
          activeDot={{ r: 3, strokeWidth: 2, fill: '#fff' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
