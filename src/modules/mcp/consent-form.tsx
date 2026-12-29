"use client";
import { useT } from "@/lib/i18n/provider";

import { useState, useTransition } from "react";
import { authClient } from "@/modules/auth/auth-client";
import { primaryButtonClass, secondaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";
export function McpConsentForm({ allPortfolios=false, portfolioName, clientName, clientId, destination, canWrite = false }: { allPortfolios?:boolean; portfolioName:string; clientName: string; clientId: string; destination: string; canWrite?: boolean }) {
 const tr = useT();

  const [busy,start] = useTransition(), [error,setError] = useState<string|null>(null);
  const consent = (accept:boolean) => start(async () => {
    const result = await authClient.oauth2.consent({accept});
    if(result.error) { setError("This authorization could not be completed. Start the connection again."); return; }
    if(result.data?.url) window.location.assign(result.data.url);
  });
  return <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6"><h1 className="text-xl font-semibold">{tr("Connect to My Portfolio")}</h1><p className="mt-4 text-sm"><span className="font-medium">{clientName}</span> {" " + tr("requests") + " "}{canWrite ? tr("read and trade access") : tr("read-only access")}.</p><p className="mt-3 text-sm font-semibold">{portfolioName}</p>{allPortfolios?<p className="mt-2 text-xs text-muted-foreground">{tr("Includes your current and future portfolios. Each operation must identify its portfolio.")}</p>:null}<dl className="mt-4 space-y-3 text-xs"><div><dt className="text-muted-foreground">{tr("Client")}</dt><dd className="mt-1 break-all">{clientId}</dd></div><div><dt className="text-muted-foreground">{tr("Return destination")}</dt><dd className="mt-1 break-all">{destination}</dd></div></dl><p className="mt-4 text-xs leading-5 text-muted-foreground">{tr("This connection can read your holdings, portfolio values, cash and transactions.") + " "}{canWrite ? tr("It can record purchases and sales that you request, including an explicitly approved funding deposit. It cannot withdraw or transfer money at a broker.") : tr("It cannot change investments or move money.")} {" " + tr("You can revoke access in Settings → MCP Connections.")}</p>{error ? <p role="alert" className="mt-4 text-xs text-destructive">{tr.error(error)}</p> : null}<div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={()=>consent(false)}>{tr("Deny")}</button><button className={primaryButtonClass} disabled={busy} onClick={()=>consent(true)}>{busy ? tr("Connecting…") : canWrite ? tr("Allow Read & Trade Access") : tr("Allow Read-Only Access")}</button></div></section>;
}
