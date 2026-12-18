"use client";
import { useIntlLocale } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { setMcpEnabledAction, revokeMcpConnectionAction } from "@/app/actions/mcp";
import type { McpAccount } from "./account";
export function McpAccountPanel({ account }: { account: McpAccount }) {
 const intl = useIntlLocale();

 const tr = useT();

  const router = useRouter(), [busy, start] = useTransition(), [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const local = new URL(account.endpoint).protocol === "http:";
  const link = local ? account.productionEndpoint : account.endpoint;
  return <section id="mcp" className="premium-panel scroll-mt-36 rounded-[24px] p-5 sm:p-6" aria-label={tr("MCP connections")}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold">{tr("MCP Connections") + " "}<span className="ml-2 text-xs font-normal text-muted-foreground">{account.enabled ? tr("Enabled") : tr("Disabled")}</span></h2><Button variant="outline" disabled={busy} onClick={() => start(async () => { const result = await setMcpEnabledAction(!account.enabled); setMessage(result); if (result.ok) router.refresh(); })}>{account.enabled ? tr("Disable MCP") : tr("Enable MCP")}</Button></div><p className="mt-3 text-xs leading-5 text-muted-foreground">{tr("Connect a chatbot to read your portfolio. Trade access requires separate authorization when connecting.")}</p><div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border p-3"><code className="min-w-0 flex-1 break-all text-xs">{link}</code><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(link); setMessage({ ok: true, message: "MCP link copied." }); } catch { setMessage({ ok: false, message: "Select and copy the link above." }); } }}>{tr("Copy Link")}</Button></div>{local ? <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{tr("Production link. Available after the updated application is released and production is resumed. Local settings and connections remain separate.")}</p> : null}<h3 className="mt-5 text-xs font-medium">{tr("Authorized connections")}</h3>{account.connections.length ? <ul className="mt-2 divide-y divide-border">{account.connections.map(connection => <li key={connection.id} className="flex flex-wrap items-center gap-3 py-3"><div className="min-w-0 flex-1"><p className="break-all text-xs">{connection.name}</p><p className="mt-1 text-[10px] text-muted-foreground">{connection.canWrite ? tr("Read & Trade") : tr("Read Only")}</p><p className="mt-1 break-all text-[10px] text-muted-foreground">{connection.clientId}</p><p className="mt-1 text-[10px] text-muted-foreground">{connection.lastUsedAt ? tr("Last used {0} UTC", {"0": String(new Intl.DateTimeFormat(intl,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(connection.lastUsedAt)))}) : tr("Not used yet")}</p></div><Button variant="outline" disabled={busy} onClick={() => start(async () => { const result = await revokeMcpConnectionAction(connection.id); setMessage(result); if (result.ok) router.refresh(); })}>{tr("Revoke")}</Button></li>)}</ul> : <p className="mt-2 text-xs text-muted-foreground">{tr("No authorized connections.")}</p>}{message ? <p role={message.ok ? "status" : "alert"} className={`mt-3 text-xs ${message.ok ? "text-primary" : "text-destructive"}`}>{(message.ok ? tr(message.message) : tr.error(message.message))}</p> : null}</section>;
}
