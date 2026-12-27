import { LoginForm } from '@/components/AuthForms';
export const metadata = { title: 'Sign in' };
export default async function Page({ searchParams }) {
  return <div className="page wrap"><LoginForm checkout={(await searchParams).next === 'checkout'} /></div>;
}
