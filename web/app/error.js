'use client';
export default function Error({ retry }) {
  return <div className="page wrap narrow"><h1>The shop is not responding</h1><p className="lead">Please try again in a moment.</p><button type="button" className="btn" onClick={() => retry()}>Try again</button></div>;
}
