/** Facts about the page for search engines. "<" is escaped so shop text can never end the script tag. */
export default function JsonLd({ data }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
