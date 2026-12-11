
//


//


export type MonthlyQuoteInput = {
  /** YYYY-MM */
  month: string;
  valueBrl: number;
  /** YYYY-MM-DD */
  quoteDate: string | null;
  carriedFrom: string | null;
};

export type DailyQuoteInput = {
  /** YYYY-MM-DD */
  day: string;
  valueBrl: number;
};

export type PricePoint = {

  t: number;
  day: string;
  month: string;

  source?: "daily" | "monthly";
  open: boolean;
  valueBrl: number;

  valueUsd: number | null;
};

export type PriceHistory = {
  points: PricePoint[];

  carriedMonths: string[];
};

type Closing = { day: string; valueBrl: number };


export function monthlyClosings(monthly: MonthlyQuoteInput[], daily: DailyQuoteInput[], today: string) {
  const closings = new Map<string, Closing>();
  const carried = new Set<string>();

  for (const quote of daily) {
    const month = quote.day.slice(0, 7);
    const current = closings.get(month);

    if (!current || quote.day > current.day) {
      closings.set(month, { day: quote.day, valueBrl: quote.valueBrl });
    }
  }

  for (const quote of monthly) {
    if (quote.carriedFrom) {
      if (!closings.has(quote.month)) {
        carried.add(quote.month);
      }

      continue;
    }

    const lastDay = lastDayKey(quote.month);
    closings.set(quote.month, {
      day: quote.quoteDate ?? (lastDay < today ? lastDay : today),
      valueBrl: quote.valueBrl,
    });
  }

  return { closings, carried };
}

export function buildPriceHistory({
  symbol,
  monthly,
  daily,
  usdMonthly,
  usdDaily,
  today,
}: {
  symbol: string;
  monthly: MonthlyQuoteInput[];
  daily: DailyQuoteInput[];
  usdMonthly: MonthlyQuoteInput[];
  usdDaily: DailyQuoteInput[];
  /** YYYY-MM-DD */
  today: string;
}): PriceHistory {
  const inUsd = symbol !== "USD";
  const { closings, carried } = monthlyClosings(monthly, daily, today);
  const usd = inUsd ? monthlyClosings(usdMonthly, usdDaily, today).closings : new Map<string, Closing>();
  const currentMonth = today.slice(0, 7);
  // Retain every actual daily observation; monthly-only history is a sparse fallback.
  const observations=new Map<string,{day:string;valueBrl:number;source:"daily"|"monthly"}>();
  for(const closing of closings.values())if(closing.day<=today)observations.set(closing.day,{...closing,source:'monthly'});
  for(const quote of daily)if(quote.day<=today&&Number.isFinite(quote.valueBrl)&&quote.valueBrl>0)observations.set(quote.day,{...quote,source:'daily'});
  const points: PricePoint[] = [...observations.values()].map(point=>{
    const rate=point.source==='daily'
      ? [...usdDaily].filter(rate=>rate.day<=point.day&&Date.parse(point.day)-Date.parse(rate.day)<=7*86400000).sort((a,b)=>a.day.localeCompare(b.day)).at(-1)?.valueBrl
      : usd.get(point.day.slice(0,7))?.valueBrl;
    return {t:dayTime(point.day),day:point.day,month:point.day.slice(0,7),open:point.day.slice(0,7)>=currentMonth,source:point.source,valueBrl:point.valueBrl,valueUsd:inUsd&&rate&&rate>0?point.valueBrl/rate:null};
  }).sort((left,right)=>left.t-right.t);

  return { points, carriedMonths: [...carried].sort() };
}

export function dayTime(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
}

function lastDayKey(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

/** Provider-native prices avoid converting a daily close through monthly or current FX. */
export function nativeDailyPriceHistory(points:{day:string;value:number}[],currency:string|null,expectedCurrency:string,today:string):PriceHistory|null{
 if(currency!==expectedCurrency||!['USD','EUR','BRL'].includes(expectedCurrency))return null;
 const sorted=[...new Map(points.filter(point=>point.day<=today&&Number.isFinite(point.value)&&point.value>0).map(point=>[point.day,point])).values()].sort((a,b)=>a.day.localeCompare(b.day));
 // The holdings-statistics feed may prepend an isolated inception quote decades earlier.
 const daily=sorted.filter((point,index)=>index>0||sorted.length<2||Date.parse(sorted[1].day)-Date.parse(point.day)<=7*86400000);
 return {points:daily.map(point=>({t:dayTime(point.day),day:point.day,month:point.day.slice(0,7),open:point.day.slice(0,7)>=today.slice(0,7),source:'daily',valueBrl:point.value,valueUsd:null})),carriedMonths:[]};
}

/** The portfolio quote view starts 30 days before the first recorded holding event. */
export function portfolioQuoteHistory(prices:PriceHistory,firstTransactionDay:string):PriceHistory{
 const first=Date.parse(firstTransactionDay);
 if(!Number.isFinite(first))return {...prices,points:[]};
 const start=first-30*86400000;
 return {...prices,points:prices.points.filter(point=>point.t>=start)};
}
