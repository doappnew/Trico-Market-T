import { useId } from 'react';

const PALETTES: [string, string, string][] = [
  ['#1f2a44', '#d4a03a', '#f6f0e4'], ['#b4472b', '#f6f0e4', '#3b2f2a'], ['#5d6b45', '#e8c274', '#f6f0e4'],
  ['#2a3b5f', '#cf6a4a', '#f6f0e4'], ['#3b2f2a', '#d4a03a', '#b4472b'], ['#963821', '#e8c274', '#1f2a44'],
];
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };

/** Motif de tissage généré (armure toile, sergé, chevrons, rayures), déterministe à partir d'un texte. */
export default function TextileArt({ seed = 'tm', variant, className = '', rounded = true }: { seed?: string; variant?: 'plain' | 'twill' | 'diamond' | 'stripes'; className?: string; rounded?: boolean }) {
  const id = useId().replace(/:/g, '');
  const h = hash(seed);
  const [a, b, c] = PALETTES[h % PALETTES.length];
  const v = variant || (['plain', 'twill', 'diamond', 'stripes'] as const)[(h >> 3) % 4];
  const N = 8, S = 6;
  const cells: JSX.Element[] = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    let warpUp: boolean;
    if (v === 'plain') warpUp = (i + j) % 2 === 0;
    else if (v === 'twill') warpUp = (i + j) % 4 < 2;
    else if (v === 'diamond') warpUp = (Math.abs(i - 3.5) + Math.abs(j - 3.5)) % 3 < 1.5;
    else warpUp = j % 4 < 2 ? true : (i % 2 === 0);
    const warp = v === 'stripes' ? (j < 4 ? a : c) : a;
    const fill = warpUp ? warp : b;
    cells.push(<rect key={`${i}-${j}`} x={j * S} y={i * S} width={S} height={S} fill={fill} />);
    cells.push(warpUp
      ? <rect key={`s${i}-${j}`} x={j * S + 1.5} y={i * S} width={S - 3} height={S} fill="#fff" opacity=".13" />
      : <rect key={`s${i}-${j}`} x={j * S} y={i * S + 1.5} width={S} height={S - 3} fill="#000" opacity=".12" />);
  }
  return (
    <svg className={`${className} ${rounded ? '' : ''}`} role="img" aria-label="Motif de tissage" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
      <defs>
        <pattern id={id} width={N * S} height={N * S} patternUnits="userSpaceOnUse" patternTransform="scale(1.6)">{cells}</pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
      <rect width="100%" height="100%" fill={c} opacity=".06" />
    </svg>
  );
}
