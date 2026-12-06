import {useState} from 'react';import {useStore} from '../store';import {peso,periodStart,iso,today,parts,cfg} from '../lib';
const top=(c:string)=>c.split(' › ')[0];const T=(k:string)=>`var(--t-${k})`;const card={background:T('card')};
const COL=['#34d399','#38bdf8','#a78bfa','#fbbf24','#fb7185','#f472b6','#94a3b8'];
function Donut({rows}:{rows:[string,number][]}){const t=rows.reduce((a,r)=>a+r[1],0)||1;let o=0;
 return <svg viewBox="0 0 42 42" role="img" aria-label="Expense share by category" className="mx-auto mb-3 h-40 w-40 -rotate-90"><circle cx="21" cy="21" r="15.9" fill="none" strokeWidth="6" style={{stroke:'var(--color-zinc-800)'}}/>{rows.slice(0,7).map(([k,v],i)=>{const p=v/t*100;const e=<circle key={k} cx="21" cy="21" r="15.9" fill="none" stroke={COL[i]} strokeWidth="6" strokeDasharray={`${p} ${100-p}`} strokeDashoffset={-o}/>;o+=p;return e})}</svg>}
function Bars({rows,c}:{rows:[string,number][];c:string}){const m=rows[0]?.[1]||1;return <ul className="space-y-2">{rows.length===0&&<li className="text-sm text-zinc-500">No data</li>}{rows.map(([k,v])=><li key={k}><div className="flex justify-between text-sm"><span>{k}</span><span>{peso(v)}</span></div><div className="h-2 rounded bg-zinc-800"><div className={`h-2 rounded ${c}`} style={{width:`${v/m*100}%`}}/></div></li>)}</ul>}
// Bento reports: dark hero tile with net income, then rounded cards for the charts.
export default function Reports(){const {txs,wallets,prefs}=useStore();const [p,setP]=useState('month');const [w,setW]=useState('all');
 const R=(id:string)=>{const c=wallets.find(x=>x.id===id)?.cur;return c&&c!=='PHP'?prefs.rates[c]??1:1};
 const from=periodStart(p);const L=txs.filter(t=>t.date>=from&&(w==='all'||t.walletId===w));
 const sum=(ty:string)=>L.filter(t=>t.type===ty).reduce((a,t)=>a+t.amount*R(t.walletId),0);
 const by=(ty:string):[string,number][]=>{const m:Record<string,number>={};L.filter(t=>t.type===ty).forEach(t=>parts(t).forEach(x=>{m[top(x.category)]=(m[top(x.category)]??0)+x.amount*R(t.walletId)}));return Object.entries(m).sort((a,b)=>b[1]-a[1])};
 const inc=sum('income'),exp=sum('expense');const days=Math.max(1,Math.round((+new Date(today()+'T00:00')-+new Date(from+'T00:00'))/864e5)+1);
 const wk:Record<string,{i:number;e:number}>={};
 L.forEach(t=>{const d=new Date(t.date+'T00:00');d.setDate(d.getDate()-((d.getDay()-cfg.weekStart+7)%7));const k=iso(d).slice(5);const b=wk[k]??{i:0,e:0};if(t.type==='income')b.i+=t.amount*R(t.walletId);if(t.type==='expense')b.e+=t.amount*R(t.walletId);wk[k]=b});
 const mx=Math.max(1,...Object.values(wk).flatMap(b=>[b.i,b.e]));const sub={color:T('heroSub')};
 return <div className="space-y-3"><div className="flex gap-2"><select aria-label="Period" className="rounded border border-zinc-700 bg-zinc-900 p-2" value={p} onChange={e=>setP(e.target.value)}>{['week','month','quarter','year'].map(x=><option key={x}>{x}</option>)}</select>
  <select aria-label="Wallet" className="rounded border border-zinc-700 bg-zinc-900 p-2" value={w} onChange={e=>setW(e.target.value)}><option value="all">All wallets</option>{wallets.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
  <section aria-label="Net income" className="rounded-3xl p-5" style={{background:T('dark'),color:T('heroInk')}}><p className="text-sm" style={sub}>Net income</p><p className="text-4xl font-bold">{peso(inc-exp)}</p>
   <div className="mt-3 grid grid-cols-3 gap-2 text-sm"><div><p style={sub}>Income</p><p className="font-semibold" style={{color:T('heroPos')}}>{peso(inc)}</p></div><div><p style={sub}>Expense</p><p className="font-semibold">{peso(exp)}</p></div><div><p style={sub}>Daily avg</p><p className="font-semibold">{peso(exp/days)}</p></div></div></section>
  <section className="rounded-3xl p-4" style={card}><h2 className="mb-2">Expense by category</h2><Donut rows={by('expense')}/><Bars rows={by('expense')} c="bg-red-400"/></section>
  <section className="rounded-3xl p-4" style={card}><h2 className="mb-2">Income by category</h2><Bars rows={by('income')} c="bg-emerald-500"/></section>
  <section className="rounded-3xl p-4" style={card}><h2 className="mb-2">Weekly trend (week starting)</h2><ul className="space-y-3">{Object.entries(wk).sort().map(([k,b])=><li key={k}><div className="flex justify-between text-sm"><span>{k}</span><span>+{peso(b.i)} / −{peso(b.e)} = {peso(b.i-b.e)}</span></div>
   <div aria-hidden className="h-2 rounded bg-zinc-800"><div className="h-2 rounded bg-emerald-500" style={{width:`${b.i/mx*100}%`}}/></div><div aria-hidden className="mt-1 h-2 rounded bg-zinc-800"><div className="h-2 rounded bg-red-400" style={{width:`${b.e/mx*100}%`}}/></div></li>)}</ul></section></div>}
