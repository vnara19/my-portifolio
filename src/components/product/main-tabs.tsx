"use client";
import { useT } from "@/lib/i18n/provider";


import { englishLabel } from "@/lib/english-labels";

import { ChartLineUpIcon, ChartPieSliceIcon, CoinsIcon, GearSixIcon, ListBulletsIcon } from "@phosphor-icons/react/dist/ssr";
import { AnimatePresence, motion, useReducedMotion, type Transition } from "motion/react";
import { useSearchParams } from "next/navigation";

import { TabLink } from "@/components/product/section-tabs";

export type TabKey = "overview" | "positions" | "analysis" | "settings";


export type NavContext = { kind: "position" | "quotes"; label: string };


export const MAIN_TABS = [
  { key: "overview", label: "Overview", href: "/", icon: ChartPieSliceIcon },
  { key: "analysis", label: "Analysis", href: "/analysis", icon: ChartLineUpIcon },
  { key: "positions", label: "Positions", href: "/posicoes", icon: ListBulletsIcon },
] as const;

const ENTER: Transition = { type: "spring", stiffness: 380, damping: 30, mass: 0.9 };

const TRAIL_ICONS = {
  position: ChartLineUpIcon,
  quotes: CoinsIcon,
} as const;


export function MainTabs({ active }: { active: TabKey | "none" }) {
 const tr = useT();

  const searchParams = useSearchParams();
  const month = searchParams.get("mes");
  const reduceMotion = useReducedMotion();
  const withMonth = (href: string) => (month ? `${href}?mes=${month}` : href);

  return (
    <nav aria-label={tr("Main navigation")} className="flex items-center gap-0.5 [&_a]:max-sm:px-1.5 [&_a]:max-sm:text-[11px] [&_a]:max-[379px]:px-1 [&_a]:max-[379px]:text-[10px] rounded-xl border border-border bg-card/70 p-1">
      {MAIN_TABS.map((tab) => (
        <TabLink key={tab.key} href={withMonth(tab.href)} active={tab.key === active}>
          <tab.icon aria-hidden="true" size={14} weight="duotone" className="size-4 shrink-0 sm:size-3.5" />
          <span className="max-sm:sr-only">{tr(englishLabel(tab.label))}</span>
        </TabLink>
      ))}

      <AnimatePresence initial={false} mode="popLayout">
        {active === "settings" ? (
          <motion.span
            key="settings"
            layout
            initial={reduceMotion ? false : { opacity: 0, scale: 0.7, filter: "blur(3px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7, filter: "blur(3px)" }}
            transition={ENTER}
            className="flex"
          >
            <TabLink href={withMonth("/configuracao")} active testId="settings-tab">
              <GearSixIcon aria-hidden="true" size={14} weight="duotone" className="shrink-0" />
              <span className="max-sm:sr-only">{tr("Settings")}</span>
            </TabLink>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </nav>
  );
}


export function NavTrail({ context }: { context: NavContext }) {
 const tr = useT();

  const reduceMotion = useReducedMotion();
  const Icon = TRAIL_ICONS[context.kind];

  return (
    <div className="flex justify-center px-4 pb-3 sm:px-6">
      <motion.p
        key={`${context.kind}:${englishLabel(context.label)}`}
        data-testid="nav-trail"
        data-kind={context.kind}
        initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={ENTER}
        className="relative z-10 flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-full border border-primary/30 bg-card px-3 text-[12px]"
      >
        <Icon aria-hidden="true" size={13} weight="duotone" className="shrink-0 text-primary" />
        <span className="min-w-0 truncate font-medium text-foreground">
          <span className="sr-only">{tr("You are in") + " "}</span>
          {context.kind === "quotes" ? tr("Quotes") : context.label}
        </span>
      </motion.p>
    </div>
  );
}
