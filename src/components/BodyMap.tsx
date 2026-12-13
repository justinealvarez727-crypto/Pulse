import { MUSCLES11, type Muscle11 } from '@/data/muscles';
import { BODY_FRONT, BODY_BACK } from '@/data/bodyPolys';

/** One unique colour per muscle group: no colour is reused. */
export const MUSCLE_COLOR: Record<Muscle11, string> = {
  Chest: '#EF4B4B', Back: '#F6C945', Shoulders: '#F58A2B', Biceps: '#8ED14B', Triceps: '#1FB89A', Forearms: '#FF7DB8',
  Core: '#9A6CFF', Quads: '#3B7BFF', Hamstrings: '#B97A45', Glutes: '#E34FD6', Calves: '#7FDCEB',
};
const INK = '#141A12';
const BASE = '#3A4733';
const SLUG: Record<string, Muscle11> = {
  chest: 'Chest', trapezius: 'Back', 'upper-back': 'Back', 'lower-back': 'Back',
  'front-deltoids': 'Shoulders', 'back-deltoids': 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms',
  abs: 'Core', obliques: 'Core', quadriceps: 'Quads', hamstring: 'Hamstrings',
  gluteal: 'Glutes', adductor: 'Glutes', abductors: 'Glutes', calves: 'Calves', 'left-soleus': 'Calves', 'right-soleus': 'Calves',
};

function Figure({ polys, lit }: { polys: { slug: string; pts: string[] }[]; lit: (g: Muscle11) => number }) {
  return (
    <>
      {polys.map((m) => {
        const g = SLUG[m.slug];
        const n = g ? lit(g) : 0;
        const fill = g ? MUSCLE_COLOR[g] : BASE;
        const op = !g ? 0.55 : n >= 9 ? 1 : n >= 4 ? 0.88 : n > 0 ? 0.74 : 0.3;
        return m.pts.map((pt, k) => <polygon key={m.slug + k} points={pt} fill={fill} fillOpacity={op} stroke={INK} strokeWidth="0.3" strokeLinejoin="round" />);
      })}
    </>
  );
}

/** Real anatomy front + back figure (MIT-licensed polygons). Each group has its own colour: stronger with more sets, faded when resting. */
export function BodyMap({ sets }: { sets: Record<string, number> }) {
  const lit = (g: Muscle11) => sets[g] ?? 0;
  const trained = MUSCLES11.filter((g) => lit(g) > 0);
  return (
    <div>
      <svg viewBox="0 0 210 200" className="mx-auto w-full max-w-[400px]" role="img" aria-label={`Muscles trained this week: ${trained.join(', ') || 'none yet'}`}>
        <g><Figure polys={BODY_FRONT} lit={lit} /></g>
        <g transform="translate(110 0)"><Figure polys={BODY_BACK} lit={lit} /></g>
      </svg>
      <p className="mx-auto flex max-w-[400px] justify-around font-mono text-[10px] uppercase tracking-widest text-white/50"><span>Front</span><span>Back</span></p>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">{MUSCLES11.map((g) => { const n = lit(g); return (
        <li key={g} className="flex items-center gap-2.5 text-sm">
          <span aria-hidden className="h-4 w-4 shrink-0 rounded-md border-2" style={{ background: MUSCLE_COLOR[g], borderColor: INK, opacity: n ? 1 : 0.4 }} />
          <span className={n ? 'flex-1 font-semibold' : 'flex-1 text-white/55'}>{g}</span>
          <span className="tabular text-xs text-white/70">{n ? `${n} set${n > 1 ? 's' : ''}` : 'rest'}</span>
        </li>); })}</ul>
    </div>
  );
}
