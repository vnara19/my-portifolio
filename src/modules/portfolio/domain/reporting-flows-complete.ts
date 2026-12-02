/** Generated month-end accrual summaries are valuations, not recorded cash flows. */
export function reportingFlowsComplete(
 entries: readonly {id:string}[],
 flows: readonly {amount:number|null}[],
) {
 const recorded=entries.filter(entry=>!entry.id.startsWith('auto-'));
 return flows.length===recorded.length && flows.every(flow=>flow.amount!==null&&Number.isFinite(flow.amount));
}
