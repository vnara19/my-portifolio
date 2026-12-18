"use client";
import { useT } from "@/lib/i18n/provider";



import { ArchiveIcon, UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr";

import { primaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";

export function BackupPanel() {
 const tr = useT();

  return (
    <section id="backup" className="premium-panel scroll-mt-32 rounded-[24px] p-5 sm:p-6" aria-labelledby="backup-title">
      <div className="flex items-center gap-2">
        <ArchiveIcon aria-hidden="true" className="text-primary" size={16} weight="duotone" />
        <h2 id="backup-title" className="text-base font-semibold tracking-[-0.025em]">{tr("Data Backup")}</h2>
      </div>
      <div className="mt-5 flex">
        <a href="/api/transactions/export" download className={primaryButtonClass}>
          <UploadSimpleIcon aria-hidden="true" size={14} weight="bold" />{tr("Export CSV")}</a>
      </div>
    </section>
  );
}
