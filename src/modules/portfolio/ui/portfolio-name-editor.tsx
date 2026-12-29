'use client';
import {useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {useT} from '@/lib/i18n/provider';
import {renamePortfolioAction} from '@/app/actions/portfolios';
import {inputClass,secondaryButtonClass} from './edit-dialogs';
export function PortfolioNameEditor({name}:{name:string}){const tr=useT(),router=useRouter(),[value,setValue]=useState(name),[busy,start]=useTransition(),[error,setError]=useState('');return <section className="premium-panel mt-6 rounded-2xl p-5"><h2 className="text-base font-semibold">{tr('Portfolio Name')}</h2><form className="mt-3 flex gap-2" onSubmit={e=>{e.preventDefault();start(async()=>{const r=await renamePortfolioAction(value);if(r.ok)router.refresh();else setError(r.message);});}}><input aria-label={tr('Portfolio Name')} value={value} onChange={e=>setValue(e.target.value)} className={inputClass} required maxLength={80} disabled={busy}/><button className={secondaryButtonClass} disabled={busy||value.trim()===name}>{tr('Save')}</button></form>{error?<p role="alert" className="mt-2 text-xs text-destructive">{tr.error(error)}</p>:null}</section>;}
