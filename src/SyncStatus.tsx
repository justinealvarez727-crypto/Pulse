import {useEffect,useState} from 'react';import {info,onStatus,syncNow} from './sync';
// Settings card: online/offline state, pending changes, last sync, manual "Sync now".
export default function SyncStatus(){const [,n]=useState(0);const [busy,setBusy]=useState(false);useEffect(()=>onStatus(()=>n(x=>x+1)),[]);const i=info();
 return <section className="space-y-2 rounded-lg border border-zinc-800 p-3"><h2 className="font-medium">Sync &amp; offline</h2>
  <p className="text-sm text-zinc-400">The app works online and offline. Changes you make offline stay on this device and sync automatically when you are back online.</p>
  <p role="status" className="text-sm"><span aria-hidden className={i.online?'text-emerald-400':'text-orange-400'}>●</span> {i.online?'Online':'Offline'} · {i.pending?'Changes waiting to sync':'All changes synced'}{i.last>0&&` · last sync ${new Date(i.last).toLocaleString()}`}</p>
  {i.err&&<p role="alert" className="text-sm text-orange-400">{i.err}</p>}
  <button disabled={busy||!i.online} className="rounded bg-zinc-800 px-3 py-1 text-sm disabled:opacity-50" onClick={async()=>{setBusy(true);await syncNow();setBusy(false)}}>Sync now</button></section>}
