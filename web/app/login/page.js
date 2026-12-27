import { LoginForm } from '@/components/AuthForms';
import { privatePage } from '@/lib/seo';
export const metadata = privatePage('Sign in');
export default async function Page({ searchParams }) {
  return <div className="page wrap"><LoginForm checkout={(await searchParams).next === 'checkout'} /></div>;
}
