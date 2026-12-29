import {getCurrentPortfolio} from '@/lib/user-db';
export async function getRiskFreeRate():Promise<number|null>{return Number((await getCurrentPortfolio()).riskFreeRate);}
