import {AccountFinancialProfile} from '@/modules/portfolio/ui/account-financial-profile';
import {readAccountFinancialProfile} from '@/modules/portfolio/application/irish-pension';
import {LanguageEditor} from "@/modules/portfolio/ui/language-editor";
import {getServerT} from "@/lib/i18n/server";
import {readMcpAccount} from "@/modules/mcp/account";
import {McpAccountPanel} from "@/modules/mcp/account-panel";
import {requireSessionUser} from "@/modules/auth/session";
import {AccountPanel} from "@/modules/auth/ui/account-panel";
import type {Metadata} from "next";
import {AppShell} from "@/components/product/app-shell";
import {getMonthContext} from "@/modules/portfolio/application/get-month-context";
import {getCurrentPortfolio} from "@/lib/user-db";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{const tr=await getServerT();return {title:tr("Account Settings")};}
export default async function SettingsPage({searchParams}:{searchParams:Promise<{mes?:string}>}){
 const tr=await getServerT(),{mes}=await searchParams;
 const [{months,selected},user,account,portfolio,financial]=await Promise.all([getMonthContext(mes),requireSessionUser(),readMcpAccount(),getCurrentPortfolio(),readAccountFinancialProfile()]);
 return <AppShell active="settings" months={months} selectedMonth={selected?.month??null}><div className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-7"><header className="mb-6 border-b border-border/70 pb-4"><h1 className="text-2xl font-semibold tracking-tight">{tr("Account Settings")}</h1></header><div className="space-y-6"><LanguageEditor/><div><p className="mb-2 text-xs text-muted-foreground">{tr("Connections for {0}",{"0":portfolio.name})}</p><McpAccountPanel account={account}/></div><AccountPanel name={user.name} email={user.email}/><AccountFinancialProfile key={`${financial.year}:${financial.profile?.revision}`} state={financial}/></div></div></AppShell>;
}
