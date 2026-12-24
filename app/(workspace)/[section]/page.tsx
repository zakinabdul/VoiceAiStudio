import Loading from '@/app/(workspace)/loading';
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
  searchParams: Promise<{
    batch?: string;
    source?: string;
    queue?: string;
    record?: string;
    customer?: string;
    lead?: string;
    create?: string;
  }>;
};
export default function SectionPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <SectionContent {...props} />
    </Suspense>
  );
}

async function SectionContent({ params, searchParams }: Props) {
  await io();
  const { section } = await params;
  const query = await searchParams;
  const value = Number(query.batch);
  const batch =
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 100000 &&
    section !== 'settings'
      ? value
      : 1;
  const testsOnly = section === 'calls' && query.source === 'test';
  const data = await getSectionData(section, batch, testsOnly, query);
  if (data && testsOnly) {
    data.title = 'Test calls';
    data.description = 'Booking simulations and imported Sarvam test calls. These are excluded from live call totals.';
  }
  if (!data) notFound();
  return (
    <SectionView
      key={JSON.stringify([section, query])}
      section={section}
      data={data}
    />
  );
}
