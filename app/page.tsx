import Dashboard from '@/components/dashboard/dashboard';
import { getDashboardData } from '@/lib/dashboard/data';
import { io } from 'next/cache';
import { Suspense } from 'react';

export default function Home({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  return <Suspense fallback={<div className="route-loading">Loading your workspace…</div>}><DashboardContent searchParams={searchParams} /></Suspense>;
}

async function DashboardContent({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await io();
  const { range } = await searchParams;
  const data = await getDashboardData(range);
  return <Dashboard data={data} />;
}
