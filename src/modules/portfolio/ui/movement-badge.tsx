"use client";
import { useT } from "@/lib/i18n/provider";
import { ArrowDownLeftIcon, ArrowUpRightIcon, ArrowsLeftRightIcon } from "@phosphor-icons/react/dist/ssr";
import { tv } from "tailwind-variants";
import type { ReactNode } from "react";
const badge = tv({ base: "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-[10px] font-medium", variants: { direction: {
  in: "border-primary/30 bg-primary/[0.13] text-primary",
  out: "border-warning-border bg-warning text-warning-foreground",
  neutral: "border-chart-up/30 bg-chart-up/10 text-chart-up",
} } });
export function MovementBadge({ direction, children }: { direction: "in" | "out" | "neutral"; children: ReactNode }) {
  const tr = useT();
  const Icon = direction === "in" ? ArrowDownLeftIcon : direction === "out" ? ArrowUpRightIcon : ArrowsLeftRightIcon;
  return <span className={badge({ direction })}><Icon size={12} aria-hidden="true" />{typeof children === "string" ? tr(children) : children}</span>;
}
