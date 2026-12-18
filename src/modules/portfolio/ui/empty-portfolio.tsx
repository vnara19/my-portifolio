"use client";
import { useT } from "@/lib/i18n/provider";


import { PlusIcon, WalletIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";

import { headerPrimaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";

export function EmptyPortfolio({
  title = "Your portfolio is empty",
  onAdd,
  adding = false,
  actions,
}: {
  actions?: ReactNode;
  title?: string;

  onAdd?: () => void;
  adding?: boolean;
}) {
 const tr = useT();

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-5 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl border border-border bg-card text-primary">
        <WalletIcon aria-hidden="true" size={22} weight="duotone" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold tracking-[-0.04em]">{tr(title)}</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{tr("Add your first position.")}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {actions ?? (onAdd ? (
          <button type="button" onClick={onAdd} disabled={adding} className={headerPrimaryButtonClass}>
            <PlusIcon aria-hidden="true" size={14} weight="bold" />
            {adding ? tr("Preparing…") : tr("Add position")}
          </button>
        ) : (
          <Link prefetch={false} href="/posicoes?incluir=1" className={headerPrimaryButtonClass}>
            <PlusIcon aria-hidden="true" size={14} weight="bold" />{tr("Add position")}</Link>
        ))}
      </div>
    </div>
  );
}
