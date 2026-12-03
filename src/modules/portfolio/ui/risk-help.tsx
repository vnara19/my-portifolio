"use client";
import { useEffect, useRef, useState } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
/** Hover, keyboard and touch help, portaled so tables cannot clip the explanation. */
export function RiskHelp({name,children}:{name:string;children:React.ReactNode}){
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!trigger.current?.contains(event.target as Node)&&!popup.current?.contains(event.target as Node))setOpen(false);};
  document.addEventListener('pointerdown',outside);
  return()=>document.removeEventListener('pointerdown',outside);
 },[open]);
 return <Tooltip.Provider delay={120}><Tooltip.Root open={open} onOpenChange={setOpen}>
  <Tooltip.Trigger ref={trigger} type="button" aria-label={`About ${name}`} aria-expanded={open} onClick={()=>setOpen(true)} className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">!</Tooltip.Trigger>
  <Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup ref={popup} className="max-w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-3 text-xs leading-5 text-popover-foreground shadow-xl">{children}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
 </Tooltip.Root></Tooltip.Provider>;
}
