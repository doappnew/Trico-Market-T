import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../state/app';

/** Téléverse des photos (JPEG/PNG/WebP) et renvoie leurs URLs. */
export default function ImageUploader({ value, onChange, max = 6, label = 'Ajouter des photos' }: { value: string[]; onChange: (v: string[]) => void; max?: number; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, max - value.length);
    setBusy(true);
    try { const up = await api.upload(list); onChange([...value, ...up.map((u) => u.url)]); }
    catch (e: any) { toast(e.message, 'error'); } finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((u, i) => (
          <div key={u} className="relative h-20 w-20 overflow-hidden rounded-xl border border-linen-300">
            {i === 0 && value.length > 1 && <span className="absolute bottom-0 left-0 right-0 bg-indigo-900/80 py-0.5 text-center text-[10px] text-white">Principale</span>}
            {i > 0 && <button type="button" onClick={() => onChange([u, ...value.filter((x) => x !== u)])} className="absolute bottom-0 left-0 right-0 bg-white/90 py-0.5 text-center text-[10px] text-indigo-800">★ Principale</button>}
            <img src={u} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => onChange(value.filter((x) => x !== u))} className="absolute right-0.5 top-0.5 grid h-6 w-6 place-items-center rounded-full bg-indigo-900/80 text-white" aria-label="Retirer">×</button>
          </div>
        ))}
        {value.length < max && (
          <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="grid h-20 w-20 place-items-center rounded-xl border-2 border-dashed border-linen-300 bg-white text-center text-xs text-bark-500">{busy ? '…' : `＋ ${label.split(' ')[0]}`}</button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => pick(e.target.files)} />
      <p className="mt-1 text-xs text-bark-500">JPEG, PNG ou WebP · 5 Mo maximum par photo · {max} photos maximum</p>
    </div>
  );
}
