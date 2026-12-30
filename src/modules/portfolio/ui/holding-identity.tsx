"use client";
import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {Tooltip} from "@base-ui/react/tooltip";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import { tv } from "tailwind-variants";

const identity = tv({base:"flex min-w-0 items-start gap-2 text-left text-xs font-medium leading-6"});
const expand = tv({base:"grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"});
/** scrollWidth/clientWidth round to integers, but CSS ellipsis also clips fractional pixels. */
function isNameClipped(node:HTMLSpanElement|null){
 if(!node)return false;
 if(node.scrollWidth>node.clientWidth||node.scrollHeight>node.clientHeight)return true;
 const content=node.ownerDocument.createRange();content.selectNodeContents(node);
 return content.getBoundingClientRect().width>node.getBoundingClientRect().width;
}
/** Measure the text itself, but let the complete identity open its full-name tooltip. */
export function CompactAssetName({name,maturity,leading,mobileTicker}:{name:string;maturity?:string|null;leading?:ReactNode;mobileTicker?:string|null}){
 const nameRef=useRef<HTMLSpanElement>(null);
 const [truncated,setTruncated]=useState(false),[open,setOpen]=useState(false);
 const measure=()=>{const node=nameRef.current;const clipped=Boolean(mobileTicker&&window.matchMedia("(max-width: 639px)").matches)||isNameClipped(node);setTruncated(clipped);return clipped;};
 useLayoutEffect(()=>{
  const node=nameRef.current;if(!node)return;
  let active=true;
  const update=()=>{if(active){const clipped=Boolean(mobileTicker&&window.matchMedia("(max-width: 639px)").matches)||isNameClipped(node);setTruncated(clipped);}};
  update();const observer=new ResizeObserver(update);observer.observe(node);
  void document.fonts.ready.then(update);
  return()=>{active=false;observer.disconnect();};
 },[name,maturity,mobileTicker]);
 return <Tooltip.Provider delay={80}><Tooltip.Root open={open&&truncated} onOpenChange={next=>{if(next)measure();setOpen(next);}}><Tooltip.Trigger render={<span/>} onMouseEnter={()=>{measure();setOpen(true);}} onMouseLeave={()=>setOpen(false)} onFocus={()=>{measure();setOpen(true);}} onBlur={()=>setOpen(false)} className="asset-identity-trigger flex min-w-0 flex-1 items-center gap-2">
  {leading}<span className={`asset-name-block ${mobileTicker?"hidden sm:flex":"flex"} min-w-0 flex-1 flex-col items-start gap-0 sm:flex-row sm:items-baseline sm:gap-1.5`}><span ref={nameRef} className="asset-name-text block min-w-0 max-w-full line-clamp-2 whitespace-normal break-words leading-4 sm:line-clamp-none sm:truncate sm:leading-6">{name}</span>{maturity?<span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-normal text-muted-foreground">{maturity}</span>:null}</span>
 </Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup role="tooltip" className="max-w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-5 text-popover-foreground shadow-xl">{name}{maturity?` — ${maturity}`:''}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root></Tooltip.Provider>;
}
/** Cash and security rows reserve maturity space before truncating a long name. */
export function HoldingIdentity({color,classLabel,icon,ticker,name,maturity}:{color:string;classLabel:string;icon:ReactNode;ticker?:string|null;name:string;maturity?:string|null}) {
 return <span data-holding-identity className={identity()}><CompactAssetName name={name} maturity={maturity} mobileTicker={ticker} leading={<>
  <span aria-hidden="true" title={classLabel} className="flex h-6 w-2.5 shrink-0 items-center"><span className="size-2.5 rounded-full" style={{backgroundColor:color}}/></span>
  <span className="size-5 shrink-0">{icon}</span>
  {ticker?<span className="shrink-0 rounded bg-muted px-1.5 font-mono font-normal">{ticker}</span>:null}
 </>}/></span>;
}
export function HoldingExpandButton({label,expanded,onClick}:{label:string;expanded:boolean;onClick:()=>void}) {
 return <button type="button" aria-label={label} aria-expanded={expanded} onClick={onClick} className={expand()}><CaretRightIcon aria-hidden size={12} className={`transition-transform motion-reduce:transition-none ${expanded?"rotate-90":""}`}/></button>;
}
