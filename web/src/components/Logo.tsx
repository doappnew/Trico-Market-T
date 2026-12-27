export default function Logo({ name, light = false, big = false }: { name: string; light?: boolean; big?: boolean }) {
  const size = big ? 72 : 40;
  return (
    <span className="flex items-center gap-2.5">
      <img src={big ? '/logo-192.png' : '/logo-96.png'} width={size} height={size} alt="" className="shrink-0 rounded-full" />
      <span className={`font-display text-[11px] font-semibold leading-tight max-w-[190px] ${light ? 'text-linen-50' : 'text-indigo-800'}`}>{name}</span>
    </span>
  );
}
