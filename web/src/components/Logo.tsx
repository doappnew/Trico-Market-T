export default function Logo({ name, light = false }: { name: string; light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg width="34" height="34" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="14" fill="#1f2a44" />
        {[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => (
          <rect key={`${i}${j}`} x={12 + j * 14} y={12 + i * 14} width="12" height="12" fill={(i + j) % 2 ? '#d4a03a' : '#b4472b'} />
        )))}
      </svg>
      <span className={`font-display text-xl font-semibold leading-none ${light ? 'text-linen-50' : 'text-indigo-800'}`}>{name}</span>
    </span>
  );
}
