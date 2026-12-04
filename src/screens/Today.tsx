import { useMemo, useRef, useState } from 'react';
import { motion, type PanInfo } from 'framer-motion';
import { useUI, today as getToday } from '@/store/ui';
import { useProfile } from '@/store/profile';
import { useNutrition, effective } from '@/store/nutrition';
import { useFasting, PRESETS } from '@/store/fasting';
import { useActivity } from '@/store/activity';
import { useTraining } from '@/store/training';
import { Icon } from '@/components/Icons';
import { Bar, Card, Chip, Label, Ring, WaveFill, Btn, IconBtn, cx } from '@/components/ui';
import { addDays, fmtHM, monIdx, relDay, shortDate, hhmm, longDate } from '@/lib/date';
import { stepsToKm, kcalBurned } from '@/lib/calc';
import { useNow } from '@/lib/hooks';
import { MEAL_SLOTS, type Macros, type Meal } from '@/types';

const n0 = (n: number) => Math.round(n).toLocaleString();

/** value | remaining | over-by — the three display modes of every dashboard number (spec). */
function show(eaten: number, goal: number, flip: boolean, unit = '') {
  if (!flip) return { big: n0(eaten) + unit, sub: `of ${n0(goal)}${unit}`, pct: goal ? eaten / goal : 0, over: false };
  const rem = goal - eaten;
  return rem >= 0 ? { big: n0(rem) + unit, sub: 'remaining', pct: goal ? rem / goal : 0, over: false } : { big: n0(-rem) + unit, sub: 'over by', pct: 1, over: true };
}

export default function Today() {
  const { date, setDate, open, flip, setFlip } = useUI();
  const today = getToday();
  const { profile: p, kcalGoalFor, weights } = useProfile();
  const meals = useNutrition((s) => s.meals); const water = useNutrition((s) => s.water[date] ?? 0);
  const dayMeals = useMemo(() => meals.filter((m) => m.date === date).sort((a, b) => a.time.localeCompare(b.time)), [meals, date]);
  const t = useMemo(() => dayMeals.map(effective).reduce<Macros>((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, f: a.f + m.f, c: a.c + m.c, fiber: a.fiber + m.fiber, sugar: a.sugar + m.sugar, sodium: a.sodium + m.sodium, chol: a.chol + m.chol }), { kcal: 0, p: 0, f: 0, c: 0, fiber: 0, sugar: 0, sodium: 0, chol: 0 }), [dayMeals]);
  const goal = kcalGoalFor(monIdx(date));
  const k = show(t.kcal, goal, flip); const w = show(water, p.waterGoal, flip, ' mL');
  const [page, setPage] = useState(0); const pager = useRef<HTMLDivElement>(null);

  const swipe = (_: unknown, i: PanInfo) => { if (Math.abs(i.offset.x) < 70) return; setDate(addDays(date, i.offset.x < 0 ? 1 : -1)); };

  const share = async () => {
    const txt = `${longDate(date)} — ${n0(t.kcal)}/${n0(goal)} kcal · P ${n0(t.p)}g · C ${n0(t.c)}g · F ${n0(t.f)}g · water ${n0(water)} mL`;
    try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); useUI.getState().say('Summary copied'); } } catch { /* cancelled */ }
  };

  const macros: { key: keyof Macros; label: string; unit: string; color: string; on: boolean }[] = [
    { key: 'p', label: 'Protein', unit: 'g', color: '#B3C77E', on: true }, { key: 'f', label: 'Fats', unit: 'g', color: '#EBC95C', on: true },
    { key: 'c', label: 'Carbs', unit: 'g', color: '#D9A0C0', on: true }, { key: 'fiber', label: 'Fiber', unit: 'g', color: '#A9B8F0', on: p.track.fiber },
  ];
  const micros: typeof macros = [
    { key: 'sugar', label: 'Sugar', unit: 'g', color: '#D9A0C0', on: p.track.sugar }, { key: 'sodium', label: 'Sodium', unit: 'mg', color: '#7FD6BD', on: p.track.sodium }, { key: 'chol', label: 'Cholesterol', unit: 'mg', color: '#EBC95C', on: p.track.chol },
  ];
  const mainMacros = macros.filter((m) => m.on); const microList = micros.filter((m) => m.on);
  const pages = microList.length ? 2 : 1;

  return (
    <div className="space-y-4 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-1">
        <IconBtn n="left" label="Previous day" onClick={() => setDate(addDays(date, -1))} />
        <div className="min-w-0 flex-1 text-center" aria-live="polite">
          <h1 className="text-2xl font-extrabold leading-tight">{relDay(date, today)}</h1>
          <p className="text-sm text-ink-2 dark:text-white/60">{date === today ? 'Stay on track' : date === addDays(today, -1) ? 'Yesterday' : longDate(date)}</p>
        </div>
        <IconBtn n="right" label="Next day" onClick={() => setDate(addDays(date, 1))} />
        <IconBtn n="share" label="Share today's summary" onClick={share} />
      </header>

      {/* Hero: liquid calorie card. Tapping flips ALL numbers between eaten and remaining */}
      <WaveFill pct={k.pct} color={k.over ? '#FF8A7A' : '#E67E50'} shape="hero" onClick={() => setFlip(!flip)} label={`${flip ? 'Showing remaining' : 'Showing eaten'} calories, ${k.big} ${k.over ? 'over' : k.sub}. Tap to switch.`} className="block min-h-[188px] w-full !px-6 !py-6">
        <p className="text-[13px] font-semibold text-ink-2">{flip ? 'Calories remaining' : 'Eaten today'}</p>
        <p className={cx('flex items-baseline gap-2 font-extrabold leading-none tracking-tight tabular', k.over && 'text-red-400')}><span className="text-[68px]">{k.over ? `+${k.big}` : k.big}</span><span className="text-base font-semibold">kcal</span></p>
        <p className="mt-2 text-[13px] font-semibold">{k.over ? 'over your goal' : flip ? `of ${n0(goal)} kcal goal` : `${n0(Math.max(0, goal - t.kcal))} left of ${n0(goal)}`}</p>
        <p className="mt-3 text-xs text-ink-2">Tap to switch eaten &#8644; remaining</p>
      </WaveFill>
      <div className="grid grid-cols-[1.1fr_.9fr] gap-3"><HydrationCard water={water} goal={p.waterGoal} onOpen={() => open('water', { date })} /><StepsCard date={date} /></div>
      <div className="grid grid-cols-[.9fr_1.1fr] gap-3"><FastCard /><WeightCard /></div>
      <WorkoutCard />

      {/* Macro cards, swipe for page 2 */}
      <section aria-label="Macros">
        <div ref={pager} onScroll={(e) => { const el = e.currentTarget; setPage(Math.round(el.scrollLeft / el.clientWidth)); }} className="snap-x-p flex gap-3 overflow-x-auto">
          <div className="grid w-full shrink-0 grid-cols-2 gap-3">{mainMacros.map((m) => <MacroCard {...m} eaten={t[m.key]} goal={p.targets[m.key]} flip={flip} />)}</div>
          {microList.length > 0 && <div className="grid w-full shrink-0 gap-3" style={{ gridTemplateColumns: `repeat(${microList.length}, 1fr)` }}>{microList.map((m) => <MacroCard {...m} eaten={t[m.key]} goal={p.targets[m.key]} flip={flip} compact />)}</div>}
        </div>
        {pages > 1 && (
          <div className="mt-2 flex flex-col items-center gap-1">
            <div className="flex gap-1.5" aria-hidden>{[0, 1].map((i) => <span key={i} className={cx('h-1.5 rounded-full transition-all', page === i ? 'w-5 bg-brand-600' : 'w-1.5 bg-black/20 dark:bg-white/30')} />)}</div>
            <button className="text-xs text-ink-3 dark:text-white/50" onClick={() => pager.current?.scrollTo({ left: page ? 0 : pager.current.clientWidth, behavior: 'smooth' })}>{page === 0 ? 'Swipe ← for sugar · sodium · chol' : 'Swipe → for macros'}</button>
          </div>
        )}
      </section>

      <section aria-label="Recent logs">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">Recent logs</h2><button className="text-sm font-semibold text-brand-700 dark:text-brand-400" onClick={() => open('allLogs')}>View all ›</button></div>
        <RecentLogs meals={[...meals].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 3)} />
      </section>

      <motion.section aria-label="Logged meals" drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.15} onDragEnd={swipe} className="touch-pan-y">
        <h2 className="mb-2 text-lg font-bold">Logged Meals</h2>
        <div className="mb-3 flex gap-2">
          <Btn v="outline" className="flex-1" onClick={() => open('datePick', { mode: 'ahead' })}>Advance log</Btn>
          <Btn v="outline" className="flex-1" onClick={() => open('datePick', { mode: 'back' })}>Backfill</Btn>
        </div>
        <DayCard date={date} meals={dayMeals} totals={t} water={water} />
        <p className="mt-3 text-center text-xs text-ink-3 dark:text-white/50">Swipe → for newer days</p>
      </motion.section>
    </div>
  );
}

function MacroCard({ label, unit, color, eaten, goal, flip, compact }: { label: string; unit: string; color: string; eaten: number; goal: number; flip: boolean; compact?: boolean }) {
  const s = show(eaten, goal, flip);
  return (
    <Card className={compact ? 'p-3' : ''}>
      <Label>{flip ? `${label} remaining` : label}</Label>
      <p className={cx('mt-1 font-extrabold tabular', compact ? 'text-xl' : 'text-2xl', s.over && 'text-red-400')}>{s.big}<span className="ml-0.5 text-sm font-semibold text-ink-3 dark:text-white/55">{unit}</span></p>
      <p className="mb-2 break-words text-xs text-ink-2 dark:text-white/60">{s.over ? 'over by' : s.sub} {s.over ? '' : unit}</p>
      <Bar pct={s.pct} color={s.over ? '#FF8A7A' : color} label={label} />
    </Card>
  );
}

function HydrationCard({ water, goal, onOpen }: { water: number; goal: number; onOpen: () => void }) {
  return (
    <WaveFill pct={water / goal} color="#7FD6BD" shape="a" onClick={onOpen} label={`Water ${water} of ${goal} millilitres, ${Math.round((water / goal) * 100)} percent. Open water log`} className="min-h-[132px] !p-5">
      <p className="text-[13px] font-semibold text-ink-2">Water</p>
      <p className="text-4xl font-extrabold leading-tight tracking-tight tabular">{n0(water)}<span className="text-sm font-semibold"> mL</span></p>
      <p className="text-xs font-semibold">of {n0(goal)}</p>
    </WaveFill>
  );
}

function FastCard() {
  const open = useUI((s) => s.open); const running = useFasting((s) => s.fasts.find((f) => f.status === 'running')); useNow(1000);
  const now = Date.now();
  const rem = running ? running.plannedEnd - now : 0; const extra = running && rem < 0;
  return (
    <WaveFill pct={running ? Math.min(1, (now - running.start) / (running.plannedEnd - running.start)) : 0} color="#B3C77E" shape="c" onClick={() => open('fast')} label="Fast" className="min-h-[132px] !p-5">
      <p className="text-[13px] font-semibold text-ink-2">Fast</p>
      <p className="text-3xl font-extrabold leading-tight tracking-tight tabular">{running ? (extra ? `+${fmtHM(-rem)}` : fmtHM(rem)) : '0h 00m'}</p>
      <p className="break-words text-xs font-semibold">{running ? (extra ? 'Goal reached' : 'remaining') : 'Tap to start'}</p>
    </WaveFill>
  );
}
function WeightCard() {
  const open = useUI((s) => s.open); const { profile: p, weights } = useProfile();
  const first = weights[0]?.kg; const last = weights[weights.length - 1]?.kg;
  const span = first !== undefined ? Math.abs(first - p.goalWeightKg) : 0;
  const pct = first === undefined || last === undefined || !span ? 0 : Math.max(0, Math.min(1, (p.goalType === 'gain' ? last - first : first - last) / span));
  return (
    <WaveFill pct={pct} color="#D9A0C0" shape="d" onClick={() => open('weight')} label={last !== undefined ? `Weight ${last} kilograms, ${Math.round(pct * 100)} percent to goal. Open weight` : 'Weight. Log your first weigh-in'} className="min-h-[132px] !p-5">
      <p className="text-[13px] font-semibold text-ink-2">Weight</p>
      <p className="text-3xl font-extrabold leading-tight tracking-tight tabular">{last !== undefined ? last : '--'}<span className="text-sm font-semibold"> kg</span></p>
      <p className="text-xs font-semibold">{last !== undefined && first !== undefined ? `${Math.round(pct * 100)}% to ${p.goalWeightKg} kg` : 'Tap to log'}</p>
    </WaveFill>
  );
}
function WorkoutCard() {
  const open = useUI((s) => s.open); const active = useTraining((s) => s.active);
  return (
    <button onClick={() => open('workout')} aria-label="Open workout" className="flex min-h-[64px] w-full items-center justify-between rounded-full bg-white py-3 pl-6 pr-3 text-left text-night focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400">
      <span><span className="block text-xs font-semibold opacity-70">Workout</span><span className="block text-xl font-extrabold">{active ? `${active.name} in progress` : 'Train'}</span></span>
      <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-kcal text-night"><Icon n="dumbbell" size={22} /></span>
    </button>
  );
}
function StepsCard({ date }: { date: string }) {
  const open = useUI((s) => s.open); const stepsOn = useActivity((s) => s.stepsOn); useActivity((s) => s.logs); useActivity((s) => s.days);
  const { profile: p } = useProfile(); const steps = stepsOn(date);
  return (
    <WaveFill pct={steps / p.stepsGoal} color="#EBC95C" shape="b" onClick={() => open('steps', { date })} label={`Steps ${steps} of ${p.stepsGoal}. Open steps`} className="min-h-[132px] !p-5">
      <p className="text-[13px] font-semibold text-ink-2">Steps</p>
      <p className="text-3xl font-extrabold leading-tight tracking-tight tabular">{n0(steps)}</p>
      <p className="text-xs font-semibold">of {n0(p.stepsGoal)} &middot; {stepsToKm(steps, p.heightCm).toFixed(1)} km</p>
    </WaveFill>
  );
}

function MacroRow({ m }: { m: Macros }) {
  return (<p className="mt-1 flex flex-wrap gap-x-3 text-xs font-medium"><span className="text-brand-700 dark:text-brand-400">P {n0(m.p)}g</span><span className="text-mustard dark:text-mustard">F {n0(m.f)}g</span><span className="text-water dark:text-water">C {n0(m.c)}g</span></p>);
}
function RecentLogs({ meals }: { meals: Meal[] }) {
  const open = useUI((s) => s.open);
  if (!meals.length) return <Card><p className="py-4 text-center text-sm text-ink-2 dark:text-white/60">Log your first meal with the + button.</p></Card>;
  return (<ul className="space-y-2">{meals.map((m) => { const e = effective(m); return (
    <li key={m.id}><button onClick={() => open('mealDetail', { id: m.id })} className="flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-left shadow-card dark:bg-night-card">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-kcal-soft text-kcal-ink dark:bg-kcal/20"><Icon n="flame" /></span>
      <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{m.name}</span><span className="block break-words text-xs text-ink-2 dark:text-white/60">{m.desc}</span><MacroRow m={e} /></span>
      <span className="text-right"><span className="block font-bold text-kcal-ink dark:text-kcal">{n0(e.kcal)} kcal</span><span className="text-xs text-ink-3 dark:text-white/50">{shortDate(m.date)} · {m.time}</span></span>
    </button></li>); })}</ul>);
}
function DayCard({ date, meals, totals, water }: { date: string; meals: Meal[]; totals: Macros; water: number }) {
  const open = useUI((s) => s.open);
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div><p className="font-bold">{longDate(date)}</p><p className="text-xs text-ink-2 dark:text-white/60">{meals.length} meal{meals.length === 1 ? '' : 's'} · {n0(water)} mL water</p></div>
        <div className="flex"><IconBtn n="plus" label="Add to this day" onClick={() => open('logChooser', { date })} /></div>
      </div>
      <p className="mt-2 text-2xl font-extrabold text-kcal-ink tabular dark:text-kcal">{n0(totals.kcal)} <span className="text-sm font-semibold">kcal</span></p><MacroRow m={totals} />
      {meals.length === 0 ? <p className="py-6 text-center text-sm text-ink-2 dark:text-white/60">Log your first meal</p> : (
        <div className="mt-3 space-y-3">
          {MEAL_SLOTS.map((slot) => { const l = meals.filter((m) => m.slot === slot); if (!l.length) return null; return (
            <div key={slot}><Label className="mb-1">{slot}</Label><ul className="divide-y divide-black/5 dark:divide-white/10">{l.map((m) => { const e = effective(m); return (
              <li key={m.id}><button onClick={() => open('mealDetail', { id: m.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left"><span className="min-w-0"><span className="block break-words font-medium">{m.name}</span><span className="block text-xs text-ink-2 dark:text-white/60">{n0(e.grams)} g · {m.time}</span>
                <span className="mt-1 flex h-1.5 w-28 overflow-hidden rounded-full"><span style={{ flex: e.p * 4 + 0.01, background: '#B3C77E' }} /><span style={{ flex: e.f * 9 + 0.01, background: '#EBC95C' }} /><span style={{ flex: e.c * 4 + 0.01, background: '#D9A0C0' }} /></span></span>
                <span className="font-bold tabular">{n0(e.kcal)}</span></button></li>); })}</ul></div>); })}
          {water > 0 && <div><Label className="mb-1">Water</Label><p className="flex justify-between py-1 text-sm"><span>{n0(water)} mL</span><span className="text-water-ink dark:text-water">hydration</span></p></div>}
          <p className="text-center text-xs text-ink-3 dark:text-white/50">Tap any entry to edit or delete</p>
        </div>)}
    </Card>
  );
}
void PRESETS; void Chip; void hhmm; void Ring; void kcalBurned;
