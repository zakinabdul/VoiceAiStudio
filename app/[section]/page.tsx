import { notFound } from 'next/navigation';
import { io } from 'next/cache';
import { Suspense } from 'react';
import SectionView from '@/components/dashboard/section-view';
import { getSectionData } from '@/lib/dashboard/sections';

export function generateStaticParams() {
  return [
    'calls',
    'customers',
    'leads',
    'follow-ups',
    'agents',
    'analytics',
    'settings',
  ].map((section) => ({ section }));
}

type Props = {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ batch?: string; source?: string }>;
};
export default function SectionPage(props: Props) {
  return (
    <Suspense
      fallback={<div className="route-loading">Loading your workspace…</div>}
    >
      <SectionContent {...props} />
    </Suspense>
  );
}

async function SectionContent({ params, searchParams }: Props) {
  await io();
  const { section } = await params;
  const value = Number((await searchParams).batch);
  const batch =
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 100000 &&
    section !== 'settings'
      ? value
      : 1;
  const testsOnly =
    section === 'calls' && (await searchParams).source === 'test';
  const data = await getSectionData(section, batch, testsOnly);
  if (data && testsOnly) {
    data.title = 'Test calls';
    data.description = 'Calls imported from Sarvam Test Agent.';
  }
  if (!data) notFound();
  return (
    <SectionView
      key={section + batch + String(testsOnly)}
      section={section}
      data={data}
    />
  );
}
