"use client";
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog} from '@base-ui/react/dialog';
import {UploadSimpleIcon,DownloadSimpleIcon,XIcon,CheckCircleIcon} from '@phosphor-icons/react/dist/ssr';
import {useT} from '@/lib/i18n/provider';
import {readTransactionFile} from '../presentation/read-transaction-file';
import {fileRowIssue,type TransactionFileRow} from '../domain/transaction-file';
import {matchingFileAssets,fillFileTradeCurrencies,fileListingIssue} from '../domain/transaction-symbol';
import {importAddition,type TransactionImportRequest} from '../domain/transaction-import';
import {TransactionImportRow,IMPORT_FIELDS} from './transaction-import-row';
import {PositionFormDialog,type PositionFormMonth} from './position-form-dialog';
import type {EditingCatalog} from '../application/get-editing-catalog';
import {backdropClass,secondaryButtonClass,primaryButtonClass} from './edit-dialogs';
import {Prisma} from '@/generated/prisma/browser';
import {cn} from '@/lib/utils';

type Context={catalog:EditingCatalog;assets:{id:string;name:string;ticker:string|null;quoteSymbol:string|null;assetType:string|null;baseCurrency:string;fileSymbol?:string|null}[];month:Omit<PositionFormMonth,'referenceDate'>&{referenceDate:string}};
type Check={token:string;imported:number;skipped:number};
const cashSides=new Set(['Deposit','Withdrawal','Taxes and Fees','Conversion']);
const control='inline-flex h-10 min-w-10 shrink-0 items-center justify-center sm:h-8 sm:min-w-0 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground outline-none hover:bg-muted/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';
const popup='fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none';
export function TransactionFileControls(){
 const tr=useT(),router=useRouter();
 const [open,setOpen]=useState(false),[download,setDownload]=useState(false),[rows,setRows]=useState<TransactionFileRow[]>([]),[excluded,setExcluded]=useState<Set<number>>(new Set()),[bindings,setBindings]=useState<Record<string,string>>({}),[prepared,setPrepared]=useState<TransactionImportRequest['prepared']>({}),[replace,setReplace]=useState(false),[context,setContext]=useState<Context|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[check,setCheck]=useState<Check|null>(null),[detail,setDetail]=useState<number|null>(null),[fileName,setFileName]=useState(''),[ack,setAck]=useState(false),[success,setSuccess]=useState(false),[page,setPage]=useState(0);
 const [downloadBusy,setDownloadBusy]=useState(false),[downloadError,setDownloadError]=useState('');
 const fileRef=useRef<HTMLInputElement>(null),contextRef=useRef<Context|null>(null);
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  fetch('/api/transactions/import',{signal:controller.signal}).then(async response=>{if(!response.ok)throw new Error('Import is unavailable. Refresh and try again.');return response.json();}).then(data=>{if(!controller.signal.aborted){contextRef.current=data;setContext(data);setRows(current=>fillFileTradeCurrencies(current,data.assets));}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return()=>controller.abort();
 },[open]);
 const resetCheck=()=>{setCheck(null);setAck(false);setError('');};
 const assetFor=(row:TransactionFileRow)=>{
  const chosen=bindings[row.symbol];if(chosen)return context?.assets.find(a=>a.id===chosen);
  const candidates=matchingFileAssets(row.symbol,context?.assets??[]);
  return candidates.length===1?candidates[0]:undefined;
 };
 const active=rows.filter(row=>!excluded.has(row.row));
 const rowsById=new Map(rows.map(row=>[row.row,row]));
 const draftKinds=new Map<string,string>();
 for(const [id,value] of Object.entries(prepared)){const row=rowsById.get(Number(id));if(row&&!excluded.has(Number(id)))draftKinds.set(row.symbol,value.addition.newAsset?.kind??'listed');}
 const hasDraft=(row:TransactionFileRow)=>draftKinds.has(row.symbol);
 const issue=(row:TransactionFileRow)=>{
  if(row.id)return null;
  if(!row.currency&&!assetFor(row)&&!hasDraft(row)&&!cashSides.has(row.side))return 'Complete Asset Details';
  const base=fileRowIssue(row);if(base)return base;
  const asset=assetFor(row),kind=asset?.assetType??draftKinds.get(row.symbol);
  if(asset){const listingIssue=fileListingIssue(row.symbol,asset);if(listingIssue)return listingIssue;}
  if(row.commission===''&&(row.side==='Conversion'||['Buy','Sell'].includes(row.side)&&kind&&!['fixed-income','international-bond'].includes(kind)))return 'Enter the commission, or 0 if none.';
  return !cashSides.has(row.side)&&!asset&&!hasDraft(row)?'Complete Asset Details':null;
 };
 const pending=active.filter(row=>issue(row));
 const groupedRows=new Map<string,TransactionFileRow[]>();
 for(const row of rows)if(!cashSides.has(row.side)){const group=groupedRows.get(row.symbol)??[];group.push(row);groupedRows.set(row.symbol,group);}
 const groups=[...groupedRows.keys()];
 const plan:TransactionImportRequest={rows:active,replace,bindings,prepared:Object.fromEntries(Object.entries(prepared).filter(([id])=>!excluded.has(Number(id))))};
 const loadFile=async(file:File)=>{
  resetCheck();setBusy(true);
  try{const parsed=await readTransactionFile(file);setRows(fillFileTradeCurrencies(parsed,contextRef.current?.assets??[]));setPage(0);setFileName(file.name);setExcluded(new Set());setBindings({});setPrepared({});setSuccess(false);}catch(e){setError(e instanceof Error?e.message:'Choose a valid transaction file.');}finally{setBusy(false);}
 };
 const downloadHistory=async()=>{
  setDownloadBusy(true);setDownloadError('');
  try{
   const response=await fetch('/api/transactions/export');
   if(!response.ok){const result=await response.json();throw new Error(result.symbol?tr('Confirm the listing exchange for {0} before exporting.',{0:result.symbol}):tr.error(result.message??'Could not export transactions.'));}
   const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download=/filename="([^"]+)"/.exec(response.headers.get('content-disposition')??'')?.[1]??'portfolio.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setDownload(false);
  }catch(error){setDownloadError(error instanceof Error?error.message:tr('Could not export transactions.'));}finally{setDownloadBusy(false);}
 };
 const send=async(mode:'check'|'apply')=>{
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/transactions/import',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode,plan,token:check?.token,confirmation:mode==='apply'?'IMPORT':undefined})});
   const result=await response.json();if(!response.ok)throw new Error(result.message);
   if(mode==='check')setCheck(result);else{setSuccess(true);setRows([]);setCheck(null);router.refresh();}
  }catch(e){setCheck(null);setAck(false);setError(e instanceof Error?e.message:'Import failed. No changes were saved.');}finally{setBusy(false);}
 };
 const update=(row:number,key:keyof TransactionFileRow,value:string)=>{resetCheck();setRows(current=>current.map(r=>r.row===row?{...r,[key]:value}:r));setPrepared(current=>{const next={...current};delete next[String(row)];return next;});};
 const selectedDetail=rows.find(row=>row.row===detail);
 const translatedError=(message:string)=>{const translated=tr(message);if(translated!==message)return translated;const match=/^Row (\d+): ([\s\S]*)$/.exec(message);return match?`${tr('Row')} ${match[1]}: ${tr.error(match[2])}`:tr.error(message);};
 return <>
  <div className="ml-auto flex shrink-0 items-center gap-1" data-testid="transaction-file-controls"><button type="button" aria-label={tr('Upload')} title={tr('Upload')} className={control} onClick={()=>{setOpen(true);setSuccess(false);if(!rows.length)setReplace(false);}}><UploadSimpleIcon aria-hidden size={14}/><span className="hidden sm:inline">{tr('Upload')}</span></button><button type="button" aria-label={tr('Download')} title={tr('Download')} className={control} onClick={()=>{setDownloadError('');setDownload(true);}}><DownloadSimpleIcon aria-hidden size={14}/><span className="hidden sm:inline">{tr('Download')}</span></button></div>
  <Dialog.Root open={download} onOpenChange={setDownload}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={cn(popup,'max-w-sm')}>
   <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><Dialog.Title className="text-sm font-semibold">{tr('Download Transactions')}</Dialog.Title><Dialog.Close aria-label={tr('Close')} className={control}><XIcon aria-hidden size={16}/></Dialog.Close></header>
   <Dialog.Description className="px-4 py-4 text-xs leading-relaxed text-muted-foreground">{tr('Export your complete history as CSV.')}</Dialog.Description>
   {downloadError?<p role="alert" className="px-4 pb-3 text-xs text-destructive">{downloadError}</p>:null}
   <footer className="flex items-center justify-end gap-2 border-t border-border px-4 py-3"><Dialog.Close className={secondaryButtonClass}>{tr('Cancel')}</Dialog.Close><button type="button" disabled={downloadBusy} className={primaryButtonClass} onClick={()=>void downloadHistory()}><DownloadSimpleIcon aria-hidden size={14}/>{tr(downloadBusy?'Preparing…':'Download CSV')}</button></footer>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>
  <Dialog.Root open={open} onOpenChange={next=>{if(!busy){setOpen(next);if(!next){setCheck(null);setAck(false);}}}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={cn(popup,rows.length?'max-w-[70rem]':'max-w-md')}>
   <header className="flex items-center justify-between border-b border-border px-4 py-3"><Dialog.Title className="text-sm font-semibold">{tr('Upload Transactions')}</Dialog.Title><Dialog.Close aria-label={tr('Close')} disabled={busy} className={control}><XIcon aria-hidden size={16}/></Dialog.Close></header>
   <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
    <div className="space-y-1.5"><Dialog.Description className="text-xs leading-relaxed text-muted-foreground">{tr('CSV or XLSX · Up to 25 MB')}</Dialog.Description>
     <a href="/api/transactions/export?example=1" download className="inline-block rounded text-xs text-primary underline underline-offset-2 outline-none hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring">{tr('Download Example')}</a></div>
    <input ref={fileRef} type="file" accept=".csv,.xlsx" className="sr-only" aria-label={tr('Transaction File')} disabled={busy} onChange={event=>{const file=event.target.files?.[0];if(file)void loadFile(file);event.currentTarget.value='';}}/>
    <button type="button" disabled={busy} onClick={()=>fileRef.current?.click()} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const file=event.dataTransfer.files[0];if(file&&!busy)void loadFile(file);}} className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-5 text-left text-xs outline-none transition-colors hover:border-primary hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"><span className={cn('min-w-0',fileName?'break-all':'whitespace-nowrap')}>{fileName||tr('Drop Your File Here')}</span><span className={cn(secondaryButtonClass,'shrink-0 whitespace-nowrap')}>{tr('Browse')}</span></button>
    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={replace} disabled={busy} onChange={e=>{setReplace(e.target.checked);resetCheck();}} className="accent-primary"/>{tr('Replace Full Transaction History')}</label>
    {success?<p role="status" className="flex items-center gap-2 text-sm text-primary"><CheckCircleIcon aria-hidden size={16}/>{tr('Transactions imported.')}</p>:null}
    {rows.length?<>
     <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{tr('{0} selected · {1} pending',{0:active.length,1:pending.length})}</span></div>
     {replace?<p className="rounded-lg border border-warning/40 p-3 text-xs text-warning-foreground">{tr('Replacement removes the current transaction history and excluded assets from positions. Include the complete history of every existing asset you keep.')}</p>:null}
     <section aria-label={tr('Assets')} className="grid gap-2 sm:grid-cols-2">{groups.map(symbol=>{const group=groupedRows.get(symbol)!,first=group.find(r=>r.side==='Buy'&&!excluded.has(r.row)),enabled=group.some(r=>!excluded.has(r.row)),asset=assetFor(group[0]);return <div key={symbol} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2"><label className="flex min-w-0 flex-1 items-center gap-2 text-xs"><input type="checkbox" checked={enabled} disabled={busy} onChange={e=>{resetCheck();setExcluded(previous=>{const next=new Set(previous);for(const row of group)if(e.target.checked)next.delete(row.row);else next.add(row.row);return next;});}} className="accent-primary"/><span className="break-words">{symbol||tr('Unnamed Asset')}</span></label>{context?<select aria-label={tr('Match Asset')} disabled={busy||!enabled} value={asset?.id??''} onChange={e=>{resetCheck();const next={...bindings};if(e.target.value)next[symbol]=e.target.value;else delete next[symbol];setBindings(next);setRows(previous=>fillFileTradeCurrencies(previous,context.assets,next));}} className="max-w-40 rounded-md border border-border bg-background px-2 py-1 text-xs"><option value="">{tr('New Asset')}</option>{context.assets.map(a=><option key={a.id} value={a.id}>{a.ticker??''} {a.name}</option>)}</select>:null}{first&&(!first.id||!asset)?<button type="button" disabled={!context||busy||!enabled} onClick={()=>setDetail(first.row)} className="text-xs text-primary underline underline-offset-2">{tr(hasDraft(first)?'Edit Details':'Complete Details')}</button>:null}</div>;})}</section>
     <div className="max-h-80 overflow-auto rounded-xl border border-border"><table className="w-full min-w-[1050px] border-collapse text-left text-xs"><thead className="sticky top-0 z-10 bg-card text-muted-foreground"><tr>{['Row',...IMPORT_FIELDS.map(([,label])=>label),'Status','Actions'].map(label=><th key={label} className="px-2 py-2 font-medium">{tr(label)}</th>)}</tr></thead><tbody>{rows.slice(page*50,(page+1)*50).map(row=><TransactionImportRow key={row.row} row={row} excluded={excluded.has(row.row)} busy={busy} status={excluded.has(row.row)?tr('Excluded'):issue(row)?translatedError(issue(row)!):tr('Ready')} onChange={(key,value)=>update(row.row,key,value)} onToggle={checked=>{resetCheck();setExcluded(previous=>{const next=new Set(previous);if(checked)next.delete(row.row);else next.add(row.row);return next;});}} onDetails={row.side==='Buy'&&!row.id?()=>setDetail(row.row):undefined} onRemove={()=>{resetCheck();setExcluded(previous=>new Set(previous).add(row.row));}}/>)}</tbody></table></div>
     {rows.length>50?<div className="flex items-center justify-end gap-3 text-xs"><button type="button" className={control} disabled={busy||page===0} onClick={()=>setPage(value=>value-1)}>{tr('Previous')}</button><span className="font-mono text-muted-foreground">{page+1} / {Math.ceil(rows.length/50)}</span><button type="button" className={control} disabled={busy||(page+1)*50>=rows.length} onClick={()=>setPage(value=>value+1)}>{tr('Next')}</button></div>:null}
     {check?<div className="space-y-3 rounded-xl border border-primary/40 p-4"><p className="text-sm text-primary">{tr('Validated: {0} new rows · {1} existing rows',{0:check.imported,1:check.skipped})}</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)} className="mt-1 accent-primary"/>{tr(replace?'I confirm replacing the current history with these selected rows.':'I confirm adding these selected transactions.')}</label>{replace?<a href="/api/backup" download className="block text-xs text-primary underline">{tr('Download Current Backup')}</a>:null}</div>:null}
    </>:null}
    {error?<p role="alert" className="text-sm text-destructive">{translatedError(error)}</p>:null}
   </div>
   {rows.length?<footer className="flex items-center justify-end gap-2 border-t border-border px-4 py-3"><Dialog.Close disabled={busy} className={secondaryButtonClass}>{tr('Cancel')}</Dialog.Close>{check?<button type="button" disabled={busy||!ack} className={primaryButtonClass} onClick={()=>void send('apply')}>{tr(busy?'Importing…':'Confirm Import')}</button>:<button type="button" disabled={busy||!active.length||pending.length>0||!context} className={primaryButtonClass} onClick={()=>void send('check')}>{tr(busy?'Checking…':'Review Import')}</button>}</footer>:null}
  </Dialog.Popup></Dialog.Portal></Dialog.Root>
  {context&&selectedDetail?<PositionFormDialog open={detail!==null} formKey={detail??0} target={{mode:'add'}} importInitial={selectedDetail} catalog={context.catalog} month={{...context.month,referenceDate:new Date(context.month.referenceDate)}} occupied={new Set()} onOpenChange={next=>{if(!next)setDetail(null);}} onSaved={()=>setDetail(null)} prepareOnly={async raw=>{
   const candidate=raw as {monthId:string;addition:unknown};const parsed=importAddition.safeParse(candidate.addition);
   if(!parsed.success)return {ok:false,message:'Complete the required asset details.'};
   const addition=parsed.data,bond=addition.newAsset?.bondContract;
   const currency=addition.purchase?.currency??bond?.currency??'BRL';
   const purchaseDate=addition.purchase?.occurredOn??bond?.settlementDate??addition.newAsset?.appliedOn;
   if(!purchaseDate)return {ok:false,message:'Enter the purchase date.'};
   const amount=bond?.totalPaid??addition.purchase?.amountInvested??(!addition.purchase?addition.value:new Prisma.Decimal(addition.value).mul(addition.purchase.price).plus(new Prisma.Decimal(addition.purchase.commission).mul(addition.purchase.side==='SELL'?-1:1)).toDecimalPlaces(2).toFixed());
   const units=addition.purchase?addition.value:bond?new Prisma.Decimal(bond.faceAmount).div(bond.faceValuePerBond??1000).toFixed():addition.newAsset?.fixedIncomeContract?.purchaseQuantity??selectedDetail.quantity;
   const fill=(addition.purchase?.amountInvested?new Prisma.Decimal(addition.purchase.amountInvested).div(addition.value).toDecimalPlaces(8).toFixed():addition.purchase?.price)??(units&&new Prisma.Decimal(units).gt(0)?new Prisma.Decimal(amount).div(units).toDecimalPlaces(8).toFixed():selectedDetail.price);
   setRows(previous=>previous.map(row=>row.row===selectedDetail.row?{...row,date:purchaseDate,currency,quantity:units,price:fill,commission:addition.purchase?.commission??row.commission,amount:amount||row.amount}:row));
   setPrepared(previous=>({...previous,[selectedDetail.row]:{monthId:candidate.monthId,addition}}));resetCheck();
   return {ok:true,message:'Asset details ready.'};
  }}/>:null}
 </>;
}
