"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { formatEUR } from "@/lib/money";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--card-foreground)",
  fontSize: 12,
};

export function CategoryDonut({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">No expenses this month.</p>;
  return (
    <div className="h-72" role="img" aria-label="Expense categories">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none" isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => formatEUR(Number(value))} contentStyle={tooltipStyle} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function YearBars({ data }: { data: { label: string; Income: number; Expenses: number; Savings: number }[] }) {
  return (
    <div className="h-80" role="img" aria-label="Income, expenses, and savings by month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => formatEUR(Number(value))} width={80} />
          <Tooltip formatter={(value) => formatEUR(Number(value))} contentStyle={tooltipStyle} />
          <Legend />
          <Bar dataKey="Income" fill="var(--chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="Expenses" fill="var(--chart-2)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="Savings" fill="var(--chart-5)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GroceryLine({ data }: { data: { label: string; Grocery: number }[] }) {
  return (
    <div className="h-72" role="img" aria-label="Grocery spending by month">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(value) => formatEUR(Number(value))} width={72} />
          <Tooltip formatter={(value) => formatEUR(Number(value))} contentStyle={tooltipStyle} />
          <Line type="monotone" dataKey="Grocery" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3, fill: "var(--chart-1)" }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
