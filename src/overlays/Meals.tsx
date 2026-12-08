import { useMemo, useState } from 'react';
import { Sheet, Btn, Card, Chip, Field, Input, NumInput, Label, IconBtn, Empty, Bar, Stepper, Segmented, Toggle, cx, inputCls } from '@/components/ui';
import { Icon } from '@/components/Icons';
import { useNutrition, effective, recipeTotals } from '@/store/nutrition';
import { useUI, today as getToday } from '@/store/ui';
import { estimate, lookup, scaleMacros, sumMacros, BUILTIN_INGREDIENTS } from '@/data/foods';
import { addDays, hhmm, longDate, relDay, shortDate, uid } from '@/lib/date';
import { MEAL_SLOTS, ZERO, type Macros, type Meal, type MealSlot } from '@/types';
import type { OP } from '@/components/Overlays';

const r0 = (n: number) => Math.round(n);
const slotNow = (): MealSlot => { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 18 ? 'Snacks' : 'Dinner'; };
const keyOf = (m: Macros) => `${r0(m.kcal)}`;
void keyOf;

export function LogChooser({ p, close }: OP) {
  const open = useUI((s) => s.open); const date = (p.date as string) ?? useUI.getState().date;
  const tiles: [string, string, string, () => void][] = [
    ['Log a meal', 'Describe foods & grams', 'flame', () => open('logMeal', { date })], ['Enter macros', 'Type the numbers yourself', 'edit', () => open('enterMacros', { date })],
    ['Calories only', 'Fast food? Just the total', 'flame', () => open('quickCalories', { date })],
    ['From pantry', 'Your saved foods', 'star', () => open('logMeal', { date, panel: 'pantry' })], ['From recipes', 'Saved in the Kitchen', 'kitchen', () => open('recipes', { date })], ['Add water', 'Log a drink', 'drop', () => open('water', { date })],
  ];
  return (
    <Sheet onClose={close} title="How are you logging?" subtitle={date !== getToday() ? `We'll save it under ${longDate(date)}` : undefined} footer={<Btn v="ghost" block onClick={close}>Cancel</Btn>}>
      <ul className="grid grid-cols-2 gap-3 pt-1">{tiles.map(([t, s, ic, f], i) => (<li key={t} className={i === 5 ? 'col-span-2' : ''}><button onClick={f} className="flex h-full w-full flex-col items-start gap-1 rounded-2xl bg-white p-4 text-left shadow-card active:scale-[.97] dark:bg-night-card"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-600"><Icon n={ic as 'flame'} /></span><span className="font-bold">{t}</span><span className="text-xs text-ink-2 dark:text-white/60">{s}</span></button></li>))}</ul>
    </Sheet>
  );
}

interface Item { id: string; name: string; grams: number; manual?: { kcal: number; p: number; f: number; c: number }; open?: boolean }
type Line = { name: string; grams: number; matched: 'pantry' | 'table' | 'manual' | null; macros: Macros };
export function LogMeal({ p, close }: OP) {
  const date = (p.date as string) ?? useUI.getState().date; const { addMeal, pantry, meals, ingredients } = useNutrition(); const [focus, setFocus] = useState<string | null>(null); const [act, setAct] = useState(0);
  const [items, setItems] = useState<Item[]>([{ id: uid(), name: '', grams: 100 }]); const [panel, setPanel] = useState<null | 'pantry' | 'list' | 'history'>((p.panel as 'pantry') ?? null); const [q, setQ] = useState('');
  const [res, setRes] = useState<ReturnType<typeof run> | null>(null); const [slot, setSlot] = useState<MealSlot>(slotNow());
  /** Prediction pool: your pantry first, then foods you logged before, then saved + built-in ingredients. */
  const pool = useMemo(() => {
    const seen = new Set<string>(); const out: { name: string; grams: number; kcal: number; src: string }[] = [];
    const add = (name: string, grams: number, kcal: number, src: string) => { const k = name.trim().toLowerCase(); if (k && !seen.has(k)) { seen.add(k); out.push({ name: name.trim(), grams, kcal, src }); } };
    pantry.forEach((f) => add(f.name, f.grams, f.macros.kcal, 'Pantry'));
    meals.forEach((m) => m.desc.split(', ').forEach((x) => { const g = x.match(/^(\d+(?:\.\d+)?)g (.*)$/); if (g) add(g[2], Number(g[1]), 0, 'Recent'); }));
    [...ingredients, ...BUILTIN_INGREDIENTS].forEach((i) => add(i.name, 100, i.per100.kcal, 'Ingredient'));
    return out;
  }, [pantry, meals, ingredients]);
  const suggest = (q: string) => { const n = q.trim().toLowerCase(); if (!n) return []; const starts: typeof pool = []; const words: typeof pool = []; const has: typeof pool = [];
    for (const f of pool) { const l = f.name.toLowerCase(); if (l === n) continue; if (l.startsWith(n)) starts.push(f); else if (l.split(/[\s(),-]+/).some((w) => w.startsWith(n))) words.push(f); else if (l.includes(n)) has.push(f); }
    return [...starts, ...words, ...has].slice(0, 5); };
  const pf = (n: string) => pantry.find((f) => f.name.toLowerCase() === n.trim().toLowerCase());
  /** Where does this item's nutrition come from? pantry → built-in table → your manual numbers → nothing (not on list). */
  const lineOf = (i: Item): Line => {
    const name = i.name.trim(); const f = pf(name);
    if (f) return { name, grams: i.grams, matched: 'pantry', macros: scaleMacros(f.macros, i.grams / f.grams) };
    if (i.manual && i.manual.kcal > 0) return { name, grams: i.grams, matched: 'manual', macros: { ...ZERO, ...i.manual } };
    const e = estimate([{ name, grams: i.grams }]).lines[0];
    return { name, grams: i.grams, matched: e.matched ? 'table' : null, macros: e.macros };
  };
  function run() {
    const clean = items.filter((i) => i.name.trim() && i.grams > 0); const lines = clean.map(lineOf);
    return { total: sumMacros(lines.map((l) => l.macros)), lines, unmatched: lines.filter((l) => !l.matched).map((l) => l.name), clean };
  }
  const desc = (c: Item[]) => c.map((i) => `${i.grams}g ${i.name.trim()}`).join(', ');
  const log = () => { if (!res) return; addMeal({ date, time: date === getToday() ? hhmm() : '12:00', slot, name: res.clean[0].name.trim().replace(/^\w/, (c) => c.toUpperCase()) + (res.clean.length > 1 ? ` + ${res.clean.length - 1} more` : ''), desc: desc(res.clean), grams: res.clean.reduce((a, i) => a + i.grams, 0), ...Object.fromEntries(Object.entries(res.total).map(([k, v]) => [k, Math.round(v * 10) / 10])) as unknown as Macros }); useUI.getState().say('Meal logged'); useUI.getState().closeAll(); };

  if (res) { const t = res.total; return (
    <Sheet onClose={close} caption="Estimate" title="Your meal" trailing={<Btn v="ghost" className="!min-h-[36px] !px-3" onClick={() => setRes(null)}>Edit meal</Btn>} footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>Cancel</Btn><Btn className="flex-1" onClick={log}>Log it</Btn></div>}>
      <div className="space-y-3 pt-1"><p className="inline-block rounded-full bg-black/5 px-3 py-1 text-xs font-semibold dark:bg-white/10">Built-in food table · estimate</p>
        <p className="text-5xl font-extrabold tabular text-kcal-ink dark:text-kcal">{r0(t.kcal)}<span className="ml-1 text-lg">kcal</span></p>
        <div className="flex h-3 overflow-hidden rounded-full"><span style={{ flex: t.p * 4 + 0.01, background: '#B3C77E' }} /><span style={{ flex: t.f * 9 + 0.01, background: '#EBC95C' }} /><span style={{ flex: t.c * 4 + 0.01, background: '#D9A0C0' }} /></div>
        <div className="grid grid-cols-4 gap-2 text-center">{[['Protein', t.p], ['Carbs', t.c], ['Fat', t.f], ['Fiber', t.fiber]].map(([l, v]) => <Card key={l as string} className="!p-2"><Label>{l as string}</Label><p className="font-bold">{(v as number).toFixed(1)}g</p></Card>)}</div>
        <div><Label className="mb-1">Meal</Label><div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} on={slot === s} onClick={() => setSlot(s)}>{s}</Chip>)}</div></div>
        <div><Label className="mb-1">Each item</Label><ul className="space-y-2">{res.lines.map((l, i) => (<li key={i} className="pebble p-3"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words font-semibold">{l.grams} g {l.name}</p><SourceBadge src={l.matched} /></div><b className="shrink-0 tabular text-kcal-ink dark:text-kcal">{l.matched ? `${r0(l.macros.kcal)} kcal` : '—'}</b></div>{l.matched && <p className="mt-1 text-xs text-ink-2 dark:text-white/65">P {l.macros.p.toFixed(1)}g · C {l.macros.c.toFixed(1)}g · F {l.macros.f.toFixed(1)}g · Fiber {l.macros.fiber.toFixed(1)}g</p>}</li>))}</ul></div>
        {res.unmatched.length > 0 && <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">Not on the list (counted as 0): {res.unmatched.join(', ')}. Go back with “Edit meal” and tap “Enter macros” on that item, or use Enter macros from the + menu.</p>}</div>
    </Sheet>); }

  const set = (id: string, patch: Partial<Item>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const past = [...meals].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)); const seen = new Set<string>(); const uniq = past.filter((m) => (seen.has(m.desc) ? false : (seen.add(m.desc), true))).slice(0, 30);
  return (
    <Sheet onClose={close} title="Log a meal" subtitle="Describe each food clearly — include the amount in grams and how it was cooked" footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>Cancel</Btn><Btn className="flex-1" disabled={!items.some((i) => i.name.trim() && i.grams > 0)} onClick={() => setRes(run())}>Estimate</Btn></div>}>
      <div className="space-y-3 pt-1">
        <div className="flex gap-2">{(['list', 'pantry', 'history'] as const).map((k) => <Chip key={k} on={panel === k} onClick={() => setPanel(panel === k ? null : k)}>{k === 'list' ? 'List' : k === 'pantry' ? 'Pantry' : 'History'}</Chip>)}</div>
        {panel === 'pantry' && (<Card><Label className="mb-2">Tap to add — saved macros used on Estimate</Label><input aria-label="Search pantry" placeholder="Search pantry…" value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} />
          {pantry.length === 0 ? <p className="py-4 text-center text-sm text-ink-2">Pantry is empty — save foods from “My pantry” first.</p> : <ul className="mt-2 space-y-1">{pantry.filter((f) => f.name.toLowerCase().includes(q.toLowerCase())).map((f) => <li key={f.id}><button className="flex w-full justify-between rounded-xl p-2 text-left hover:bg-black/5" onClick={() => setItems((l) => [...l.filter((i) => i.name.trim()), { id: uid(), name: f.name, grams: f.grams }])}><span className="break-words font-medium">{f.name}</span><span className="text-sm text-ink-2">{f.grams}g · {r0(f.macros.kcal)} kcal</span></button></li>)}</ul>}</Card>)}
        {(panel === 'list' || panel === 'history') && (<Card><Label className="mb-2">{panel === 'list' ? 'Past logs' : 'Tap to reuse'}</Label>{uniq.length === 0 ? <p className="py-3 text-center text-sm text-ink-2">No past logs yet.</p> : <ul className="space-y-1">{uniq.map((m) => <li key={m.id}><button disabled={panel === 'list'} className="flex w-full justify-between gap-2 rounded-xl p-2 text-left enabled:hover:bg-black/5" onClick={() => { setItems(m.desc.split(', ').map((x) => { const g = x.match(/^(\d+(?:\.\d+)?)g (.*)$/); return { id: uid(), grams: g ? Number(g[1]) : 100, name: g ? g[2] : x }; })); setPanel(null); }}><span className="break-words text-sm">{m.desc}</span><span className="shrink-0 text-xs text-ink-2">{shortDate(m.date)}</span></button></li>)}</ul>}</Card>)}
        <ul className="space-y-2">{items.map((i, idx) => { const ln = i.name.trim() && i.grams > 0 ? lineOf(i) : null; return (<li key={i.id} className="rounded-2xl bg-white p-2 shadow-card dark:bg-night-card"><div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Input label="Food" placeholder="e.g. chicken breast cooked" value={i.name} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={focus === i.id && suggest(i.name).length > 0} aria-controls={`sg-${i.id}`}
            onChange={(e) => { set(i.id, { name: e.target.value }); setAct(0); }} onFocus={() => { setFocus(i.id); setAct(0); }} onBlur={() => setFocus((f) => (f === i.id ? null : f))}
            onKeyDown={(e) => { const sg = suggest(i.name); if (!sg.length) return; if (e.key === 'ArrowDown') { e.preventDefault(); setAct((a) => Math.min(sg.length - 1, a + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); } else if (e.key === 'Enter' || (e.key === 'ArrowRight' && e.currentTarget.selectionStart === i.name.length)) { e.preventDefault(); const f = sg[act] ?? sg[0]; set(i.id, { name: f.name, ...(f.src === 'Pantry' ? { grams: f.grams } : {}) }); } }}
            data-autofocus={idx === 0 ? true : undefined} /></div>
          <div className="w-24"><NumInput label="G" value={i.grams || ''} onChange={(n) => set(i.id, { grams: n })} /></div>
          <IconBtn n="x" label={`Remove item ${idx + 1}`} onClick={() => setItems((l) => (l.length > 1 ? l.filter((x) => x.id !== i.id) : l))} /></div>
          {focus === i.id && (() => { const sg = suggest(i.name); const q = i.name.trim().length; return sg.length > 0 && (
            <ul id={`sg-${i.id}`} role="listbox" aria-label="Suggested foods" className="mt-1 overflow-hidden rounded-2xl border border-night-line bg-night">{sg.map((f, k) => (
              <li key={f.name} role="option" aria-selected={k === act}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { set(i.id, { name: f.name, ...(f.src === 'Pantry' ? { grams: f.grams } : {}) }); setAct(0); }} className={cx('flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left', k === act && 'bg-white/10')}>
                <span className="min-w-0 break-words"><span className="text-white/60">{f.name.slice(0, f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()) < 0 ? 0 : f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()))}</span><b>{f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()) < 0 ? f.name : f.name.slice(f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()), f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()) + q)}</b><span className="text-white/60">{f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()) < 0 ? '' : f.name.slice(f.name.toLowerCase().indexOf(i.name.trim().toLowerCase()) + q)}</span></span>
                <span className="shrink-0 text-[11px] font-semibold text-ink-2">{f.src === 'Pantry' ? `${f.grams} g · ${r0(f.kcal)} kcal` : f.src === 'Ingredient' ? `${r0(f.kcal)} kcal/100 g` : f.src}</span></button></li>))}</ul>); })()}
          {ln && (<div className="mt-2 px-1"><div className="flex flex-wrap items-center gap-2"><SourceBadge src={ln.matched} />{!ln.matched && <button className="text-xs font-semibold text-brand-700 underline dark:text-brand-400" onClick={() => set(i.id, { open: !i.open, manual: i.manual ?? { kcal: 0, p: 0, f: 0, c: 0 } })}>{i.open ? 'Hide' : 'Enter macros'}</button>}</div>
            {ln.matched && <p className="mt-1 text-xs text-ink-2 dark:text-white/65"><b className="text-kcal-ink dark:text-kcal">{r0(ln.macros.kcal)} kcal</b> · P {ln.macros.p.toFixed(1)}g · C {ln.macros.c.toFixed(1)}g · F {ln.macros.f.toFixed(1)}g</p>}
            {!ln.matched && i.open && i.manual && <div className="mt-2 grid grid-cols-4 gap-2">{([['kcal', 'Kcal'], ['p', 'P (g)'], ['c', 'C (g)'], ['f', 'F (g)']] as const).map(([k, l]) => <NumInput key={k} label={l} value={i.manual![k] || ''} onChange={(n) => set(i.id, { manual: { ...i.manual!, [k]: n } })} />)}</div>}</div>)}</li>); })}</ul>
        <button onClick={() => setItems((l) => [...l, { id: uid(), name: '', grams: 100 }])} className="flex min-h-[48px] w-full items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-black/20 text-sm font-semibold text-ink-2 dark:border-white/25 dark:text-white/70"><Icon n="plus" size={18} /> Add item</button>
      </div>
    </Sheet>
  );
}

function SourceBadge({ src }: { src: 'pantry' | 'table' | 'manual' | null }) {
  const m = { pantry: ['✓ In your pantry', 'bg-brand-500/15 text-brand-800 dark:text-brand-300'], table: ['✓ On the list (built-in table)', 'bg-brand-500/15 text-brand-800 dark:text-brand-300'], manual: ['✎ Your own macros', 'bg-water-soft text-water-ink'], none: ['⚠ Not on the list', 'bg-orange-100 text-orange-900'] }[src ?? 'none'];
  return <span className={cx('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', m[1])}>{m[0]}</span>;
}
export function EnterMacros({ p, close }: OP) {
  const date = (p.date as string) ?? useUI.getState().date; const { addMeal, addPantry } = useNutrition(); const [slot, setSlot] = useState<MealSlot>(slotNow());
  const [f, setF] = useState({ name: '', serving: 100, kcal: 0, p: 0, f: 0, c: 0, fiber: 0, sugar: 0, sodium: 0, chol: 0 });
  const [qty, setQty] = useState(1); const [mode, setMode] = useState<'servings' | 'grams'>('servings'); const [grams, setGrams] = useState(100); const [keep, setKeep] = useState(false);
  const n = (k: keyof typeof f) => (v: number) => setF((x) => ({ ...x, [k]: v }));
  /** Everything below is entered PER STANDARD SERVING; k scales it to what was actually eaten. */
  const k = mode === 'servings' ? qty : f.serving ? grams / f.serving : 0; const eatenG = mode === 'servings' ? qty * f.serving : grams;
  const ok = f.name.trim() && f.serving > 0 && k > 0;
  const save = () => {
    const per = { kcal: f.kcal, p: f.p, f: f.f, c: f.c, fiber: f.fiber, sugar: f.sugar, sodium: f.sodium, chol: f.chol };
    if (keep) addPantry({ name: f.name.trim(), grams: f.serving, macros: per });
    addMeal({ name: f.name.trim(), desc: `${Math.round(eatenG * 10) / 10}g ${f.name.trim()}${mode === 'servings' ? ` (${qty} × ${f.serving}g serving)` : ''}`, grams: eatenG, date, slot, time: date === getToday() ? hhmm() : '12:00', ...(Object.fromEntries(Object.entries(per).map(([a, v]) => [a, Math.round(v * k * 10) / 10])) as unknown as Macros) });
    useUI.getState().say('Meal logged'); useUI.getState().closeAll();
  };
  return (
    <Sheet onClose={close} title="Log a meal" subtitle="Enter the macros yourself" footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>Cancel</Btn><Btn className="flex-1" disabled={!ok} onClick={save}>Log it</Btn></div>}>
      <div className="space-y-4 pt-1"><div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} on={slot === s} onClick={() => setSlot(s)}>{s}</Chip>)}</div>
        <Input label="Food name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-autofocus />
        <section className="pebble p-3"><Label className="mb-2">1 · Standard serving (from the label)</Label>
          <NumInput label="Serving size" unit="g" value={f.serving || ''} onChange={n('serving')} />
          <p className="my-2 text-xs text-ink-2 dark:text-white/65">Enter the nutrition for ONE serving of {f.serving || 0} g:</p>
          <div className="grid grid-cols-2 gap-3"><NumInput label="Calories" value={f.kcal || ''} onChange={n('kcal')} /><NumInput label="Protein" unit="g" value={f.p || ''} onChange={n('p')} /><NumInput label="Fats" unit="g" value={f.f || ''} onChange={n('f')} /><NumInput label="Carbs" unit="g" value={f.c || ''} onChange={n('c')} /><NumInput label="Fiber" unit="g" value={f.fiber || ''} onChange={n('fiber')} /><NumInput label="Sugar (g) opt" value={f.sugar || ''} onChange={n('sugar')} /><NumInput label="Sodium (mg) opt" value={f.sodium || ''} onChange={n('sodium')} /><NumInput label="Cholesterol (mg) opt" value={f.chol || ''} onChange={n('chol')} /></div></section>
        <section className="pebble p-3"><Label className="mb-2">2 · How much did you actually eat?</Label>
          <Segmented label="Measure by" value={mode} onChange={setMode} options={[{ id: 'servings', label: 'Servings' }, { id: 'grams', label: 'Grams' }]} />
          <div className="mt-3">{mode === 'servings' ? <div><Stepper label="servings eaten" value={qty} step={0.5} min={0.5} max={50} onChange={setQty} format={(v) => `${v} ×`} /><p className="mt-1 text-center text-xs text-ink-3">= {Math.round(eatenG * 10) / 10} g</p></div> : <NumInput label="Amount eaten" unit="g" value={grams || ''} onChange={setGrams} hint={`= ${Math.round(k * 100) / 100} servings`} />}</div>
          <div className="mt-3 rounded-xl bg-kcal-soft p-3 text-kcal-ink dark:bg-kcal/20 dark:text-kcal"><p className="text-3xl font-extrabold tabular">{Math.round(f.kcal * k)} <span className="text-sm">kcal</span></p><p className="text-sm">P {(f.p * k).toFixed(1)}g · F {(f.f * k).toFixed(1)}g · C {(f.c * k).toFixed(1)}g · Fiber {(f.fiber * k).toFixed(1)}g</p></div></section>
        <label className="flex items-center justify-between pebble p-3"><span><b className="block">Save to pantry</b><span className="text-xs text-ink-2 dark:text-white/65">Reuse this serving in one tap next time</span></span><Toggle on={keep} onChange={setKeep} label="Save to pantry" /></label>
        <p className="text-center text-xs text-ink-3 dark:text-white/50">Full control. No AI — you decide every number. Nothing is saved until you tap “Log it”.</p></div>
    </Sheet>
  );
}

/** Total calories only — no macro breakdown (fast food, restaurant meals). Macros stay at 0 and are simply not counted. */
export function QuickCalories({ p, close }: OP) {
  const date = (p.date as string) ?? useUI.getState().date; const { addMeal, meals } = useNutrition();
  const [slot, setSlot] = useState<MealSlot>(slotNow()); const [name, setName] = useState(''); const [kcal, setKcal] = useState(0);
  const recent = useMemo(() => { const seen = new Set<string>(); return [...meals].reverse().filter((m) => m.desc.startsWith('Calories only') && !seen.has(m.name.toLowerCase()) && (seen.add(m.name.toLowerCase()), true)).slice(0, 6); }, [meals]);
  const ok = kcal > 0;
  const save = () => {
    const nm = name.trim() || 'Quick calories';
    addMeal({ ...ZERO, kcal: Math.round(kcal), name: nm, desc: `Calories only: ${nm}`, grams: 0, date, slot, time: date === getToday() ? hhmm() : '12:00' });
    useUI.getState().say('Meal logged'); useUI.getState().closeAll();
  };
  return (
    <Sheet onClose={close} title="Calories only" subtitle="Just the total, no macro breakdown" footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>Cancel</Btn><Btn className="flex-1" disabled={!ok} onClick={save}>Log it</Btn></div>}>
      <div className="space-y-4 pt-1">
        <div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s2) => <Chip key={s2} on={slot === s2} onClick={() => setSlot(s2)}>{s2}</Chip>)}</div>
        <Input label="What did you eat? (optional)" placeholder="e.g. Jollibee Chickenjoy meal" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" data-autofocus />
        <NumInput label="Total calories" unit="kcal" value={kcal || ''} onChange={setKcal} />
        {recent.length > 0 && <div><Label className="mb-2">Logged before &mdash; tap to reuse</Label><ul className="flex flex-wrap gap-2">{recent.map((m) => <li key={m.id}><Chip on={false} onClick={() => { setName(m.name); setKcal(m.kcal); }}>{m.name} &middot; {r0(m.kcal)}</Chip></li>)}</ul></div>}
        <p className="text-xs text-ink-2">Counts toward your daily calories only. Protein, fat and carbs are left out of today's macro totals.</p>
      </div>
    </Sheet>
  );
}

export function MyPantry({ close }: OP) {
  const { pantry, addPantry, removePantry, recipes, ingredients } = useNutrition(); const [mode, setMode] = useState<null | 'menu' | 'manual' | 'recipe' | 'ing'>(null);
  const [f, setF] = useState({ name: '', grams: 100, kcal: 0, p: 0, f: 0, c: 0, fiber: 0 }); const all = [...BUILTIN_INGREDIENTS, ...ingredients]; const [cat, setCat] = useState('');
  if (mode === 'menu') return (<Sheet onClose={close} back={() => setMode(null)} caption="Add to my pantry" title="Choose a method"><ul className="space-y-2 pt-1">{[['manual', 'Manual', 'Enter macros yourself'], ['recipe', 'Pick from Recipe', 'Use a saved recipe from the Kitchen'], ['ing', 'Choose from your saved ingredients', 'Raw ingredients']].map(([k, t, s]) => <li key={k}><button onClick={() => setMode(k as 'manual')} className="w-full rounded-2xl bg-white p-4 text-left shadow-card dark:bg-night-card"><p className="font-bold">{t}</p><p className="text-sm text-ink-2 dark:text-white/60">{s}</p></button></li>)}</ul></Sheet>);
  if (mode === 'manual') return (<Sheet onClose={close} back={() => setMode('menu')} title="Save a food" footer={<Btn block disabled={!f.name.trim() || f.grams <= 0} onClick={() => { addPantry({ name: f.name.trim(), grams: f.grams, macros: { ...ZERO, kcal: f.kcal, p: f.p, f: f.f, c: f.c, fiber: f.fiber } }); setMode(null); }}>Save to pantry</Btn>}><div className="grid grid-cols-2 gap-3 pt-1"><div className="col-span-2"><Input label="Food name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div><NumInput label="Serving (g)" value={f.grams || ''} onChange={(n) => setF({ ...f, grams: n })} /><NumInput label="Calories" value={f.kcal || ''} onChange={(n) => setF({ ...f, kcal: n })} /><NumInput label="Protein (g)" value={f.p || ''} onChange={(n) => setF({ ...f, p: n })} step={0.1} /><NumInput label="Fats (g)" value={f.f || ''} onChange={(n) => setF({ ...f, f: n })} step={0.1} /><NumInput label="Carbs (g)" value={f.c || ''} onChange={(n) => setF({ ...f, c: n })} step={0.1} /><NumInput label="Fiber (g)" value={f.fiber || ''} onChange={(n) => setF({ ...f, fiber: n })} step={0.1} /></div></Sheet>);
  if (mode === 'recipe') return (<Sheet onClose={close} back={() => setMode('menu')} title="Pick from Recipe">{recipes.length === 0 ? <Empty icon="kitchen" title="No saved recipes yet" text="Cook one from the Kitchen tab." /> : <ul className="space-y-2 pt-1">{recipes.map((r) => { const t = recipeTotals(r); return <li key={r.id}><button className="w-full rounded-2xl bg-white p-4 text-left shadow-card dark:bg-night-card" onClick={() => { addPantry({ name: r.name, grams: 100, macros: t.per100 }); setMode(null); }}><p className="font-bold">{r.name}</p><p className="text-sm text-ink-2">{r0(t.per100.kcal)} kcal / 100 g</p></button></li>; })}</ul>}</Sheet>);
  if (mode === 'ing') return (<Sheet onClose={close} back={() => setMode('menu')} title="Saved ingredients"><div className="flex gap-2 overflow-x-auto pb-2">{['', ...new Set(all.map((i) => i.category))].map((c) => <Chip key={c} on={cat === c} onClick={() => setCat(c)}>{c || 'All'}</Chip>)}</div><ul className="space-y-1">{all.filter((i) => !cat || i.category === cat).map((i) => <li key={i.id}><button className="flex w-full justify-between rounded-xl p-3 text-left hover:bg-black/5" onClick={() => { addPantry({ name: i.name, grams: 100, macros: i.per100 }); setMode(null); }}><span className="break-words font-medium">{i.name}</span><span className="text-sm text-ink-2">{r0(i.per100.kcal)} kcal/100g</span></button></li>)}</ul></Sheet>);
  return (
    <Sheet onClose={close} title="My pantry" subtitle="Save once · log instantly forever" trailing={<Btn className="!min-h-[36px] !px-3" onClick={() => setMode('menu')}>+ ADD</Btn>}>
      {pantry.length === 0 ? <Empty icon="star" title="Your pantry is empty" text="Save foods with your own macro values and reuse them in one tap." action={<Btn onClick={() => setMode('menu')}>ADD YOUR FIRST FOOD</Btn>} /> : (
        <ul className="space-y-2.5 pt-1">{pantry.map((x) => { const m = x.macros; return (
          <li key={x.id} className="pebble flex items-center gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="break-words font-bold leading-snug">{x.name}</p>
              <p className="mt-0.5 text-xs text-ink-2">{x.grams} g &middot; P {r0(m.p)} &middot; F {r0(m.f)} &middot; C {r0(m.c)}</p>
              <span aria-hidden className="mt-2 flex h-1.5 w-32 overflow-hidden rounded-full bg-white/10"><span style={{ flex: m.p * 4 + 0.01, background: '#B3C77E' }} /><span style={{ flex: m.f * 9 + 0.01, background: '#EBC95C' }} /><span style={{ flex: m.c * 4 + 0.01, background: '#D9A0C0' }} /></span>
            </div>
            <div className="text-right"><p className="text-2xl font-extrabold leading-none tabular text-kcal-ink">{r0(m.kcal)}</p><p className="text-[11px] font-semibold text-ink-2">kcal</p></div>
            <IconBtn n="trash" label={`Delete ${x.name}`} onClick={() => removePantry(x.id)} className="text-ink-2" />
          </li>); })}</ul>)}    </Sheet>
  );
}

export function Recipes({ p, close }: OP) {
  const { recipes, addMeal } = useNutrition(); const date = (p.date as string) ?? useUI.getState().date; const [sel, setSel] = useState<string | null>(null); const [g, setG] = useState(200); const [slot, setSlot] = useState<MealSlot>(slotNow());
  const r = recipes.find((x) => x.id === sel);
  return (
    <Sheet onClose={close} title="Recipes" subtitle={r ? 'Log by the weight you ate' : undefined}>
      {recipes.length === 0 ? <Empty icon="kitchen" title="No saved recipes yet" text="Cook one from the Kitchen tab and it shows up here." action={<Btn onClick={() => { useUI.getState().closeAll(); useUI.getState().setTab('kitchen'); }}>Open kitchen</Btn>} /> : (
        <ul className="space-y-2 pt-1">{recipes.map((x) => { const t = recipeTotals(x); const on = sel === x.id; return (
          <li key={x.id} className="pebble p-3"><button className="w-full text-left" onClick={() => setSel(on ? null : x.id)} aria-expanded={on}><p className="font-bold">{x.name}</p><p className="text-xs text-ink-2 dark:text-white/60">{r0(t.per100.kcal)} kcal / 100 g · {r0(t.perServing.kcal)} kcal / serving</p></button>
            {on && <div className="mt-3 space-y-3"><NumInput label="Weight eaten" unit="g" value={g || ''} onChange={setG} /><div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} on={slot === s} onClick={() => setSlot(s)}>{s}</Chip>)}</div><p className="text-sm font-semibold text-kcal-ink">≈ {r0((t.per100.kcal * g) / 100)} kcal</p>
              <Btn block disabled={g <= 0} onClick={() => { const m = scaleMacros(t.per100, g / 100); addMeal({ ...m, name: x.name, desc: `${g}g ${x.name}`, grams: g, date, slot, time: date === getToday() ? hhmm() : '12:00' }); useUI.getState().say('Meal logged'); useUI.getState().closeAll(); }}>Log it</Btn></div>}</li>); })}</ul>)}
    </Sheet>
  );
}

export function DatePick({ p, close }: OP) {
  const mode = p.mode as 'back' | 'ahead'; const t = getToday(); const days = Array.from({ length: 14 }, (_, i) => addDays(t, mode === 'back' ? -(i + 1) : i + 1)); const [sel, setSel] = useState(days[0]);
  return (
    <Sheet variant="center" onClose={close} title={mode === 'back' ? 'Backfill' : 'Advance log'} subtitle={mode === 'back' ? 'Choose an earlier date for this meal log.' : 'Choose a future date for this meal log.'} footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>CANCEL</Btn><Btn className="flex-1" onClick={() => useUI.getState().replace('logChooser', { date: sel })}>{mode === 'back' ? 'Backfill this date' : 'Log in advance'}</Btn></div>}>
      <div role="radiogroup" aria-label="Date" className="max-h-64 space-y-1 overflow-y-auto pt-1">{days.map((d) => <button key={d} role="radio" aria-checked={sel === d} onClick={() => setSel(d)} className={cx('flex min-h-[44px] w-full items-center justify-between rounded-xl px-4 text-left font-semibold', sel === d ? 'bg-brand-600 text-white' : 'bg-black/5 dark:bg-white/10')}><span>{relDay(d, t) === shortDate(d) ? longDate(d) : relDay(d, t)}</span><span className="text-xs opacity-70">{shortDate(d)}</span></button>)}</div>
    </Sheet>
  );
}

export function AllLogs({ close }: OP) {
  const meals = useNutrition((s) => s.meals); const open = useUI((s) => s.open); const dates = useMemo(() => [...new Set(meals.map((m) => m.date))].sort().reverse(), [meals]);
  return (<Sheet onClose={close} title="All logs" variant="full">{dates.length === 0 ? <Empty icon="flame" title="Log your first meal" text="Tap the + button to start." /> : dates.map((d) => (<section key={d} className="mb-4"><Label className="mb-1">{longDate(d)}</Label><ul className="space-y-1.5">{meals.filter((m) => m.date === d).sort((a, b) => a.time.localeCompare(b.time)).map((m) => <li key={m.id}><button onClick={() => open('mealDetail', { id: m.id })} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-3 text-left shadow-card dark:bg-night-card"><span className="min-w-0"><span className="block break-words font-semibold">{m.name}</span><span className="text-xs text-ink-2 dark:text-white/60">{m.slot} · {m.time}</span></span><b className="tabular">{r0(effective(m).kcal)}</b></button></li>)}</ul></section>))}</Sheet>);
}

export function MealDetail({ p, close }: OP) {
  const { meals, updateMeal, deleteMeal, addMeal } = useNutrition(); const open = useUI((s) => s.open); const m = meals.find((x) => x.id === p.id); const [confirm, setConfirm] = useState(false);
  if (!m) return <Sheet onClose={close} title="Meal not found"><Empty title="This entry was deleted." /></Sheet>;
  const e = effective(m);
  const rows: [string, number, string, string][] = [['Protein', e.p, '#B3C77E', 'g'], ['Fats', e.f, '#EBC95C', 'g'], ['Carbs', e.c, '#D9A0C0', 'g'], ['Fiber', e.fiber, '#A9B8F0', 'g'], ['Sugar', e.sugar, '#D9A0C0', 'g'], ['Sodium', e.sodium, '#7FD6BD', 'mg'], ['Cholesterol', e.chol, '#EBC95C', 'mg']];
  const mx = Math.max(...rows.map((r) => r[1]), 1);
  return (
    <Sheet onClose={close} variant="full" caption={`${m.slot} · ${shortDate(m.date)} · ${m.time}`} title={m.name} subtitle={m.desc}
      footer={confirm ? <div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={() => setConfirm(false)}>Keep</Btn><Btn v="danger" className="flex-1" onClick={() => { deleteMeal(m.id); close(); }}>Yes, delete</Btn></div> : <div className="grid grid-cols-3 gap-2 pb-1"><Btn v="outline" onClick={() => open('editMeal', { id: m.id })}>EDIT</Btn><Btn v="outline" onClick={() => { const { id, ...rest } = m; void id; addMeal({ ...rest, date: getToday(), time: hhmm() }); useUI.getState().say('Re-logged today'); close(); }}>RE-LOG</Btn><Btn v="danger" onClick={() => setConfirm(true)}>DELETE</Btn></div>}>
      <div className="space-y-3 pt-2">
        <button onClick={() => open('editMeal', { id: m.id })} className="flex w-full items-center justify-between rounded-2xl bg-kcal-soft p-4 text-left text-kcal-ink dark:bg-kcal/20 dark:text-kcal"><span className="flex items-center gap-2 text-3xl font-extrabold tabular"><Icon n="flame" size={26} />{r0(e.kcal)} kcal</span><span className="text-xs font-bold">EDIT · {r0(e.grams)} g</span></button>
        <Card><ul className="space-y-2.5">{rows.map(([l, v, c, u]) => <li key={l}><div className="flex justify-between text-sm"><span>{l}</span><b className="tabular">{v.toFixed(1)}{u}</b></div><Bar pct={v / mx} color={c} h={6} label={l} /></li>)}</ul></Card>
        <Card><label htmlFor="portion" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-ink-2 dark:text-white/60">Portion · {m.portion}%</label><input id="portion" type="range" min={25} max={100} step={25} value={m.portion} onChange={(ev) => updateMeal(m.id, { portion: Number(ev.target.value) })} className="w-full accent-brand-600" aria-valuetext={`${m.portion} percent`} /><div className="flex justify-between text-xs text-ink-3"><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div></Card>
        <div><Label className="mb-1">Meal</Label><div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} on={m.slot === s} onClick={() => updateMeal(m.id, { slot: s })}>{s}</Chip>)}</div></div>
      </div>
    </Sheet>
  );
}

export function EditMeal({ p, close }: OP) {
  const { meals, updateMeal } = useNutrition(); const m = meals.find((x) => x.id === p.id); const [unit, setUnit] = useState<'g' | 'oz'>('g');
  const base = useMemo(() => (m ? effective(m) : null), [m]);
  const [f, setF] = useState(() => ({ name: m?.name ?? '', slot: m?.slot ?? ('Snacks' as MealSlot), grams: base?.grams ?? 0, kcal: base?.kcal ?? 0, p: base?.p ?? 0, c: base?.c ?? 0, f: base?.f ?? 0, fiber: base?.fiber ?? 0 }));
  if (!m || !base) return null;
  const OZ = 28.3495; const shown = unit === 'g' ? f.grams : Math.round((f.grams / OZ) * 100) / 100;
  /** Changing the amount rescales calories & macros proportionally (spec). */
  const setAmount = (v: number) => { const g = unit === 'g' ? v : v * OZ; const k = base.grams ? g / base.grams : 1; setF((x) => ({ ...x, grams: g, kcal: Math.round(base.kcal * k), p: Math.round(base.p * k * 10) / 10, c: Math.round(base.c * k * 10) / 10, f: Math.round(base.f * k * 10) / 10, fiber: Math.round(base.fiber * k * 10) / 10 })); };
  const num = (k: 'kcal' | 'p' | 'c' | 'f' | 'fiber') => (v: number) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Sheet onClose={close} title="Edit meal" subtitle="Adjust portions or enter nutrition from your food label." footer={<div className="flex gap-2 pb-1"><Btn v="ghost" className="flex-1" onClick={close}>Cancel</Btn><Btn className="flex-1" onClick={() => { updateMeal(m.id, { name: f.name.trim() || m.name, slot: f.slot, grams: f.grams, kcal: f.kcal, p: f.p, c: f.c, f: f.f, fiber: f.fiber, portion: 100, sugar: base.sugar * (base.grams ? f.grams / base.grams : 1), sodium: base.sodium * (base.grams ? f.grams / base.grams : 1), chol: base.chol * (base.grams ? f.grams / base.grams : 1) }); close(); }}>Save changes</Btn></div>}>
      <div className="space-y-3 pt-1"><div className="flex flex-wrap gap-2">{MEAL_SLOTS.map((s) => <Chip key={s} on={f.slot === s} onClick={() => setF({ ...f, slot: s })}>{s}</Chip>)}</div>
        <Input label="Food name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="flex items-end gap-2"><div className="flex-1"><NumInput label={`Amount (${unit})`} value={shown || ''} onChange={setAmount} step={unit === 'g' ? 1 : 0.1} /></div><div className="flex rounded-full bg-black/5 p-1 dark:bg-white/10">{(['g', 'oz'] as const).map((u) => <button key={u} aria-pressed={unit === u} onClick={() => setUnit(u)} className={cx('min-h-[36px] rounded-full px-4 text-sm font-semibold', unit === u && 'bg-white shadow dark:bg-brand-600')}>{u}</button>)}</div></div>
        <div className="grid grid-cols-2 gap-3"><NumInput label="Calories" value={f.kcal || ''} onChange={num('kcal')} /><NumInput label="Protein (g)" value={f.p || ''} onChange={num('p')} step={0.1} /><NumInput label="Carbs (g)" value={f.c || ''} onChange={num('c')} step={0.1} /><NumInput label="Fat (g)" value={f.f || ''} onChange={num('f')} step={0.1} /><NumInput label="Fiber (g)" value={f.fiber || ''} onChange={num('fiber')} step={0.1} /></div>
        <Card><Label>Meal total</Label><p className="text-3xl font-extrabold text-kcal-ink tabular dark:text-kcal">{r0(f.kcal)} kcal</p><p className="text-sm text-ink-2 dark:text-white/60">P {f.p.toFixed(1)}g · C {f.c.toFixed(1)}g · F {f.f.toFixed(1)}g · Fiber {f.fiber.toFixed(1)}g</p></Card></div>
    </Sheet>
  );
}
void Field;
