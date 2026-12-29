import {cache} from 'react';
import {getCurrentPortfolio} from '@/lib/user-db';
import {parseReportingCurrency,type ReportingCurrency} from '../domain/reporting-preference';
export const getReportingCurrency=cache(async():Promise<ReportingCurrency>=>parseReportingCurrency((await getCurrentPortfolio()).reportingCurrency)??'USD');
