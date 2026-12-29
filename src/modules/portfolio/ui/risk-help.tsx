"use client";
import { useT } from "@/lib/i18n/provider";

import { useEffect, useRef, useState } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
/** Hover, keyboard and touch help, portaled so tables cannot clip the explanation. */
export function RiskHelp({name,children,compact=false}:{name:string;children:React.ReactNode;compact?:boolean}){
 const tr = useT();

 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!trigger.current?.contains(event.target as Node)&&!popup.current?.contains(event.target as Node))setOpen(false);};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 return <Tooltip.Provider delay={120}><Tooltip.Root open={open} onOpenChange={setOpen}>
  <Tooltip.Trigger ref={trigger} type="button" aria-label={tr("About {0}", {"0": tr(name)})} aria-expanded={open} onClick={()=>setOpen(true)} className={`flex ${compact?"size-4 text-[10px]":"size-7 text-xs"} shrink-0 items-center justify-center rounded-full border border-border font-bold text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary`}>{compact?"i":"!"}</Tooltip.Trigger>
  <Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup ref={popup} className="max-w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-3 text-xs leading-5 text-popover-foreground shadow-xl">{typeof children === "string" ? tr(children) : children}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
 </Tooltip.Root></Tooltip.Provider>;
}
