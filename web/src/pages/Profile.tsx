import { TestReceive } from '../components/TestReceive'; // TEST-RECEIVE (testnet)
import LangSwitch from '../components/LangSwitch';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../state/app';
import { useApi } from '../lib/useApi';
import { api } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Empty, Field, PageHead, Spinner } from '../components/ui';

export function Profile() {
  const { user, setUser, logout, toast } = useApp();
  const [f, setF] = useState({ displayName: '', phone: '', city: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) setF({ displayName: user.displayName || '', phone: user.phone || '', city: user.city || '' }); }, [user]);
  if (!user) return null;
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.patch('/me', f); setUser(r.user); toast('Profil enregistré.'); } catch (err: any) { toast(err.message, 'error'); } finally { setBusy(false); }
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <PageHead title="Profil" />
      <div className="container-x max-w-xl space-y-4 pb-10">
        <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm"><span className="text-sm font-semibold text-bark-700">Langue / Language</span><LangSwitch /></div>
        <div className="card flex items-center gap-4 p-5">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-indigo-800 font-display text-2xl text-linen-50">{user.username[0]?.toUpperCase()}</span>
          <div><p className="font-display text-xl">@{user.username}</p><p className="text-sm text-bark-500">Compte Pi · {user.role === 'admin' ? 'Administrateur' : user.role === 'trainer' ? 'Formateur' : 'Client'}</p></div>
        </div>
        <TestReceive /> {/* TEST-RECEIVE (testnet) */}
        <form onSubmit={save} className="card space-y-4 p-5">
          <Field label="Nom affiché"><input className="input" value={f.displayName} onChange={set('displayName')} maxLength={80} /></Field>
          <Field label="Téléphone"><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Ville"><input className="input" value={f.city} onChange={set('city')} /></Field>
          <button className="btn btn-primary w-full" disabled={busy}>Enregistrer</button>
        </form>
        <div className="grid gap-2">
          <Link to="/activities" className="btn btn-ghost">Mes activités</Link>
          <Link to="/notifications" className="btn btn-ghost">Notifications</Link>
          {(user.role === 'admin' || user.role === 'trainer') && <Link to="/admin" className="btn btn-dark">Administration</Link>}
          <button className="btn btn-danger" onClick={logout}>Se déconnecter</button>
        </div>
      </div>
    </>
  );
}

export function Notifications() {
  const { refreshUnread } = useApp();
  const nav = useNavigate();
  const n = useApi<{ items: any[]; unread: number }>('/notifications');
  const open = async (x: any) => {
    if (!x.read) { await api.post('/notifications/read', { ids: [x.id] }).catch(() => {}); refreshUnread(); }
    if (x.link) nav(x.link.startsWith('/admin') ? x.link : x.link);
  };
  const all = async () => { await api.post('/notifications/read', {}); n.reload(); refreshUnread(); };
  return (
    <>
      <PageHead title="Notifications">{!!n.data?.unread && <button className="btn btn-ghost btn-sm" onClick={all}>Tout marquer lu</button>}</PageHead>
      <div className="container-x pb-10">
        {n.loading ? <Spinner /> : !n.data?.items.length ? <Empty title="Aucune notification" /> : (
          <ul className="card divide-y divide-linen-200">{n.data.items.map((x) => (
            <li key={x.id}><button onClick={() => open(x)} className={`flex w-full items-start gap-3 p-4 text-left hover:bg-linen-100 ${x.read ? '' : 'bg-ochre-400/10'}`}>
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${x.read ? 'bg-transparent' : 'bg-madder-500'}`} />
              <span className="min-w-0 flex-1"><span className="block font-medium">{x.title}</span>{x.body && <span className="block text-sm text-bark-500">{x.body}</span>}<span className="text-xs text-bark-500">{fmtDateTime(x.createdAt)}</span></span>
            </button></li>
          ))}</ul>
        )}
      </div>
    </>
  );
}
