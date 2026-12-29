'use client';
import {TrashIcon} from '@phosphor-icons/react/dist/ssr';
import {useT} from '@/lib/i18n/provider';
import {fileRowIssue,transactionFileRow,FILE_SIDES,type TransactionFileRow} from '../domain/transaction-file';
import {inputClass} from './edit-dialogs';
import {cn} from '@/lib/utils';
const labels={side:'Movement',symbol:'Asset',scheduledDate:'Scheduled Date',date:'Date',currency:'Currency',quantity:'Quantity',price:'Fill Price',commission:'Commission',amount:'Amount',toCurrency:'To Currency',toAmount:'To Amount',feeCurrency:'Fee Currency',notes:'Notes'} as const;
export function importCorrectionFields(row:TransactionFileRow):(keyof typeof labels)[]{
 const parsed=transactionFileRow.safeParse(row);
 if(!parsed.success){const keys=[...new Set(parsed.error.issues.map(issue=>issue.path[0]))].filter((key):key is keyof typeof labels=>typeof key==='string'&&key in labels);if(keys.length)return keys;}
 if(row.notes.length>128)return ['notes'];
 if(!row.currency)return ['currency'];
 if(row.commission===''&&['Buy','Sell','Conversion'].includes(row.side))return ['commission'];
 const issue=fileRowIssue(row)??'';
 if(issue.includes('scheduled'))return ['scheduledDate'];
 if(issue.includes('Quantity and Fill Price'))return ['quantity','price'];
 if(issue.includes('Symbol'))return ['symbol'];
 if(row.side==='Conversion')return ['amount','toCurrency','toAmount','commission','feeCurrency'];
 if(['Buy','Sell'].includes(row.side))return ['quantity','price','commission'];
 return ['amount'];
}
export function ImportRowCorrection({row,message,busy,onChange,onRemove}:{row:TransactionFileRow;message:string;busy:boolean;onChange:(key:keyof TransactionFileRow,value:string)=>void;onRemove:()=>void}){
 const tr=useT(),keys=importCorrectionFields(row);
 return <section className="rounded-xl border border-destructive/60 bg-destructive/5 p-3" aria-label={`${tr('Row')} ${row.row}`}><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium">{tr('Row')} {row.row} · {row.symbol||tr(row.side)}</p><button type="button" aria-label={tr('Remove Row {0}',{0:row.row})} disabled={busy} onClick={onRemove} className="grid size-8 shrink-0 place-items-center rounded-lg text-destructive hover:bg-destructive/10"><TrashIcon aria-hidden size={14}/></button></div><p role="alert" className="text-[11px] text-destructive">{message}</p><div className="mt-2 grid grid-cols-2 gap-2">{keys.map(key=><label key={key} className="grid gap-1 text-[10px] text-destructive">{tr(labels[key])}{key==='side'?<select aria-label={`${tr(labels[key])} ${row.row}`} aria-invalid disabled={busy} className={cn(inputClass,'border-destructive/60')} value={row.side} onChange={event=>onChange('side',event.target.value)}>{FILE_SIDES.map(side=><option key={side} value={side}>{tr(side)}</option>)}</select>:['currency','toCurrency','feeCurrency'].includes(key)?<select aria-label={`${tr(labels[key])} ${row.row}`} aria-invalid disabled={busy} className={cn(inputClass,'border-destructive/60')} value={row[key]} onChange={event=>onChange(key,event.target.value)}><option value="">{tr('Select')}</option>{['USD','EUR','BRL'].map(code=><option key={code}>{code}</option>)}</select>:<input aria-label={`${tr(labels[key])} ${row.row}`} aria-invalid disabled={busy} className={cn(inputClass,'border-destructive/60')} value={row[key]} inputMode={['quantity','price','commission','amount','toAmount'].includes(key)?'decimal':undefined} onChange={event=>onChange(key,event.target.value)}/>}</label>)}</div></section>;
}
