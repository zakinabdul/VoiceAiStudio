import { notFound } from 'next/navigation';
import { io } from 'next/cache';
import { Suspense } from 'react';
import SectionView from '@/components/dashboard/section-view';
import { getSectionData } from '@/lib/dashboard/sections';

export function generateStaticParams() {
  return ['calls', 'customers', 'leads', 'follow-ups', 'agents', 'analytics', 'settings'].map((section) => ({ section }));
}

export default function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<div className="route-loading">Loading your workspace…</div>}><SectionContent params={params} /></Suspense>;
}

async function SectionContent({ params }: { params: Promise<{ section: string }> }) {
  await io();
  const { section } = await params;
  const data = await getSectionData(section);
  if (!data) notFound();
  return <SectionView section={section} data={data} />;
}
