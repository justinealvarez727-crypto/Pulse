import {Component,lazy,Suspense,useEffect,useState,type ReactNode} from 'react';import {AnimatePresence,motion} from 'framer-motion';import Auth from './Auth';import {api,pull,start,stop,wipe,flush,dirty} from './sync';import {useStore} from './store';import {sha} from './lib';
// Each view is its own chunk (code splitting); the error boundary keeps one broken view from blanking the app.
const V={Home:lazy(()=>import('./views/Home')),Transactions:lazy(()=>import('./views/Txs')),Reports:lazy(()=>import('./views/Reports')),Plan:lazy(()=>import('./views/Plan')),More:lazy(()=>import('./views/More'))};
const LABEL:Record<string,string>={Transactions:'Activity'};
class EB extends Component<{children:ReactNode},{e?:Error}>{state:{e?:Error}={};static getDerivedStateFromError(e:Error){return{e}}
 componentDidCatch(e:Error){console.error('[perf/err]',e)}
 render(){return this.state.e?<div role="alert" className="p-6"><p>Something went wrong.</p><button className="mt-3 rounded bg-emerald-500 px-3 py-2 text-black" onClick={()=>this.setState({e:undefined})}>Retry</button></div>:this.props.children}}
// Convenience lock only: the hash lives in the same browser storage as the data.
function Lock({pin,open}:{pin:string;open:()=>void}){const [v,setV]=useState('');const [bad,setBad]=useState(false);
 return <form className="mx-auto max-w-xs space-y-3 p-8" onSubmit={async e=>{e.preventDefault();if(await sha(v)===pin)open();else setBad(true)}}><label className="block">PIN<input autoFocus type="password" inputMode="numeric" className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 p-2" value={v} onChange={e=>setV(e.target.value)}/></label>{bad&&<p role="alert" className="text-red-400">Wrong PIN</p>}<button className="rounded bg-emerald-500 px-4 py-2 text-black">Unlock</button></form>}
function Shell({user,out}:{user:string;out:()=>void}){const [t,setT]=useState<keyof typeof V>('Home');const [n,setN]=useState(0);const C=V[t];const pin=useStore(s=>s.pin);const [ok,setOk]=useState(false);
 useEffect(()=>{const f=()=>{setT('Transactions');setN(x=>x+1)};addEventListener('mm:add',f);return()=>removeEventListener('mm:add',f)},[]); // lets Home chips open the add form
 if(pin&&!ok)return <Lock pin={pin} open={()=>setOk(true)}/>;
 return <div className="mx-auto min-h-dvh max-w-xl pb-32"><header className="flex justify-between p-4 pb-0 text-xs text-zinc-500"><span>{user}</span><button onClick={out}>Log out</button></header>
  <main id="main" className="p-4"><EB><Suspense fallback={<p role="status" className="animate-pulse text-zinc-500">Loading…</p>}>
   <AnimatePresence mode="wait"><motion.div key={t+n} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:.15}}><C/></motion.div></AnimatePresence></Suspense></EB></main>
  <button aria-label="Add transaction" onClick={()=>{sessionStorage.setItem('mm-add','1');setT('Transactions');setN(x=>x+1)}} className="fixed right-4 flex h-14 w-14 items-center justify-center rounded-full text-3xl shadow-lg" style={{bottom:'calc(88px + env(safe-area-inset-bottom))',background:'var(--t-fab)',color:'var(--t-fabInk)'}}>+</button>
  <nav aria-label="Primary" className="fixed inset-x-3 mx-auto flex max-w-xl gap-1 rounded-full p-1.5 shadow-lg" style={{bottom:'calc(12px + env(safe-area-inset-bottom))',background:'var(--t-card)'}}>
   {(Object.keys(V) as (keyof typeof V)[]).map(k=><button key={k} aria-current={k===t?'page':undefined} onClick={()=>setT(k)} className="min-h-11 flex-1 rounded-full text-sm font-medium" style={k===t?{background:'var(--t-dark)',color:'var(--t-heroInk)'}:{color:'var(--t-text)'}}>{LABEL[k]??k}</button>)}</nav></div>}
// Auth gate: ask the server who we are; offline with a cached login we fall back to local data and sync later.
export default function App(){const [u,setU]=useState<string|null|undefined>(undefined);
 const done=async(n:string)=>{await pull();start();localStorage.setItem('mm-user',n);setU(n)};
 useEffect(()=>{api('/api/auth?a=me',undefined,'GET').then(j=>done(j.username)).catch((e:{status?:number})=>{const c=localStorage.getItem('mm-user');if(e.status===undefined&&c){start();setU(c)}else setU(null)})},[]);
 if(u===undefined)return <p role="status" className="p-6 text-zinc-500">Loading…</p>;
 if(u===null)return <Auth done={done}/>;
 return <Shell user={u} out={async()=>{await flush();if(dirty()&&!confirm('Some changes have not synced yet. Log out and lose them?'))return;stop();try{await api('/api/auth?a=logout',{})}catch{}wipe();setU(null)}}/>}
