"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { CalendarBlankIcon, CheckIcon, PencilSimpleIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { DatePicker } from "@/components/ui/date-picker";
import { useT } from "@/lib/i18n/provider";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import type { EditActionResult } from "@/app/actions/edit-month";
import { cn } from "@/lib/utils";
const action = "grid size-7 shrink-0 sm:size-5 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-muted disabled:opacity-40";
/** Explicit Save/Cancel protects against accidental blur, scrolling and duplicate submissions. */
export function InlineTransactionCell({value, children, label, type="number", disabled=false, onSave, onSaved, maxLength=128, minDate, maxDate, align="right"}: {
  value: string; children: ReactNode; label: string; type?: "number" | "date" | "text"; disabled?: boolean;
  onSave?: (value: string) => Promise<EditActionResult>; onSaved?: (result: EditActionResult) => void; maxLength?: number; minDate?:string; maxDate?:string; align?:"left"|"right";
}) {
  const tr=useT(), errorId=useId(), trigger=useRef<HTMLButtonElement>(null);
  const [editing,setEditing]=useState(false),[draft,setDraft]=useState(value),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const close=()=>{setEditing(false);setError(null);requestAnimationFrame(()=>trigger.current?.focus());};
  const save=async()=>{
    if(busy||disabled||!onSave)return;
    const next=type==="number"?normalizeLocaleNumberInput(draft):draft;
    if(next===null||next===undefined||type!=="text"&&!next){setError("Review the transaction fields and try again.");return;}
    if(next===value){close();return;}
    setBusy(true);setError(null);
    try {const result=await onSave(next);if(result.ok){close();onSaved?.(result);}else setError(result.message);}
    catch {setError("Could not save your changes. Please try again.");}
    finally {setBusy(false);}
  };
  return <div data-inline-cell className={cn("relative flex min-h-7 sm:min-h-5 w-full min-w-0 items-center",align==="left"?"justify-start":"justify-end")} onKeyDown={event=>{if(event.key==="Escape"&&!busy){event.stopPropagation();close();}if(event.key==="Enter"&&type!=="date"){event.preventDefault();void save();}}}>
    <span aria-hidden={editing||undefined} className={cn("inline-flex max-w-full items-center gap-1",align==="left"?"justify-start":"justify-end",editing&&"invisible pointer-events-none")}>
      <span className="min-w-0 break-words">{children}</span>
      {onSave?<button ref={trigger} tabIndex={editing?-1:0} type="button" className={cn(action,"text-foreground")} disabled={disabled} aria-label={tr("Edit {0}",{"0":tr(label)})} onClick={()=>{setDraft(value);setEditing(true);setError(null);}}>{type==="date"?<CalendarBlankIcon size={13} aria-hidden/>:<PencilSimpleIcon size={12} aria-hidden/>}</button>:null}
    </span>
    {editing?<>
      <div data-inline-editor className="absolute inset-0 z-20 min-w-0">
        {type==="date"?<DatePicker initialOpen aria-label={tr(label)} value={draft} min={minDate} max={maxDate??new Date().toISOString().slice(0,10)} onChange={setDraft} disabled={busy} className="h-full w-full border-primary/60 bg-background"/>:<input autoFocus aria-label={tr(label)} aria-invalid={Boolean(error)} aria-describedby={error?errorId:undefined} disabled={busy} type="text" inputMode={type==="number"?"decimal":"text"} maxLength={type==="text"?maxLength:40} value={draft} onChange={event=>setDraft(event.target.value)} className={cn("h-full w-full min-w-0 rounded-md border bg-background px-2 text-right text-xs outline-none focus:ring-2 focus:ring-ring",error?"border-destructive":"border-primary/60",type==="text"&&"text-left")}/>}
      </div>
      <div className="absolute top-full right-0 z-40 mt-1 flex flex-col items-end gap-1 rounded-md border border-border bg-popover p-1 shadow-lg">
        <div className="flex items-center gap-1"><button type="button" className={cn(action,"text-primary")} aria-label={tr("Save")} disabled={busy||disabled} onClick={()=>void save()}><CheckIcon aria-hidden size={14}/></button><button type="button" className={cn(action,"text-muted-foreground")} aria-label={tr("Cancel")} disabled={busy} onClick={close}><XIcon aria-hidden size={14}/></button></div>
        {busy?<span role="status" className="whitespace-nowrap text-[10px] text-muted-foreground">{tr("Saving…")}</span>:null}
        {error?<span id={errorId} role="alert" className="w-48 max-w-[calc(100vw-3rem)] whitespace-normal text-left text-[11px] text-destructive">{tr.error(error)}</span>:null}
      </div>
    </>:null}
  </div>;
}
