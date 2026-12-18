"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { authClient } from "@/modules/auth/auth-client";
import { primaryButtonClass, secondaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";
export function McpConsentForm({ clientName, clientId, destination, enabled, canWrite = false }: { clientName: string; clientId: string; destination: string; enabled: boolean; canWrite?: boolean }) {
  const [busy,start] = useTransition(), [error,setError] = useState<string|null>(null);
  const consent = (accept:boolean) => start(async () => {
    const result = await authClient.oauth2.consent({accept});
    if(result.error) { setError("This authorization could not be completed. Start the connection again."); return; }
    if(result.data?.url) window.location.assign(result.data.url);
  });
  return <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6"><h1 className="text-xl font-semibold">Connect to My Portfolio</h1><p className="mt-4 text-sm"><span className="font-medium">{clientName}</span> requests {canWrite ? "read and trade access" : "read-only access"}.</p><dl className="mt-4 space-y-3 text-xs"><div><dt className="text-muted-foreground">Client</dt><dd className="mt-1 break-all">{clientId}</dd></div><div><dt className="text-muted-foreground">Return destination</dt><dd className="mt-1 break-all">{destination}</dd></div></dl><p className="mt-4 text-xs leading-5 text-muted-foreground">This connection can read your holdings, portfolio values, cash and transactions. {canWrite ? "It can record purchases and sales that you request, including an explicitly approved funding deposit. It cannot withdraw or transfer money at a broker." : "It cannot change investments or move money."} You can revoke access in Settings → MCP Connections.</p>{!enabled ? <p className="mt-4 text-xs">Enable MCP in <Link className="text-primary underline" href="/configuracao#mcp">MCP Connections</Link> before authorizing a connection.</p> : null}{error ? <p role="alert" className="mt-4 text-xs text-destructive">{error}</p> : null}<div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={()=>consent(false)}>Deny</button><button className={primaryButtonClass} disabled={busy || !enabled} onClick={()=>consent(true)}>{busy?"Connecting…":canWrite ? "Allow Read & Trade Access" : "Allow Read-Only Access"}</button></div></section>;
}
