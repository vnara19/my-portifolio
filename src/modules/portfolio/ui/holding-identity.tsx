"use client";
import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {Tooltip} from "@base-ui/react/tooltip";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import { tv } from "tailwind-variants";

const identity = tv({base:"flex min-w-0 items-start gap-2 text-left text-xs font-medium leading-6"});
const expand = tv({base:"grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"});
/** Cash and security rows reserve maturity space before truncating a long name. */
export function HoldingIdentity({color,classLabel,icon,ticker,name,maturity}:{color:string;classLabel:string;icon:ReactNode;ticker?:string|null;name:string;maturity?:string|null}) {
 const nameRef=useRef<HTMLSpanElement>(null);
 const [truncated,setTruncated]=useState(false);
 useLayoutEffect(()=>{
  const node=nameRef.current;if(!node)return;
  const measure=()=>setTruncated(node.scrollWidth>node.clientWidth+1);
  measure();const observer=new ResizeObserver(measure);observer.observe(node);
  return()=>observer.disconnect();
 },[name,ticker,maturity]);
 return <span data-holding-identity className={identity()}>
  <span aria-hidden="true" title={classLabel} className="flex h-6 w-2.5 shrink-0 items-center"><span className="size-2.5 rounded-full" style={{backgroundColor:color}}/></span>
  <span className="size-5 shrink-0">{icon}</span>
  {ticker?<span className="shrink-0 rounded bg-muted px-1.5 font-mono font-normal">{ticker}</span>:null}
  <span className="flex min-w-0 flex-1 items-baseline gap-2"><Tooltip.Provider delay={120}><Tooltip.Root disabled={!truncated}><Tooltip.Trigger ref={(node:HTMLElement|null)=>{nameRef.current=node;}} render={<span/>} className="block min-w-0 truncate">{name}</Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup className="max-w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-5 text-popover-foreground shadow-xl">{name}{maturity?` — ${maturity}`:''}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root></Tooltip.Provider>{maturity?<span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-normal text-muted-foreground">{maturity}</span>:null}</span>
 </span>;
}
export function HoldingExpandButton({label,expanded,onClick}:{label:string;expanded:boolean;onClick:()=>void}) {
 return <button type="button" aria-label={label} aria-expanded={expanded} onClick={onClick} className={expand()}><CaretRightIcon aria-hidden size={12} className={`transition-transform motion-reduce:transition-none ${expanded?"rotate-90":""}`}/></button>;
}
