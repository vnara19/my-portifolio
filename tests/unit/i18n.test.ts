import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator, translate } from '@/lib/i18n/messages';
import { parseAppLocale } from '@/lib/i18n/locale';
import { describeRefreshTime } from '@/modules/quotes/presentation/refresh-time';
import { PT_BR } from '@/lib/i18n/pt-BR';

test('locale parsing defaults to English without changing stored market identifiers', () => {
 assert.equal(parseAppLocale('pt-BR'), 'pt-BR');
 assert.equal(parseAppLocale('es'), 'en');
 assert.equal(translate('en', 'Portfolio Value'), 'Portfolio Value');
 assert.equal(translate('pt-BR', 'BTC'), 'BTC');
 assert.equal(translate('pt-BR', 'CDB Omni 108% CDI'), 'CDB Omni 108% CDI');
});
test('declared copy and runtime error templates preserve interpolated names and amounts', () => {
 const entry = Object.entries(PT_BR).find(([key]) => key.startsWith('{0}') && key.includes('{1}') && key.replace(/\{\d+\}/g, '').length >= 12);
 assert.ok(entry);
 const [key, target] = entry;
 const values = {0: 'Victor BTC', 1: '123.45'};
 const rendered = key.replace(/\{(\d+)\}/g, (_, index) => values[Number(index) as 0 | 1] ?? `{${index}}`);
 assert.equal(translate('pt-BR', rendered), target.replace(/\{(\d+)\}/g, (_, index) => values[Number(index) as 0 | 1] ?? `{${index}}`));
 assert.equal(createTranslator('en').error('Provider diagnostic'), 'Provider diagnostic');
 assert.notEqual(createTranslator('pt-BR').error('Provider diagnostic'), 'Provider diagnostic');
});
test('quote refresh labels use the account language without changing timing', () => {
 const now = Date.parse('2026-12-18T12:00:00Z');
 assert.equal(describeRefreshTime(new Date(now - 120000).toISOString(), now, 'pt-BR').long, 'Atualizado há 2 min');
 assert.equal(describeRefreshTime(new Date(now - 120000).toISOString(), now).long, 'Updated 2 min ago');
});
test('translation templates retain all accounting placeholders', () => {
 for (const [source, target] of Object.entries(PT_BR)) {
  const keys = (value: string) => [...new Set(value.match(/\{\d+\}/g) ?? [])].sort();
  assert.deepEqual(keys(target), keys(source), source);
 }
});

test('account languages validate independently from portfolio currencies', async () => {
 const {registrationPreferences}=await import('@/modules/auth/registration-preferences');
 const input={reportingCurrency:'USD',enabledCurrencies:['USD'],riskFreeRate:2};
 assert.equal(registrationPreferences.parse(input).locale,'en');
 assert.equal(registrationPreferences.parse({...input,locale:'pt-BR'}).reportingCurrency,'USD');
 assert.equal(registrationPreferences.safeParse({...input,locale:'pt'}).success,false);
});
test('Portuguese formatting keeps month keys and financial inputs unchanged', async () => {
 const {formatCompetence,formatCompetenceLong,summarizeCompetences}=await import('@/lib/competence');
 assert.equal(formatCompetence('2026-12','pt-BR'),'dez/26');
 assert.match(formatCompetenceLong('2026-12','pt-BR'),/dezembro/);
 assert.equal(formatCompetence('2026-12'),'Dec/26');
 assert.equal(summarizeCompetences(['2026-12'],'pt-BR'),'dez/26');
});
