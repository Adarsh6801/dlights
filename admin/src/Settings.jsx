import { useEffect, useState } from 'react';
import { api } from './api.js';
import { Photo } from './ui.jsx';

export default function Settings() {
  const [s, setS] = useState(null);
  const [note, setNote] = useState('');
  const [pass, setPass] = useState('');
  useEffect(() => { fetch('/api/settings').then((r) => r.json()).then(setS, () => setNote('Could not load the shop details.')); }, []);
  if (!s) return <p>{note}</p>;
  const field = (k, label, extra) => <label>{label}<input id={k} value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: e.target.value })} {...extra} /></label>;
  const save = async (e) => {
    e.preventDefault();
    const { shopName, phone, whatsapp, address, city = '', hours, gstin = '', email = '', ownerName = '', ownerRole = '', ownerAbout = '', ownerPhoto = '' } = s;
    try { setS(await api('/settings', { method: 'PUT', body: { shopName, phone, whatsapp, address, city, hours, gstin, email, ownerName, ownerRole, ownerAbout, ownerPhoto, courierFee: Number(s.courierFee) } })); setNote('Saved.'); }
    catch (err) { setNote(err.message); }
  };
  const password = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    try { await api('/password', { method: 'POST', body: Object.fromEntries(new FormData(form)) }); form.reset(); setPass('Password changed.'); }
    catch (err) { setPass(err.message); }
  };
  return (
    <div className="edit">
      <h1>Shop details</h1>
      <form onSubmit={save}><section>
        {field('shopName', 'Shop name', { required: true, maxLength: 60 })}{field('courierFee', 'Courier charge per order (₹)', { type: 'number', min: 0, step: 1, required: true })}
        {field('phone', 'Phone', { maxLength: 20 })}{field('whatsapp', 'WhatsApp number', { maxLength: 20 })}
        {field('email', 'Email', { type: 'email', maxLength: 200 })}{field('address', 'Address', { maxLength: 300 })}{field('city', 'Town or city, shown in Google results', { maxLength: 60 })}{field('hours', 'Opening hours', { maxLength: 120 })}{field('gstin', 'GSTIN, shown on invoices', { maxLength: 15 })}
      </section><section>
        <h2>Owner</h2>
        <p className="full hint">Shown on the home and About pages once the name is filled in.</p>
        {field('ownerName', 'Owner name', { maxLength: 80 })}{field('ownerRole', 'Role, for example Owner', { maxLength: 80 })}
        <label className="full">About the owner<textarea id="ownerAbout" rows={5} maxLength={2000} value={s.ownerAbout ?? ''} onChange={(e) => setS({ ...s, ownerAbout: e.target.value })} /></label>
        <Photo image={s.ownerPhoto} onChange={(ownerPhoto) => setS((x) => ({ ...x, ownerPhoto }))} />
        <div className="actions full"><button>Save details</button><span role="status">{note}</span></div>
      </section></form>
      <form onSubmit={password}><section>
        <h2>Change password</h2>
        <label>Current password<input id="current" name="current" type="password" autoComplete="current-password" required /></label>
        <label>New password<input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required /></label>
        <div className="actions full"><button>Change password</button><span role="status">{pass}</span></div>
      </section></form>
    </div>
  );
}
