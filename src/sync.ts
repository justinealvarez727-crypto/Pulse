import {useStore} from './store';
export const api=async(p:string,body?:unknown,method='POST')=>{const res=await fetch(p,{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const j=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(j.error||'Request failed'),{status:res.status});return j};
// New accounts start empty (sample data is local-only).
const EMPTY:Partial<ReturnType<typeof useStore.getState>>={wallets:[{id:'cash',name:'Cash',kind:'basic',balance:0}],txs:[],debts:[],budgets:[],bills:[],events:[],cats:[],defaultId:'cash',hide:false,travelId:undefined,pin:undefined};
type D=Record<string,any>;const LS=localStorage;
const KEYS=['wallets','txs','debts','budgets','bills','events','cats'];
const idOf=(x:D)=>x.id??`${x.name}|${x.type}`;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
// Three-way merge so offline edits are never overwritten: base = last synced copy, local = this device, server = latest.
// Items added/edited here win; items deleted here stay deleted; everything else follows the server. Wallet balances apply this device's delta on top of the server balance.
const merge3=(base:D,local:D,server:D):D=>{const out:D={...server};
 for(const k of Object.keys(local)){if(KEYS.includes(k))continue;out[k]=same(local[k],base[k])?server[k]:local[k]}
 for(const k of KEYS){const m=(a?:D[])=>new Map<string,D>((a??[]).map(x=>[idOf(x),x]));const B=m(base[k]),L=m(local[k]),S=m(server[k]);const r:D[]=[];
  for(const [i,s] of S){if(B.has(i)&&!L.has(i))continue;const l=L.get(i),b=B.get(i);
   r.push(l&&!same(l,b)?(k==='wallets'?{...l,balance:s.balance+l.balance-(b?.balance??0)}:l):s)}
  for(const [i,l] of L)if(!S.has(i)&&!B.has(i))r.push(l);
  out[k]=k==='txs'?r.sort((a,b)=>b.date.localeCompare(a.date)):r}
 return out};
// Status feed for the Settings screen (info() + onStatus()).
const subs=new Set<()=>void>();const emit=()=>subs.forEach(f=>f());let err='';
export const onStatus=(f:()=>void)=>{subs.add(f);return()=>{subs.delete(f)}};
export const info=()=>({online:navigator.onLine,pending:LS.getItem('mm-dirty')==='1',last:+(LS.getItem('mm-last')??0),err});
let rev=+(LS.getItem('mm-rev')??0),timer:ReturnType<typeof setTimeout>,off:(()=>void)|undefined,applying=false;
const snap=():D=>JSON.parse(JSON.stringify(useStore.getState()));
const apply=(d:object)=>{applying=true;useStore.setState(d);applying=false};
const saved=(r:number,d:D)=>{rev=r;LS.setItem('mm-rev',String(r));LS.setItem('mm-base',JSON.stringify(d));LS.setItem('mm-last',String(Date.now()));err='';emit()};
export const dirty=()=>LS.getItem('mm-dirty')==='1'; // true while this device has changes the server hasn't received
export async function pull(){const j=await api('/api/data',undefined,'GET');const base=LS.getItem('mm-base');
 if(dirty()){apply(base&&j.data?merge3(JSON.parse(base),snap(),j.data):snap());rev=j.rev;LS.setItem('mm-rev',String(rev));await push();return}
 apply(j.data??EMPTY);saved(j.rev,snap());if(!j.data)await push()}
export async function push(){const d=snap();
 try{const j=await api('/api/data',{rev,data:d},'PUT');saved(j.rev,d);if(same(snap(),d)){LS.removeItem('mm-dirty');emit()}}
 catch(e){if((e as {status?:number}).status===409)await pull();else{err=navigator.onLine?'Sync failed. It will retry on your next change.':'';emit();console.error('[sync]',e)}}}
export const syncNow=async()=>{err='';try{await pull()}catch{err=navigator.onLine?'Sync failed. Try again.':'You are offline.'}emit()};
export const flush=async()=>{if(dirty())await push()};
export const start=()=>{stop();const un=useStore.subscribe(()=>{if(applying)return;LS.setItem('mm-dirty','1');emit();clearTimeout(timer);timer=setTimeout(push,800)});
 const on=()=>{emit();if(dirty())push()},offl=()=>emit(); // back online: push (merging first if the server moved on)
 addEventListener('online',on);addEventListener('offline',offl);off=()=>{un();removeEventListener('online',on);removeEventListener('offline',offl)}};
export const stop=()=>{clearTimeout(timer);off?.();off=undefined};
export const wipe=()=>{['money-manager','mm-user','mm-rev','mm-base','mm-dirty','mm-last'].forEach(k=>LS.removeItem(k));rev=0;apply(EMPTY)};
