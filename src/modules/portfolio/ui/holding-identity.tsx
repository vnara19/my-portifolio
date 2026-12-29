"use client";
import type { ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr";
import { tv } from "tailwind-variants";

const identity = tv({base:"flex min-w-0 items-start gap-2 text-left text-xs font-medium leading-6"});
const expand = tv({base:"grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"});
/** Cash and security rows share the same fixed icon slots and wrapping name. */
export function HoldingIdentity({color,classLabel,icon,ticker,name,maturity}:{color:string;classLabel:string;icon:ReactNode;ticker?:string|null;name:string;maturity?:string|null}) {
 return <span data-holding-identity className={identity()}>
  <span aria-hidden="true" title={classLabel} className="flex h-6 w-2.5 shrink-0 items-center"><span className="size-2.5 rounded-full" style={{backgroundColor:color}}/></span>
  <span className="size-5 shrink-0">{icon}</span>
  {ticker?<span className="shrink-0 rounded bg-muted px-1.5 font-mono font-normal">{ticker}</span>:null}
  <span className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0"><span className="break-words">{name}</span>{maturity?<span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-normal text-muted-foreground">{maturity}</span>:null}</span>
 </span>;
}
export function HoldingExpandButton({label,expanded,onClick}:{label:string;expanded:boolean;onClick:()=>void}) {
 return <button type="button" aria-label={label} aria-expanded={expanded} onClick={onClick} className={expand()}><CaretRightIcon aria-hidden size={12} className={`transition-transform motion-reduce:transition-none ${expanded?"rotate-90":""}`}/></button>;
}
