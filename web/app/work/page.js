import Link from 'next/link';
import Works from '@/components/Works';
import { read } from '@/lib/api';
import { inCity, pageMeta } from '@/lib/seo';

const KINDS = { house: 'Houses', function: 'Functions', other: 'Other places' };

export async function generateMetadata() {
  const [works, shop] = await Promise.all([read('/works'), read('/settings')]);
  return pageMeta({
    title: `Our work: houses and functions we have lit${inCity(shop)}`,
    description: `Photos of houses, weddings and functions${inCity(shop)} decorated with our serial bulbs, mala bulbs and lights.`,
    path: '/work', image: works?.[0]?.photos[0], index: works?.length !== 0,
  });
}

export default async function Work({ searchParams }) {
  const [works, { type }] = await Promise.all([read('/works'), searchParams]);
  const kinds = Object.keys(KINDS).filter((k) => works?.some((w) => w.kind === k));
  const now = kinds.includes(type) ? type : '';
  const chip = (k, label) => <Link key={k} href={k ? `/work?type=${k}` : '/work'} aria-current={k === now ? 'true' : undefined} scroll={false}>{label}</Link>;
  return (
    <div className="page wrap">
      <h1>Our work</h1>
      <p className="lead">Houses and functions we have decorated with lights.</p>
      {kinds.length > 1 && <div className="chips" role="group" aria-label="Type of place">{chip('', 'All')}{kinds.map((k) => chip(k, KINDS[k]))}</div>}
      {works?.length ? <Works works={now ? works.filter((w) => w.kind === now) : works} />
        : <p className="notice">{works ? 'Photos of our work are on their way.' : 'The photos are not available right now. Please try again shortly.'}</p>}
    </div>
  );
}
