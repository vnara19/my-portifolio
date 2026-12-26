"use client";
import type {ReactNode} from 'react';
import {ArrowDownLeftIcon,ArrowUpRightIcon,CoinsIcon} from '@phosphor-icons/react/dist/ssr';
import {tv} from 'tailwind-variants';
const label=tv({base:'inline-flex items-center gap-1.5',variants:{kind:{in:'text-primary',out:'text-warning-foreground',dividend:'text-primary',neutral:'text-muted-foreground'}}});
/** Direction colors describe cash movements, not investment gains or losses. */
export function SummaryMovementLabel({kind,children}:{kind:'in'|'out'|'dividend'|'neutral';children:ReactNode}){
 const Icon=kind==='dividend'?CoinsIcon:kind==='out'?ArrowUpRightIcon:ArrowDownLeftIcon;
 return <span className={label({kind})}><Icon aria-hidden size={12} className="shrink-0"/>{children}</span>;
}
