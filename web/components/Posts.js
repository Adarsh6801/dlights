import Link from 'next/link';
export const postDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

export function PostCard({ p }) {
  return (
    <Link href={`/blog/${p.slug}`} className="post">
      {p.image && <div className="tile"><img className="art" src={p.image} alt="" loading="lazy" /></div>}
      <time dateTime={p.publishedAt}>{postDate(p.publishedAt)}</time>
      <h3>{p.title}</h3>
      {p.summary && <p>{p.summary}</p>}
    </Link>
  );
}

const bold = (s) => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x));
/** Plain text with ## headings, - lists and **bold**. Never treated as HTML. */
export function Body({ text }) {
  return text.replace(/\r/g, '').split(/\n{2,}/).map((b, i) => {
    const lines = b.trim().split('\n');
    if (!lines[0]) return null;
    if (lines[0].startsWith('## ')) return <div key={i}><h2>{lines[0].slice(3)}</h2>{lines.length > 1 && <p>{bold(lines.slice(1).join('\n'))}</p>}</div>;
    if (lines.every((l) => /^[-*] /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{bold(l.slice(2))}</li>)}</ul>;
    return <p key={i}>{bold(lines.join('\n'))}</p>;
  });
}
