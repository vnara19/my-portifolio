"use client";
import {TrashIcon} from '@phosphor-icons/react/dist/ssr';
import {useT} from '@/lib/i18n/provider';
import {FILE_SIDES,type TransactionFileRow} from '../domain/transaction-file';
import {normalizeLocaleNumberInput} from '../presentation/portfolio-format';
import {inputClass} from './edit-dialogs';
import {cn} from '@/lib/utils';
export const IMPORT_FIELDS=[['date','Date'],['symbol','Asset'],['side','Movement'],['currency','Currency'],['quantity','Quantity'],['price','Fill Price'],['commission','Commission'],['amount','Amount'],['notes','Notes'],['toCurrency','To Currency'],['toAmount','To Amount'],['feeCurrency','Fee Currency'],['scheduledDate','Scheduled Date'],['account','Account'],['id','Transaction ID']] as const;
const numeric=new Set(['quantity','price','commission','amount','toAmount']);
const manualSides=new Set(['Buy','Sell','Deposit','Withdrawal','Taxes and Fees','Conversion','Dividend','Coupon','Redemption']);
export function TransactionImportRow({row,excluded,busy,status,onToggle,onChange,onDetails,onRemove}:{row:TransactionFileRow;excluded:boolean;busy:boolean;status:string;onToggle:(checked:boolean)=>void;onChange:(key:keyof TransactionFileRow,value:string)=>void;onDetails?:()=>void;onRemove:()=>void}){
 const tr=useT(),disabled=busy||excluded;
 return <tr className={cn('border-t border-border/60',excluded&&'opacity-40')}>
  <td className="px-2 py-1"><input type="checkbox" aria-label={tr('Select Row {0}',{0:row.row})} disabled={busy} checked={!excluded} onChange={event=>onToggle(event.target.checked)} className="mr-1 accent-primary"/>{row.row}</td>
  {IMPORT_FIELDS.map(([key,label])=>{
   const fieldClass=cn(inputClass,'h-10 min-w-16 sm:h-7 px-1.5 text-xs',key==='notes'?'w-28':key==='date'?'w-36':key==='side'?'w-28':'w-20');
   const name=`${tr(label)} ${row.row}`;
   return <td key={key} className="px-1 py-1">{key==='side'?<select aria-label={name} disabled={disabled} className={fieldClass} value={row.side} onChange={event=>onChange(key,event.target.value)}>{!FILE_SIDES.includes(row.side)?<option value={row.side}>{row.side}</option>:null}{FILE_SIDES.filter(side=>manualSides.has(side)||side===row.side).map(side=><option key={side} value={side}>{tr(side)}</option>)}</select>:['currency','toCurrency','feeCurrency'].includes(key)?<select aria-label={name} disabled={disabled} className={fieldClass} value={row[key]} onChange={event=>onChange(key,event.target.value)}>{key!=='currency'?<option value="">—</option>:<option value="" disabled>{tr('Select')}</option>}{row[key]&&!['USD','EUR','BRL'].includes(row[key])?<option value={row[key]}>{row[key]}</option>:null}{['USD','EUR','BRL'].map(code=><option key={code}>{code}</option>)}</select>:<input disabled={disabled} aria-label={name} title={row[key]} value={row[key]} onChange={event=>onChange(key,event.target.value)} onBlur={event=>{if(numeric.has(key)){const value=normalizeLocaleNumberInput(event.target.value);if(value!==null&&value!==row[key])onChange(key,value);}}} inputMode={numeric.has(key)?'decimal':undefined} className={fieldClass}/>}</td>;
  })}
  <td className="max-w-40 px-2 py-1 text-[10px] text-warning-foreground">{status}</td>
  <td className="px-2 py-1">{onDetails?<button type="button" disabled={disabled} className="text-[10px] text-primary underline" onClick={onDetails}>{tr('Details')}</button>:null}<button type="button" aria-label={tr('Remove Row {0}',{0:row.row})} disabled={busy} onClick={onRemove} className="grid size-10 place-items-center rounded text-destructive sm:size-8 hover:bg-destructive/10"><TrashIcon aria-hidden size={14}/></button></td>
 </tr>;
}
