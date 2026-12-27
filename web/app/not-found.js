import Link from 'next/link';
export default function NotFound() {
  return <div className="page wrap narrow"><h1>This page is not here</h1><p className="lead">The product may have been removed from the shop.</p><Link className="btn" href="/shop">See all products</Link></div>;
}
