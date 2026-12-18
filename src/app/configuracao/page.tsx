import { getServerT } from "@/lib/i18n/server";
import { readMcpAccount } from "@/modules/mcp/account";
import { McpAccountPanel } from "@/modules/mcp/account-panel";
import { requireSessionUser } from "@/modules/auth/session";
import { AccountPanel } from "@/modules/auth/ui/account-panel";
import { BackupPanel } from "@/modules/backup/ui/backup-panel";
import type { Metadata } from "next";
import { AppShell } from "@/components/product/app-shell";
import { getMonthContext } from "@/modules/portfolio/application/get-month-context";
import { getRiskFreeRate } from "@/modules/portfolio/application/risk-free-rate";
import { RiskFreeRateEditor } from "@/modules/portfolio/ui/risk-free-rate-editor";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> { const tr=await getServerT(); return { title: tr("Portfolio Settings") }; }

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
 const tr = await getServerT();

  const { mes } = await searchParams;
  const { months, selected } = await getMonthContext(mes);
  const user = await requireSessionUser();
  const [rate, mcpAccount] = await Promise.all([getRiskFreeRate(), readMcpAccount()]);
  return <AppShell active="settings" months={months} selectedMonth={selected?.month ?? null}>
    {rate === null ? <p role="alert" className="mx-auto max-w-3xl px-5 py-6 text-sm text-destructive">{tr("Could not load Risk-Free Rate. Please try again.")}</p> : <RiskFreeRateEditor rate={rate}>
      <BackupPanel /><McpAccountPanel account={mcpAccount}/><AccountPanel name={user.name} email={user.email}/>
    </RiskFreeRateEditor>}
  </AppShell>;
}
