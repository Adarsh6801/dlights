'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAccount } from './Account';
import { send } from '@/lib/shop';

const PERSON = ['Aadhaar', 'Driving licence', 'PAN card', 'Voter ID', 'Passport', 'Other'];
const COMPANY = ['GST certificate', 'Company registration', ...PERSON];

function useAuth(path, checkout) {
  const { setUser } = useAccount();
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e, body) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      setUser(await send(path, body));
      router.push(checkout ? '/checkout' : '/account');
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return { error, busy, submit, setError };
}
const suffix = (checkout) => (checkout ? '?next=checkout' : '');

export function LoginForm({ checkout }) {
  const { error, busy, submit } = useAuth('/account/login', checkout);
  return (
    <form className="form auth" onSubmit={(e) => submit(e, Object.fromEntries(new FormData(e.currentTarget)))}>
      <h1>Sign in</h1>
      {checkout && <p className="lead">Sign in to place your order. Your cart is saved.</p>}
      <label>Email<input id="email" name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input id="password" name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="bad" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <p>New here? <Link href={'/register' + suffix(checkout)}>Create an account</Link></p>
      <p className="small">Forgot your password? Ask the shop to set a new one.</p>
    </form>
  );
}

export function RegisterForm({ checkout }) {
  const { error, busy, submit, setError } = useAuth('/account/register', checkout);
  const [type, setType] = useState('individual');
  const company = type === 'company';
  const go = (e) => {
    const body = new FormData(e.currentTarget);
    if (body.get('document')?.size > 10 * 1024 * 1024) { e.preventDefault(); setError('The document must be under 10 MB.'); return; }
    submit(e, body);
  };
  return (
    <form className="form auth" onSubmit={go}>
      <h1>Create an account</h1>
      <fieldset className="switch">
        <legend>Who is this account for?</legend>
        <label><input type="radio" name="type" value="individual" checked={!company} onChange={() => setType('individual')} /><span><b>Individual</b>For yourself</span></label>
        <label><input type="radio" name="type" value="company" checked={company} onChange={() => setType('company')} /><span><b>Company</b>For a business</span></label>
      </fieldset>
      {company && <label>Company name<input id="company" name="company" autoComplete="organization" required minLength={2} maxLength={120} /></label>}
      <label>{company ? 'Contact person' : 'Full name'}<input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} /></label>
      <label>{company ? 'Company email' : 'Email'}<input id="email" name="email" type="email" autoComplete="email" required maxLength={200} /></label>
      <label>{company ? 'Contact phone number' : 'Phone number'}<input id="phone" name="phone" type="tel" autoComplete="tel" required maxLength={18} /></label>
      <label>Document type<select key={type} id="documentType" name="documentType" required defaultValue=""><option value="" disabled>Choose one</option>{(company ? COMPANY : PERSON).map((d) => <option key={d}>{d}</option>)}</select></label>
      <label>{company ? 'Company or contact person document' : 'Your document'}<input id="document" name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required />
        <span className="small">Photo or PDF, up to 10 MB. Only the shop can see it. For Aadhaar, a masked copy is fine.</span></label>
      <label>Password<input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /><span className="small">At least 8 characters.</span></label>
      {error && <p className="bad" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      <p>Already registered? <Link href={'/login' + suffix(checkout)}>Sign in</Link></p>
    </form>
  );
}
