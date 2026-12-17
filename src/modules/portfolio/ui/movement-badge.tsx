"use client";
import { ArrowDownLeftIcon, ArrowUpRightIcon, ArrowsLeftRightIcon } from "@phosphor-icons/react/dist/ssr";
import { tv } from "tailwind-variants";
import type { ReactNode } from "react";
const badge = tv({ base: "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] font-medium", variants: { direction: {
  in: "border-primary/15 bg-primary/[0.07] text-primary",
  out: "border-border bg-white/[0.04] text-foreground/80",
  neutral: "border-border/60 bg-muted/20 text-muted-foreground",
} } });
export function MovementBadge({ direction, children }: { direction: "in" | "out" | "neutral"; children: ReactNode }) {
  const Icon = direction === "in" ? ArrowDownLeftIcon : direction === "out" ? ArrowUpRightIcon : ArrowsLeftRightIcon;
  return <span className={badge({ direction })}><Icon size={12} aria-hidden="true" />{children}</span>;
}
