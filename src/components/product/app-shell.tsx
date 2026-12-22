import { getBenchmarkPreference } from "@/modules/portfolio/application/benchmark-preference";
import { QuoteStatusLink } from "./quote-status-link";
import { BenchmarkProvider } from "@/modules/portfolio/ui/benchmark-context";
import { getServerT } from "@/lib/i18n/server";
import { getCurrencySettings, getEnabledCurrencySettings } from "@/modules/portfolio/application/currency-settings";
import { CurrencySettingsProvider } from "@/modules/portfolio/ui/currency-settings-context";
import {getReportingCurrency} from "@/modules/portfolio/application/reporting-preference";
import { CurrencyActivationDialog } from "@/modules/portfolio/ui/currency-activation-dialog";
import { CashFundingDialog } from "@/modules/portfolio/ui/cash-funding-dialog";
import { getCashNotifications } from "@/modules/portfolio/application/get-cash-notifications";
import {ReportingCurrencyProvider} from "@/modules/portfolio/ui/reporting-currency-context";

/** Investment navigation, reporting-month selection and the most recent successful quote update. */
import { ChartDonutIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { getSessionUser } from "@/modules/auth/session";
import { ProfileMenu } from "@/modules/auth/ui/profile-menu";
import { AppFrame } from "@/components/product/app-frame";
import { MainTabs, NavTrail, type NavContext, type TabKey } from "@/components/product/main-tabs";
import { MonthTimeline } from "@/components/product/month-timeline";
import { QuoteRefreshIndicator } from "@/components/product/quote-refresh-indicator";
import { cn } from "@/lib/utils";
import { getPortfolioMonths } from "@/modules/portfolio/application/get-portfolio-months";
import { getPortfolioLedger } from "@/modules/portfolio/application/get-portfolio-ledger";
import { getOverviewData } from "@/modules/portfolio/application/get-overview-data";
import { getOverviewPerformance } from "@/modules/portfolio/application/get-overview-performance";
import { monthlyProfitability } from "@/modules/portfolio/domain/overview-analytics";
import type { TwrObservation } from "@/modules/portfolio/domain/time-weighted-return";
import type { PortfolioMonthSummary } from "@/modules/portfolio/application/get-portfolio-months";
import { getRequestQuoteRefreshSummary } from "@/modules/quotes/application/quote-refresh-summary";

type AppShellProps = {
  active: TabKey | "none";
  months: PortfolioMonthSummary[];
  selectedMonth: string | null;

  context?: NavContext;
  performance?: TwrObservation[];
  children: ReactNode;
};

export async function AppShell({ active, months, selectedMonth, context, performance, children }: AppShellProps) {
 const tr = await getServerT();

  const user = await getSessionUser();
  const [reportingCurrency, currencySettings, benchmark] = await Promise.all([getReportingCurrency(), active === "settings" ? getCurrencySettings() : getEnabledCurrencySettings(), getBenchmarkPreference()]);
  const returnCacheKey = user ? `${user.id}:${reportingCurrency}` : undefined;
  return (
    <BenchmarkProvider value={benchmark}><ReportingCurrencyProvider currency={reportingCurrency}><CurrencySettingsProvider settings={currencySettings}><AppFrame
      area="investments"
      header={(menu) => (
        <header className="sticky top-0 z-30 border-b border-border/70 bg-background/88 backdrop-blur-xl">


          <div className="app-header-row grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 px-2 sm:h-16 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3 sm:px-6">
            {menu ?? (
              <Link prefetch={false}
                href="/"
                aria-label={tr("My Portfolio")}
                className={cn(
                  "inline-flex shrink-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50 justify-self-start",
                )}
              >
                <span className="brand-mark grid size-7 sm:size-9 place-items-center rounded-xl text-primary-foreground">
                  <ChartDonutIcon aria-hidden="true" size={18} weight="bold" />
                </span>
                <span className="hidden leading-none sm:block">
                  <span className="block text-[13px] font-semibold tracking-[-0.015em] text-foreground">{tr("My Portfolio")}</span>
                  <span className="mt-1 block text-[9px] font-semibold tracking-[0.18em] text-primary/80 uppercase">
                    {tr("Private workspace")}</span>
                </span>
              </Link>
            )}

            <div className="min-w-0 overflow-x-auto [scrollbar-width:none] col-start-2 row-start-1 justify-self-center [&::-webkit-scrollbar]:hidden">
              <MainTabs active={active} />
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2 col-start-3 row-start-1 justify-self-end">

              <span className="contents">
                <Suspense fallback={<QuoteStatusLink label="—" description={`${tr("Quotes")} · ${tr("Checking quotes…")}`} checking/>}>
                  <QuoteStatus />
                </Suspense>
              </span>

              {user ? <Suspense fallback={<ProfileMenu name={user.name} email={user.email} notificationLoading />}><AccountMenu name={user.name} email={user.email}/></Suspense> : null}
            </div>
          </div>

          {context ? <NavTrail context={context} /> : null}

          {selectedMonth ? (
            <Suspense fallback={<MonthTimeline months={months} selectedMonth={selectedMonth} scoped={context?.kind === "position"} returnCacheKey={returnCacheKey} />}>
              <ReturnTimeline months={months} selectedMonth={selectedMonth} scoped={context?.kind === "position"} performance={performance} returnCacheKey={returnCacheKey} />
            </Suspense>
          ) : null}
        </header>
      )}
    >
      {children}
      <CashFundingDialog />
      <CurrencyActivationDialog />
    </AppFrame></CurrencySettingsProvider></ReportingCurrencyProvider></BenchmarkProvider>
  );
}

async function QuoteStatus() {
  return <QuoteRefreshIndicator summary={await getRequestQuoteRefreshSummary()} />;
}

async function AccountMenu({ name, email }: { name: string; email: string }) {
  let notifications: Awaited<ReturnType<typeof getCashNotifications>> = [];
  let notificationError = false;
  try { notifications = await getCashNotifications(); }
  catch { notificationError = true; }
  return <ProfileMenu name={name} email={email} notifications={notifications} notificationError={notificationError} />;
}

async function ReturnTimeline({ months, selectedMonth, scoped, performance, returnCacheKey }: {
  months: PortfolioMonthSummary[];
  selectedMonth: string;
  scoped: boolean;
  performance?: TwrObservation[];
  returnCacheKey?: string;
}) {
  if (performance === undefined) {
    const allMonths = await getPortfolioMonths();
    const [overview, ledger] = await Promise.all([
      getOverviewData(allMonths.at(-1)?.referenceDate, await getReportingCurrency()),
      getPortfolioLedger(allMonths),
    ]);
    performance = await getOverviewPerformance(overview, ledger, await getReportingCurrency());
  }
  const last = performance.at(-1);
  const returns = last ? monthlyProfitability(performance, [], last.day) : [];
  const monthlyReturns = performance.length || months.every(month => month.totalBrl === 0)
    ? Object.fromEntries(returns.map(row => [row.month, row.portfolio])) : undefined;
  return <MonthTimeline months={months} selectedMonth={selectedMonth} scoped={scoped} monthlyReturns={monthlyReturns} returnCacheKey={returnCacheKey} />;
}
