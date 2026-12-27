import { RegisterForm } from '@/components/AuthForms';
import { privatePage } from '@/lib/seo';
export const metadata = privatePage('Create an account');
export default async function Page({ searchParams }) {
  return <div className="page wrap"><RegisterForm checkout={(await searchParams).next === 'checkout'} /></div>;
}
