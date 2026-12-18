import { ReactNode, useState } from 'react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useApp } from '../state/app';
import { Empty, ErrorBox, Field, Img, Spinner } from '../components/ui';
import ImageUploader from '../components/ImageUploader';

export type FieldDef = {
  key: string; label: string; hint?: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'bool' | 'images' | 'date';
  options?: [string, string][]; categories?: 'product' | 'course'; trainers?: boolean;
  nullable?: boolean; int?: boolean; step?: string; adminOnly?: boolean;
};

type Props = {
  title: string; path: string; fields: FieldDef[]; titleKey: string; defaults: Record<string, any>;
  subtitle?: (r: any) => ReactNode; togglePublish?: boolean; noImage?: boolean; addLabel?: string;
};

export default function Crud({ title, path, fields, titleKey, defaults, subtitle, togglePublish = true, noImage, addLabel = 'Ajouter' }: Props) {
  const { toast, user } = useApp();
  const list = useApi<any[]>(`/admin${path}`);
  const [editing, setEditing] = useState<any | null>(null); // null = liste ; {} = création
  const [busy, setBusy] = useState(false);

  const visible = fields.filter((f) => !(f.adminOnly && user?.role !== 'admin'));
  const cats = useApi<any[]>(visible.some((f) => f.categories) ? `/categories?type=${visible.find((f) => f.categories)!.categories}` : null);
  const trainers = useApi<any[]>(visible.some((f) => f.trainers) ? '/admin/users' : null);

  const clean = (row: any) => {
    const out: any = {};
    for (const f of visible) {
      let v = row[f.key];
      if (f.type === 'number') { v = v === '' || v === null || v === undefined ? (f.nullable ? null : 0) : Number(String(v).replace(',', '.')); if (f.int && v !== null) v = Math.round(v); }
      else if (f.type === 'select' || f.type === 'text' || f.type === 'date') { if (f.nullable && !v) v = null; if (f.type === 'date' && v) v = String(v).slice(0, 10); }
      out[f.key] = v;
    }
    return out;
  };

  const save = async () => {
    setBusy(true);
    try {
      const body = clean(editing);
      editing.id ? await api.patch(`/admin${path}/${editing.id}`, body) : await api.post(`/admin${path}`, body);
      toast('Enregistré.'); setEditing(null); list.reload();
    } catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const remove = async (r: any) => {
    if (!confirm(`Supprimer « ${r[titleKey]} » ? Cette action est définitive.`)) return;
    try { await api.del(`/admin${path}/${r.id}`); toast('Supprimé.'); list.reload(); } catch (e: any) { toast(e.message, 'error'); }
  };
  const toggle = async (r: any) => {
    try { await api.patch(`/admin${path}/${r.id}`, { published: !r.published }); list.reload(); } catch (e: any) { toast(e.message, 'error'); }
  };

  if (editing) {
    const set = (k: string, v: any) => setEditing({ ...editing, [k]: v });
    return (
      <div className="card space-y-4 p-5">
        <div className="flex items-center justify-between"><h2 className="font-display text-xl">{editing.id ? 'Modifier' : addLabel}</h2><button className="text-sm text-bark-500" onClick={() => setEditing(null)}>Annuler</button></div>
        {visible.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            {f.type === 'textarea' ? <textarea className="input" rows={4} value={editing[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === 'bool' ? <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-madder-500" checked={!!editing[f.key]} onChange={(e) => set(f.key, e.target.checked)} /><span className="text-sm">{editing[f.key] ? 'Oui' : 'Non'}</span></label>
              : f.type === 'date' ? <input className="input" type="date" value={(editing[f.key] || '').slice(0, 10)} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === 'images' ? <ImageUploader value={editing[f.key] || []} onChange={(v) => set(f.key, v)} max={10} />
              : f.type === 'select' ? (
                <select className="input" value={editing[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                  {f.categories && <><option value="">— Aucune —</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</>}
                  {f.trainers && <><option value="">— Aucun —</option>{trainers.data?.filter((u) => u.role !== 'client').map((u) => <option key={u.id} value={u.id}>{u.displayName || u.username}</option>)}</>}
                  {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              ) : <input className="input" type="text" inputMode={f.type === 'number' ? 'decimal' : undefined} value={editing[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />}
          </Field>
        ))}
        <button className="btn btn-primary w-full" disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><h2 className="font-display text-xl">{title}</h2><button className="btn btn-primary btn-sm" onClick={() => setEditing({ ...defaults })}>＋ {addLabel}</button></div>
      {list.loading ? <Spinner /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : !list.data?.length ? <Empty title="Rien ici pour l'instant" action={<button className="btn btn-primary" onClick={() => setEditing({ ...defaults })}>{addLabel}</button>} /> : list.data.map((r) => (
        <div key={r.id} className="card flex gap-3 p-3">
          {!noImage && <Img src={r.images?.[0]} seed={r[titleKey]} className="h-16 w-16 shrink-0 rounded-xl" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-bark-900">{r[titleKey]}</p>
            {subtitle && <p className="text-sm text-bark-500">{subtitle(r)}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {togglePublish && 'published' in r && <button className={`badge ${r.published ? 'bg-moss-500/15 text-moss-600' : 'bg-linen-200 text-bark-500'}`} onClick={() => toggle(r)}>{r.published ? '● Publié' : '○ Masqué'}</button>}
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...r })}>Modifier</button>
              <button className="btn btn-danger btn-sm" onClick={() => remove(r)}>Supprimer</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
