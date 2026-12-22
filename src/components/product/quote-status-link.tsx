"use client";
import Link from "next/link";
import {Tooltip} from "@base-ui/react/tooltip";
import {ArrowsClockwiseIcon} from "@phosphor-icons/react/dist/ssr";

/** A compact quote destination with its full freshness label available on hover and focus. */
export function QuoteStatusLink({label,description,unreadIssue=false,checking=false}:{label:string;description:string;unreadIssue?:boolean;checking?:boolean}) {
 return <Tooltip.Provider delay={250}><Tooltip.Root>
  <Tooltip.Trigger render={<Link prefetch={false} href="/posicoes/cotacoes"/>} data-testid="quote-refresh" aria-label={description} aria-busy={checking||undefined}
   className="relative inline-flex h-8 min-w-0 sm:h-9 sm:min-w-[72px] shrink-0 items-center justify-center gap-1 sm:gap-2 rounded-full border border-border bg-card/50 px-2 sm:px-3 text-muted-foreground transition-colors hover:border-primary/25 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
   <ArrowsClockwiseIcon aria-hidden="true" size={14} className="size-3 shrink-0 text-primary sm:size-3.5"/>
   <span aria-hidden="true" className="font-mono text-[10px] sm:text-[11px] leading-none whitespace-nowrap text-foreground tabular-nums">{label}</span>
   {unreadIssue?<span aria-hidden="true" data-testid="quote-refresh-issue" className="absolute top-1 right-1 size-1.5 rounded-full bg-destructive ring-2 ring-card"/>:null}
  </Tooltip.Trigger>
  <Tooltip.Portal><Tooltip.Positioner side="bottom" align="end" sideOffset={8} className="z-50"><Tooltip.Popup className="max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover px-3 py-2 text-xs leading-5 text-popover-foreground shadow-xl">{description}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
 </Tooltip.Root></Tooltip.Provider>;
}
