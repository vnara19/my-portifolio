'use client';
import {useRouter} from 'next/navigation';
import {useT} from '@/lib/i18n/provider';
import type {PositionTransactionView} from '../application/get-position-history';
import {CollapsibleSection} from './collapsible-section';
import {TransactionTable} from './transaction-table';
const unusedActions={onEdit:()=>{},onRemove:()=>{}};
export function PensionTransactionHistory({transactions}:{transactions:PositionTransactionView[]}){
 const tr=useT(),router=useRouter();
 return <CollapsibleSection id="position-transactions" title={tr('Transactions')} summary={tr('{0} transactions',{0:transactions.length})} testId="position-transactions-section"><TransactionTable category="trades" trades={transactions} originals={transactions} nativeEntries={transactions} cashRows={[]} cashActions={unusedActions} dividendActions={unusedActions} removing={false} onRemoveTrade={()=>{}} onSaved={()=>router.refresh()}/></CollapsibleSection>;
}
