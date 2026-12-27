import { PostCard } from '@/components/Posts';
import { read } from '@/lib/api';
import { pageMeta } from '@/lib/seo';
export async function generateMetadata() {
  const posts = await read('/posts');
  return pageMeta({ title: 'Blog: lighting for weddings, festivals and events', description: 'Advice on choosing, renting and putting up mala bulbs, serial sets and floodlights for weddings, festivals and events.', path: '/blog', index: posts?.length !== 0 });
}
export default async function Blog() {
  const posts = await read('/posts');
  return (
    <div className="page wrap"><h1>Blog</h1>
      {posts?.length ? <div className="posts">{posts.map((p) => <PostCard key={p._id} p={p} />)}</div>
        : <p className="notice">{posts ? 'The first posts are on their way.' : 'The blog is not available right now. Please try again shortly.'}</p>}
    </div>
  );
}
